param(
  [string]$FrontendOrigin = "https://www.xiaoyingying.top",
  [string]$BackendOrigin = "https://api.xiaoyingying.top"
)

$ErrorActionPreference = "Stop"

function Invoke-Check {
  param(
    [string]$Name,
    [string]$Uri,
    [ValidateSet("GET", "HEAD")]
    [string]$Method = "GET"
  )

  try {
    $response = Invoke-WebRequest -Uri $Uri -Method $Method -UseBasicParsing -TimeoutSec 30
    [pscustomobject]@{
      Name = $Name
      Uri = $Uri
      Status = [int]$response.StatusCode
      Ok = $true
      Body = if ($Method -eq "GET") { [string]$response.Content } else { "" }
    }
  } catch {
    $status = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 }
    [pscustomobject]@{
      Name = $Name
      Uri = $Uri
      Status = $status
      Ok = $false
      Body = $_.Exception.Message
    }
  }
}

$frontend = $FrontendOrigin.TrimEnd("/")
$backend = $BackendOrigin.TrimEnd("/")
$checks = @()

$checks += Invoke-Check -Name "Frontend homepage" -Uri "$frontend/"
$checks += Invoke-Check -Name "Same-origin API proxy" -Uri "$frontend/api/state"
$checks += Invoke-Check -Name "Backend API direct" -Uri "$backend/api/state"
$checks += Invoke-Check -Name "Files proxy route" -Uri "$frontend/files/" -Method HEAD

$checks | Select-Object Name, Status, Ok, Uri | Format-Table -AutoSize

$homepageCheck = $checks | Where-Object Name -eq "Frontend homepage" | Select-Object -First 1
if (-not $homepageCheck.Ok -or $homepageCheck.Body -notmatch "assets/main-[^`"']+\.js") {
  throw "Frontend homepage did not expose a Vite main asset. Check Cloudflare Pages build output and custom domain binding."
}

$api = $checks | Where-Object Name -eq "Same-origin API proxy" | Select-Object -First 1
if (-not $api.Ok) {
  throw "Same-origin API proxy failed. Check Worker routes and BACKEND_ORIGIN."
}

$backendCheck = $checks | Where-Object Name -eq "Backend API direct" | Select-Object -First 1
if (-not $backendCheck.Ok) {
  throw "Backend API direct check failed. Check DNS api.xiaoyingying.top and backend service."
}

Write-Host ""
Write-Host "Cloudflare deployment verification passed." -ForegroundColor Green
