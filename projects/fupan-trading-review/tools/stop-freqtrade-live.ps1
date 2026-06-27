$ErrorActionPreference = "Stop"

$projectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$labRoot = Join-Path $projectRoot "quant-lab\freqtrade"

Push-Location $labRoot
try {
    docker compose -f docker-compose.live.yml down
}
finally {
    Pop-Location
}
