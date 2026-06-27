$ErrorActionPreference = "Stop"

$projectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$labRoot = Join-Path $projectRoot "quant-lab\freqtrade"
$envFile = Join-Path $labRoot ".env"

if (-not (Test-Path $envFile)) {
    Write-Host "Missing $envFile"
    Write-Host "Copy quant-lab\freqtrade\.env.example to .env and fill Binance API keys locally."
    exit 1
}

Push-Location $labRoot
try {
    docker compose -f docker-compose.live.yml up -d
    docker logs --tail 80 fupan-freqtrade-live
}
finally {
    Pop-Location
}
