param(
  [string]$ProjectDir = "C:\fupan\freqtrade"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

Set-Location -LiteralPath $ProjectDir
docker compose -f docker-compose.live.yml down
Write-Host "Stopped server bot."
