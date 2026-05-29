param(
    [ValidateSet('new-media', 'pr-ops', 'all')]
    [string]$DefaultScope = 'all'
)

$ErrorActionPreference = 'Stop'

$repoRoot = (git rev-parse --show-toplevel).Trim()
$hooksDir = Join-Path $repoRoot '.git\hooks'
$hookPath = Join-Path $hooksDir 'pre-push'
$scriptPath = Join-Path $repoRoot 'scripts\check-project-scope.ps1'

if (!(Test-Path $scriptPath)) {
    throw "Missing scope checker: $scriptPath"
}

$hook = @"
#!/bin/sh
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "scripts/check-project-scope.ps1" -Scope $DefaultScope
"@

New-Item -ItemType Directory -Force -Path $hooksDir | Out-Null
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($hookPath, $hook, $utf8NoBom)

Write-Host "Installed pre-push scope hook: $hookPath"
Write-Host "Default scope: $DefaultScope"
Write-Host "Change it by re-running this script with -DefaultScope new-media, pr-ops, or all."
