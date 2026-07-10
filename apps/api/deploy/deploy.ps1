<#
.SYNOPSIS
  Deploys the API to AWS Lambda behind a Function URL. Costs $0/month.

.DESCRIPTION
  Lambda's Always Free tier (1M requests + 400k GB-seconds a month) never
  expires, and a Function URL adds no per-request charge — unlike API Gateway,
  whose free tier lapses after 12 months and then bills $1 per million.

  The function is packaged as a zip, not a container image: container images
  require ECR, whose free tier is 12 months only. A zip costs nothing, ever.

  Prisma 7 compiles a query compiler instead of downloading a Rust engine, so
  there is no native binary to match against the Lambda runtime.

.PARAMETER DatabaseUrl
  A Postgres connection string. Use Neon's *pooled* endpoint (its host contains
  `-pooler`): one TCP connection per Lambda invocation exhausts Postgres.

.EXAMPLE
  ./deploy.ps1 -DatabaseUrl "postgresql://user:pass@ep-x-pooler.aws.neon.tech/db?sslmode=require"
#>
param(
  [Parameter(Mandatory = $true)][string]$DatabaseUrl,
  # Migrations must not go through PgBouncer: it rewrites the session state that
  # Prisma's DDL depends on. Neon's direct host is the pooled one minus `-pooler`.
  [string]$MigrationDatabaseUrl,
  [switch]$SkipMigrations,
  [string]$FunctionName = 'secure-card-checkout-api',
  [string]$Region = 'us-east-1',
  [string]$RoleName = 'secure-card-checkout-api-role',
  [int]$MemoryMb = 1024,
  [int]$TimeoutSeconds = 30,
  [int]$LogRetentionDays = 7
)

$ErrorActionPreference = 'Stop'
$ApiRoot = Split-Path $PSScriptRoot -Parent
Push-Location $ApiRoot

function Step($message) { Write-Host "`n==> $message" -ForegroundColor Cyan }

<#
  Windows PowerShell 5.1 turns every stderr line from a native executable into a
  terminating error when $ErrorActionPreference is 'Stop'. npx, prisma and the
  AWS CLI all write progress to stderr, so they must be run with the preference
  relaxed and their real exit code checked instead.
#>
function Invoke-Native {
  param([Parameter(Mandatory)][scriptblock]$Command, [switch]$Quiet)

  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    if ($Quiet) { & $Command 2>&1 | Out-Null } else { & $Command 2>&1 | ForEach-Object { "    $_" } }
    if ($LASTEXITCODE -ne 0) { throw "Command failed with exit code ${LASTEXITCODE}: $Command" }
  } finally {
    $ErrorActionPreference = $previous
  }
}

