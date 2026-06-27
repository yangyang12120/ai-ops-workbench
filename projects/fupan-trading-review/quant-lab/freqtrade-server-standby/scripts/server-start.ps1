param(
  [string]$ProjectDir = "C:\fupan\freqtrade"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $ProjectDir)) {
  throw "Project directory not found: $ProjectDir"
}

Set-Location -LiteralPath $ProjectDir
if (-not (Test-Path -LiteralPath ".env")) {
  throw "Missing .env. Copy .env.example to .env and fill Binance API credentials first."
}

docker compose -f docker-compose.live.yml pull
docker compose -f docker-compose.live.yml up -d
docker ps --filter "name=fupan-freqtrade-live"
Write-Host "Started server standby/live bot. Verify logs with: docker logs -f fupan-freqtrade-live"
