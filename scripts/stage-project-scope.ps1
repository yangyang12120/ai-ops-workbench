param(
    [ValidateSet('new-media', 'pr-ops', 'shared')]
    [string]$Scope,
    [switch]$NoShared,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'

$repoRoot = (git rev-parse --show-toplevel).Trim()
Set-Location $repoRoot

$configPath = Join-Path $repoRoot 'project-scopes.json'
if (!(Test-Path $configPath)) {
    throw "Missing project scope config: $configPath"
}

$config = Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json

function Convert-ToRepoPath {
    param([string]$Path)
    $normalized = ($Path -replace '\\', '/')
    while ($normalized.StartsWith('./')) {
        $normalized = $normalized.Substring(2)
    }
    return $normalized
}

function Convert-PatternToRegex {
    param([string]$Pattern)

    $normalized = Convert-ToRepoPath $Pattern
    $regex = [System.Text.RegularExpressions.Regex]::Escape($normalized)
    $regex = $regex -replace '\\\*\\\*', '.*'
    $regex = $regex -replace '\\\*', '[^/]*'
    return '^' + $regex + '$'
}

function Test-PatternMatch {
    param(
        [string]$Path,
        [string[]]$Patterns
    )

    $matched = $false
    foreach ($pattern in $Patterns) {
        $isNegated = $pattern.StartsWith('!')
        $rawPattern = if ($isNegated) { $pattern.Substring(1) } else { $pattern }
        $regex = Convert-PatternToRegex $rawPattern
        if ($Path -match $regex) {
            if ($isNegated) {
                $matched = $false
            } else {
                $matched = $true
            }
        }
    }
    return $matched
}

function Get-ScopePatterns {
    param([string]$Name)
    $scopeConfig = $config.scopes.$Name
    if ($null -eq $scopeConfig) {
        throw "Unknown scope in project-scopes.json: $Name"
    }
    return @($scopeConfig.paths)
}

$targetPatterns = @(Get-ScopePatterns $Scope)
$sharedPatterns = if ($NoShared) { @() } else { @(Get-ScopePatterns 'shared') }

$changedFiles = @(
    git diff --name-only --diff-filter=ACMRD
    git ls-files --others --exclude-standard
) |
    Where-Object { $_ -and $_.Trim() } |
    ForEach-Object { Convert-ToRepoPath $_ } |
    Sort-Object -Unique

if ($changedFiles.Count -eq 0) {
    Write-Host "No unstaged files to stage."
    exit 0
}

$filesToStage = @(
    $changedFiles | Where-Object {
        (Test-PatternMatch -Path $_ -Patterns $targetPatterns) -or
        ($sharedPatterns.Count -gt 0 -and (Test-PatternMatch -Path $_ -Patterns $sharedPatterns))
    }
)

if ($filesToStage.Count -eq 0) {
    Write-Host "No files matched scope '$Scope'."
    exit 0
}

Write-Host "Files matched for scope '$Scope':"
$filesToStage | ForEach-Object { Write-Host "  $_" }

if ($DryRun) {
    Write-Host ""
    Write-Host "Dry run only. No files staged."
    exit 0
}

foreach ($file in $filesToStage) {
    git add -- $file
}

Write-Host ""
Write-Host "Staged $($filesToStage.Count) file(s) for scope '$Scope'."
