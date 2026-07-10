<#
.SYNOPSIS
  Puts CloudFront in front of the Lambda Function URL, with a signed origin.

.DESCRIPTION
  AWS accounts created under the post-July-2025 Free Plan block *anonymous*
  invocation of Lambda Function URLs at the account level. A hello-world function
  with `AuthType: NONE` and a resource policy allowing `lambda:InvokeFunctionUrl`
  to `*` still answers 403 AccessDeniedException — verified, so this is not a
  problem with the application.

  The fix keeps the architecture free and removes the anonymous path entirely:

    browser ──HTTPS──> CloudFront ──SigV4 (OAC)──> Lambda Function URL (AWS_IAM)

  CloudFront signs each origin request with an Origin Access Control, so the
  function URL never accepts an unauthenticated caller. CloudFront's Always Free
  tier is 1 TB of egress and 10M requests a month, permanently.
#>
param(
  [string]$FunctionName = 'secure-card-checkout-api',
  [string]$Region = 'us-east-1'
)

$ErrorActionPreference = 'Continue'
function Step($m) { Write-Host "`n==> $m" -ForegroundColor Cyan }

$functionUrl = aws lambda get-function-url-config --function-name $FunctionName `
    --region $Region --query FunctionUrl --output text
if (-not $functionUrl) { throw "No function URL on $FunctionName" }

$originDomain = ([uri]$functionUrl).Host
Step "Origin: $originDomain"

# ------------------------------------------------------------------------ OAC
Step 'Ensuring the Origin Access Control exists'
$oacName = "$FunctionName-oac"
$oacId = aws cloudfront list-origin-access-controls `
    --query "OriginAccessControlList.Items[?Name=='$oacName'].Id | [0]" --output text

if (-not $oacId -or $oacId -eq 'None') {
  $oacConfig = @{
    Name                          = $oacName
    Description                   = 'Signs CloudFront requests to the Lambda function URL'
    SigningProtocol               = 'sigv4'
    SigningBehavior               = 'always'
    OriginAccessControlOriginType = 'lambda'
  } | ConvertTo-Json -Compress

  $oacFile = Join-Path $env:TEMP 'scc-oac.json'
  [System.IO.File]::WriteAllText($oacFile, $oacConfig, (New-Object System.Text.UTF8Encoding $false))

  $oacId = aws cloudfront create-origin-access-control `
      --origin-access-control-config "file://$oacFile" `
      --query 'OriginAccessControl.Id' --output text
}
Write-Host "    OAC $oacId"

# --------------------------------------------------------------- distribution
Step 'Ensuring the CloudFront distribution exists'
$distId = aws cloudfront list-distributions `
    --query "DistributionList.Items[?Comment=='$FunctionName'].Id | [0]" --output text

if (-not $distId -or $distId -eq 'None') {
  # AllViewerExceptHostHeader: the Host header must stay the Lambda URL's own,
  # or SigV4 verification fails. CachingDisabled: this is an API, not a CDN.
  $config = @{
    CallerReference      = "$FunctionName-$(Get-Date -Format yyyyMMddHHmmss)"
    Comment              = $FunctionName
    Enabled              = $true
    HttpVersion          = 'http2and3'
    PriceClass           = 'PriceClass_100'
    Origins              = @{
      Quantity = 1
      Items    = @(@{
        Id                   = 'lambda-origin'
        DomainName           = $originDomain
        OriginAccessControlId = $oacId
        CustomOriginConfig   = @{
          HTTPPort             = 80
          HTTPSPort            = 443
          OriginProtocolPolicy = 'https-only'
          OriginSslProtocols   = @{ Quantity = 1; Items = @('TLSv1.2') }
          OriginReadTimeout    = 60
        }
      })
    }
    DefaultCacheBehavior = @{
      TargetOriginId       = 'lambda-origin'
      ViewerProtocolPolicy = 'redirect-to-https'
      AllowedMethods       = @{
        Quantity      = 7
        Items         = @('GET', 'HEAD', 'OPTIONS', 'PUT', 'POST', 'PATCH', 'DELETE')
        CachedMethods = @{ Quantity = 2; Items = @('GET', 'HEAD') }
      }
      CachePolicyId          = '4135ea2d-6df8-44a3-9df3-4b5a84be39ad'  # CachingDisabled
      OriginRequestPolicyId  = 'b689b0a8-53d0-40ab-baf2-68738e2966ac'  # AllViewerExceptHostHeader
      Compress               = $true
    }
  } | ConvertTo-Json -Depth 10 -Compress

  $configFile = Join-Path $env:TEMP 'scc-cf.json'
  [System.IO.File]::WriteAllText($configFile, $config, (New-Object System.Text.UTF8Encoding $false))

  $created = aws cloudfront create-distribution --distribution-config "file://$configFile" `
      --query '{Id:Distribution.Id,Domain:Distribution.DomainName}' --output json | ConvertFrom-Json
  $distId = $created.Id
  $distDomain = $created.Domain
} else {
  $distDomain = aws cloudfront get-distribution --id $distId --query 'Distribution.DomainName' --output text
}
Write-Host "    distribution $distId -> $distDomain"

# ------------------------------------------------------------------ permission
Step 'Allowing CloudFront to invoke the function URL'
$accountId = aws sts get-caller-identity --query Account --output text
aws lambda remove-permission --function-name $FunctionName `
    --statement-id AllowCloudFrontInvoke --region $Region 2>$null | Out-Null
aws lambda add-permission --function-name $FunctionName `
    --statement-id AllowCloudFrontInvoke `
    --action lambda:InvokeFunctionUrl --principal cloudfront.amazonaws.com `
    --source-arn "arn:aws:cloudfront::${accountId}:distribution/$distId" `
    --region $Region | Out-Null

Step 'Waiting for the distribution to deploy (this takes a few minutes)'
aws cloudfront wait distribution-deployed --id $distId

$apiUrl = "https://$distDomain"
Step 'Verifying'
$health = Invoke-RestMethod -Uri "$apiUrl/health" -TimeoutSec 60
Write-Host "    GET /health -> $($health | ConvertTo-Json -Compress)"
$products = Invoke-RestMethod -Uri "$apiUrl/products" -TimeoutSec 60
Write-Host "    GET /products -> $($products.Count) products"

Write-Host "`nAPI: $apiUrl" -ForegroundColor Green
Write-Host "Swagger:  $apiUrl/docs"
Write-Host "Webhook:  $apiUrl/payments/webhook"
Write-Host "`nPoint the app at it:" -ForegroundColor Yellow
Write-Host "  node scripts/set-api-url.mjs $apiUrl"
