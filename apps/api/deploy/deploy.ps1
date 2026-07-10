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

try {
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
  npx prisma generate | Out-Null
  npm run build | Out-Null
  if (-not (Test-Path 'dist/lambda.js')) { throw 'dist/lambda.js was not emitted' }

  Step 'Applying database migrations'
  $env:DATABASE_URL = $DatabaseUrl
  npx prisma migrate deploy
  node dist/infrastructure/persistence/prisma/seed

  # --------------------------------------------------------------- package
  Step 'Packaging (production dependencies only)'
  $stage = Join-Path $env:TEMP "scc-lambda-$(Get-Random)"
  New-Item -ItemType Directory -Force $stage | Out-Null

  Copy-Item -Recurse 'dist' "$stage/dist"
  Copy-Item 'package.json' "$stage/package.json"
  Copy-Item 'package-lock.json' "$stage/package-lock.json"

  Push-Location $stage
  npm ci --omit=dev --ignore-scripts | Out-Null
  Pop-Location

  $zipPath = Join-Path $ApiRoot 'function.zip'
  if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
  Compress-Archive -Path "$stage/*" -DestinationPath $zipPath -CompressionLevel Optimal
  $zipMb = [math]::Round((Get-Item $zipPath).Length / 1MB, 1)
  Write-Host "    function.zip = $zipMb MB (Lambda's zip limit is 50 MB)"
  if ($zipMb -gt 50) { throw "Package is too large for a direct zip upload." }

  # ------------------------------------------------------------------- role
  Step "Ensuring the execution role $RoleName exists"
  $roleArn = $null
  try { $roleArn = (aws iam get-role --role-name $RoleName --query 'Role.Arn' --output text 2>$null) } catch {}

  if (-not $roleArn -or $roleArn -eq 'None') {
    $trust = '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
    $trustFile = Join-Path $env:TEMP 'scc-trust.json'
    Set-Content -Path $trustFile -Value $trust -Encoding ascii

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
  Set-Content -Path $envFile -Value $envJson -Encoding utf8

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
