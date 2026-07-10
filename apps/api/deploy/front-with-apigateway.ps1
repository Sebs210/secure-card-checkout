<#
.SYNOPSIS
  Fronts the Lambda with an API Gateway HTTP API.

.DESCRIPTION
  The deployment first tried a Lambda Function URL (blocked: accounts on AWS's
  post-July-2025 Free Plan reject anonymous invocation, proven with a
  hello-world function) and then CloudFront + OAC (the origin signature was
  rejected and cannot be diagnosed without CloudFront access logs).

  API Gateway sidesteps both. It invokes the Lambda through its own resource
  permission — not through the public function URL — so neither the account
  block nor OAC signing is in the path. It is a proxy integration, so every
  route and method reaches the same Nest application.

  Cost note: API Gateway's free tier is 12 months, not "always free". For this
  account that is irrelevant — it is a 6-month Free Plan account that closes
  within weeks, far inside the free window. For a long-lived deployment,
  prefer the CloudFront path once OAC is working.
#>
param(
  [string]$FunctionName = 'secure-card-checkout-api',
  [string]$Region = 'us-east-1',
  [string]$ApiName = 'secure-card-checkout-http-api'
)

$ErrorActionPreference = 'Continue'
$env:Path = "C:\Program Files\Amazon\AWSCLIV2;$env:Path"
function Step($m) { Write-Host "`n==> $m" -ForegroundColor Cyan }

$accountId = aws sts get-caller-identity --query Account --output text
$functionArn = "arn:aws:lambda:${Region}:${accountId}:function:${FunctionName}"

Step 'Ensuring the HTTP API exists'
$apiId = aws apigatewayv2 get-apis --region $Region `
    --query "Items[?Name=='$ApiName'].ApiId | [0]" --output text

if (-not $apiId -or $apiId -eq 'None') {
  # A payload-format-2.0 proxy integration created in one call: --target wires
  # the catch-all $default route to the Lambda automatically.
  $apiId = aws apigatewayv2 create-api --name $ApiName --protocol-type HTTP `
      --target $functionArn --region $Region --query 'ApiId' --output text

  # create-api --target grants the invoke permission for the $default route only
  # via a narrow SourceArn. Broaden it to every route/stage/method.
  aws lambda remove-permission --function-name $FunctionName `
      --statement-id apigw-invoke --region $Region 2>$null | Out-Null
  aws lambda add-permission --function-name $FunctionName `
      --statement-id apigw-invoke --action lambda:InvokeFunction `
      --principal apigateway.amazonaws.com `
      --source-arn "arn:aws:execute-api:${Region}:${accountId}:${apiId}/*/*" `
      --region $Region | Out-Null
}
$apiEndpoint = aws apigatewayv2 get-api --api-id $apiId --region $Region `
    --query 'ApiEndpoint' --output text
Write-Host "    $apiId -> $apiEndpoint"

Step 'Verifying'
Start-Sleep -Seconds 5
$health = Invoke-RestMethod -Uri "$apiEndpoint/health" -TimeoutSec 60
Write-Host "    GET /health -> $($health | ConvertTo-Json -Compress)"
$products = Invoke-RestMethod -Uri "$apiEndpoint/products" -TimeoutSec 60
Write-Host "    GET /products -> $($products.Count) products"

Write-Host "`nAPI: $apiEndpoint" -ForegroundColor Green
Write-Host "Swagger:  $apiEndpoint/docs"
Write-Host "Webhook:  $apiEndpoint/payments/webhook"
Write-Host "`nPoint the app at it:" -ForegroundColor Yellow
Write-Host "  node scripts/set-api-url.mjs $apiEndpoint"