try {
  $ErrorActionPreference = 'Continue'   # the AWS CLI writes progress to stderr
  $accountId = (aws sts get-caller-identity --query Account --output text)
  Step "Deploying to account $accountId in $Region"

  # ---------------------------------------------------------------- env check
  foreach ($name in @('PAYMENT_API_URL', 'PAYMENT_PUBLIC_KEY', 'PAYMENT_PRIVATE_KEY',
                      'PAYMENT_INTEGRITY_SECRET', 'PAYMENT_EVENTS_SECRET')) {
    if (-not (Get-Item "env:$name" -ErrorAction SilentlyContinue)) {
      throw "Missing $name. Run: `$env:$name = '...'  (see apps/api/.env)"
    }
  }

  # ------------------------------------------------------------------- build
  Step 'Building and generating the Prisma client'
  Invoke-Native { npx prisma generate } -Quiet
  Invoke-Native { npm run build } -Quiet
  if (-not (Test-Path 'dist/lambda.js')) { throw 'dist/lambda.js was not emitted' }

  if (-not $SkipMigrations) {
    Step 'Applying database migrations and seeding the catalog'
    $env:DATABASE_URL = if ($MigrationDatabaseUrl) { $MigrationDatabaseUrl } else { $DatabaseUrl }
    Invoke-Native { npx prisma migrate deploy }
    Invoke-Native { node dist/infrastructure/persistence/prisma/seed }
  }

  # --------------------------------------------------------------- package
  Step 'Packaging (production dependencies only)'
  $stage = Join-Path $env:TEMP "scc-lambda-$(Get-Random)"
  New-Item -ItemType Directory -Force $stage | Out-Null

  Copy-Item -Recurse 'dist' "$stage/dist"
  Copy-Item 'package.json' "$stage/package.json"
  Copy-Item 'package-lock.json' "$stage/package-lock.json"

  Push-Location $stage
  Invoke-Native { npm ci --omit=dev --ignore-scripts } -Quiet
  Pop-Location

  <#
    `npm ci --omit=dev` still installs 365 MB, which is past Lambda's 250 MB
    unzipped ceiling. Prisma 7's client drags its CLI in, and the CLI drags in
    Prisma Studio, a Postgres-in-WASM (@electric-sql), Effect, chart.js and
    TypeScript. None of it runs at request time.

    Pruning takes the package to 178 MB unzipped / 48 MB zipped. Verified by
    booting the pruned tree against Neon and hitting /products and
    /checkout/quote before ever uploading it.
  #>
  Step 'Pruning development-only packages from the runtime tree'
  $prunable = @(
    'prisma', 'typescript', 'effect', 'react-dom', 'chart.js',
    '@prisma/studio-core', '@prisma/dev', '@prisma/config', '@prisma/fetch-engine',
    '@electric-sql'
  )
  foreach ($name in $prunable) {
    $path = Join-Path $stage "node_modules/$name"
    if (Test-Path $path) { Remove-Item $path -Recurse -Force }
  }
  $unzippedMb = [math]::Round((Get-ChildItem $stage -Recurse -File |
      Measure-Object -Property Length -Sum).Sum / 1MB, 0)
  Write-Host "    unzipped = $unzippedMb MB (Lambda's ceiling is 250 MB)"
  if ($unzippedMb -gt 250) { throw 'Package exceeds the unzipped limit.' }

  $zipPath = Join-Path $ApiRoot 'function.zip'
  if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
  Compress-Archive -Path "$stage/*" -DestinationPath $zipPath -CompressionLevel Optimal
  $zipMb = [math]::Round((Get-Item $zipPath).Length / 1MB, 1)
  Write-Host "    function.zip = $zipMb MB (Lambda's zip limit is 50 MB)"
  if ($zipMb -gt 50) {
    throw "function.zip is $zipMb MB. Direct upload caps at 50 MB; upload via S3 instead."
  }

  # ------------------------------------------------------------------- role
  Step "Ensuring the execution role $RoleName exists"
  $roleArn = $null
  try { $roleArn = (aws iam get-role --role-name $RoleName --query 'Role.Arn' --output text 2>$null) } catch {}

  if (-not $roleArn -or $roleArn -eq 'None') {
    $trust = '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
    $trustFile = Join-Path $env:TEMP 'scc-trust.json'
    [System.IO.File]::WriteAllText($trustFile, $trust, (New-Object System.Text.UTF8Encoding $false))

    $roleArn = (aws iam create-role --role-name $RoleName `
        --assume-role-policy-document "file://$trustFile" --query 'Role.Arn' --output text)
    aws iam attach-role-policy --role-name $RoleName `
        --policy-arn 'arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole' | Out-Null

    Write-Host '    Waiting for IAM to propagate the new role...'
    Start-Sleep -Seconds 12
  }
  Write-Host "    $roleArn"

  # --------------------------------------------------------------- function
  $envVars = @{
    NODE_ENV                 = 'production'
    DATABASE_URL             = $DatabaseUrl
    PAYMENT_API_URL          = $env:PAYMENT_API_URL
    PAYMENT_PUBLIC_KEY       = $env:PAYMENT_PUBLIC_KEY
    PAYMENT_PRIVATE_KEY      = $env:PAYMENT_PRIVATE_KEY
    PAYMENT_INTEGRITY_SECRET = $env:PAYMENT_INTEGRITY_SECRET
    PAYMENT_EVENTS_SECRET    = $env:PAYMENT_EVENTS_SECRET
    GATEWAY_TIMEOUT_MS       = '10000'
    CORS_ORIGINS             = '*'
  }
  $envJson = (@{ Variables = $envVars } | ConvertTo-Json -Compress)
  $envFile = Join-Path $env:TEMP 'scc-env.json'
  # Not Set-Content -Encoding utf8: Windows PowerShell 5.1 prepends a byte-order
  # mark, and the AWS CLI fails to parse the JSON with a BOM in front of it.
  [System.IO.File]::WriteAllText($envFile, $envJson, (New-Object System.Text.UTF8Encoding $false))

  $exists = $false
  try {
    aws lambda get-function --function-name $FunctionName --region $Region 2>$null | Out-Null
    $exists = $?
  } catch {}

  if ($exists) {
    Step "Updating $FunctionName"
    aws lambda update-function-code --function-name $FunctionName `
        --zip-file "fileb://$zipPath" --region $Region --query 'LastModified' --output text
    aws lambda wait function-updated --function-name $FunctionName --region $Region
    aws lambda update-function-configuration --function-name $FunctionName `
        --environment "file://$envFile" --memory-size $MemoryMb --timeout $TimeoutSeconds `
        --region $Region --query 'LastModified' --output text
  } else {
    Step "Creating $FunctionName"
    aws lambda create-function --function-name $FunctionName `
        --runtime nodejs22.x --role $roleArn --handler 'dist/lambda.handler' `
        --zip-file "fileb://$zipPath" --memory-size $MemoryMb --timeout $TimeoutSeconds `
        --environment "file://$envFile" --region $Region --query 'FunctionArn' --output text
  }
  aws lambda wait function-updated --function-name $FunctionName --region $Region

  # ------------------------------------------------------------ function url
  Step 'Ensuring the public Function URL exists'
  $functionUrl = $null
  try {
    $functionUrl = (aws lambda get-function-url-config --function-name $FunctionName `
        --region $Region --query 'FunctionUrl' --output text 2>$null)
  } catch {}

  if (-not $functionUrl -or $functionUrl -eq 'None') {
    $functionUrl = (aws lambda create-function-url-config --function-name $FunctionName `
        --auth-type NONE --region $Region `
        --cors 'AllowOrigins=*,AllowMethods=*,AllowHeaders=*' `
        --query 'FunctionUrl' --output text)

    # Without this, the Function URL answers 403: auth-type NONE still needs an
    # explicit resource policy granting lambda:InvokeFunctionUrl to everyone.
    aws lambda add-permission --function-name $FunctionName `
        --statement-id 'FunctionURLAllowPublicAccess' `
        --action 'lambda:InvokeFunctionUrl' --principal '*' `
        --function-url-auth-type NONE --region $Region | Out-Null
  }

  # CloudWatch Logs is the only thing here that can ever produce a bill: the
  # Always Free tier is 5 GB, and Lambda logs forever by default.
  Step "Capping log retention at $LogRetentionDays days"
  aws logs put-retention-policy --log-group-name "/aws/lambda/$FunctionName" `
      --retention-in-days $LogRetentionDays --region $Region 2>$null | Out-Null

  # ------------------------------------------------------------------ verify
  Step 'Verifying'
  $health = Invoke-RestMethod -Uri "${functionUrl}health" -TimeoutSec 60
  Write-Host "    GET /health -> $($health | ConvertTo-Json -Compress)"
  $products = Invoke-RestMethod -Uri "${functionUrl}products" -TimeoutSec 60
  Write-Host "    GET /products -> $($products.Count) products"

  Write-Host "`nDeployed: $functionUrl" -ForegroundColor Green
  Write-Host "Swagger:  ${functionUrl}docs"
  Write-Host "Webhook:  ${functionUrl}payments/webhook  (register this in the provider dashboard)"
  Write-Host "`nNow point the app at it:" -ForegroundColor Yellow
  Write-Host "  node ../../scripts/set-api-url.mjs $functionUrl"

  Remove-Item $stage -Recurse -Force
} finally {
  Pop-Location
}
