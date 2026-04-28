param(
    [string]$RepoRoot = (Split-Path -Parent $PSScriptRoot),
    [string]$RuntimeBackendDir = 'D:\www\wechat-mp-rpa\backend',
    [string]$RestartScriptPath = '',
    [switch]$Restart
)

$ErrorActionPreference = 'Stop'

$sourceBackendDir = Join-Path $RepoRoot 'backend'
$sourceServer = Join-Path $sourceBackendDir 'server.mjs'
$sourceBrowser = Join-Path $sourceBackendDir 'browser.mjs'
$targetServer = Join-Path $RuntimeBackendDir 'server.mjs'
$targetBrowser = Join-Path $RuntimeBackendDir 'browser.mjs'

if (!(Test-Path $sourceServer)) {
    throw "Missing source file: $sourceServer"
}

if (!(Test-Path $sourceBrowser)) {
    throw "Missing source file: $sourceBrowser"
}

New-Item -ItemType Directory -Force -Path $RuntimeBackendDir | Out-Null

Copy-Item -LiteralPath $sourceServer -Destination $targetServer -Force
Copy-Item -LiteralPath $sourceBrowser -Destination $targetBrowser -Force

node --check $targetServer

Write-Host "Backend files synced to $RuntimeBackendDir"
Write-Host "Validated: $targetServer"

if ($Restart) {
    if (!(Test-Path $RestartScriptPath)) {
        throw "Restart script not found: $RestartScriptPath"
    }

    & $RestartScriptPath
}
