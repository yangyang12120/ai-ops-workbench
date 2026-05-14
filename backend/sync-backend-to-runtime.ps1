param(
    [string]$RepoRoot = (Split-Path -Parent $PSScriptRoot),
    [string]$RuntimeBackendDir = 'D:\www\wechat-mp-rpa\backend',
    [string]$RestartScriptPath = '',
    [switch]$Restart
)

$ErrorActionPreference = 'Stop'

$sourceBackendDir = Join-Path $RepoRoot 'backend'
$sourceServer = Join-Path $sourceBackendDir 'server.mjs'
$targetServer = Join-Path $RuntimeBackendDir 'server.mjs'

if (!(Test-Path $sourceServer)) {
    throw "Missing source file: $sourceServer"
}

New-Item -ItemType Directory -Force -Path $RuntimeBackendDir | Out-Null

Get-ChildItem -LiteralPath $sourceBackendDir -Filter '*.mjs' -File | ForEach-Object {
    Copy-Item -LiteralPath $_.FullName -Destination (Join-Path $RuntimeBackendDir $_.Name) -Force
}

$sourcePackage = Join-Path $sourceBackendDir 'package.json'
if (Test-Path $sourcePackage) {
    $runtimeRoot = Split-Path -Parent $RuntimeBackendDir
    Copy-Item -LiteralPath $sourcePackage -Destination (Join-Path $runtimeRoot 'package.json') -Force

    $sourcePackageLock = Join-Path $sourceBackendDir 'package-lock.json'
    if (Test-Path $sourcePackageLock) {
        Copy-Item -LiteralPath $sourcePackageLock -Destination (Join-Path $runtimeRoot 'package-lock.json') -Force
    }
}

node --check $targetServer

Write-Host "Backend files synced to $RuntimeBackendDir"
Write-Host "Validated: $targetServer"

if ($Restart) {
    if (!(Test-Path $RestartScriptPath)) {
        throw "Restart script not found: $RestartScriptPath"
    }

    & $RestartScriptPath
}
