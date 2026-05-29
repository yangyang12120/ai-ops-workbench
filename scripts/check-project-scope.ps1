param(
    [ValidateSet('new-media', 'pr-ops', 'shared', 'all')]
    [string]$Scope = 'all',
    [string]$Base = 'origin/master',
    [switch]$Staged,
    [switch]$IncludeUntracked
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

function Get-ChangedFiles {
    $files = @()

    if ($Staged) {
        $files += git diff --cached --name-only --diff-filter=ACMRD
    } else {
        $files += git diff --cached --name-only --diff-filter=ACMRD
        $files += git diff --name-only --diff-filter=ACMRD "$Base...HEAD"
        $files += git diff --name-only --diff-filter=ACMRD
    }

    if ($IncludeUntracked) {
        $files += git ls-files --others --exclude-standard
    }

    return $files |
        Where-Object { $_ -and $_.Trim() } |
        ForEach-Object { Convert-ToRepoPath $_ } |
        Sort-Object -Unique
}

$changedFiles = @(Get-ChangedFiles)
if ($changedFiles.Count -eq 0) {
    Write-Host "No changed files to classify."
    exit 0
}

$scopeNames = @('new-media', 'pr-ops', 'shared')
$patternsByScope = @{}
foreach ($name in $scopeNames) {
    $patternsByScope[$name] = @(Get-ScopePatterns $name)
}

$rows = foreach ($file in $changedFiles) {
    $owners = foreach ($name in $scopeNames) {
        if (Test-PatternMatch -Path $file -Patterns $patternsByScope[$name]) {
            $name
        }
    }

    if ($owners.Count -eq 0) {
        $owners = @('unclassified')
    }

    [PSCustomObject]@{
        Path = $file
        Owners = ($owners -join ',')
    }
}

$nonSharedOwners = @(
    $rows |
        Where-Object { $_.Owners -ne 'shared' -and $_.Owners -ne 'unclassified' } |
        ForEach-Object {
            $_.Owners.Split(',') | Where-Object { $_ -ne 'shared' }
        } |
        Sort-Object -Unique
)

$unclassified = @($rows | Where-Object { $_.Owners -eq 'unclassified' })

Write-Host "Project scope check"
Write-Host "  Target scope: $Scope"
Write-Host "  Base: $Base"
Write-Host "  Changed files: $($changedFiles.Count)"
Write-Host ""

$rows | Format-Table -AutoSize

if ($unclassified.Count -gt 0) {
    Write-Host ""
    Write-Host "Unclassified files found. Add them to project-scopes.json before pushing." -ForegroundColor Yellow
}

if ($Scope -ne 'all') {
    $allowed = @($Scope, 'shared')
    $outOfScope = @(
        $rows | Where-Object {
            $owners = $_.Owners.Split(',')
            $owners | Where-Object { $allowed -notcontains $_ }
        }
    )

    if ($outOfScope.Count -gt 0) {
        Write-Host ""
        Write-Host "Out-of-scope files for '$Scope':" -ForegroundColor Red
        $outOfScope | Format-Table -AutoSize
        exit 1
    }
}

if ($Scope -eq 'all' -and $nonSharedOwners.Count -gt 1) {
    Write-Host ""
    Write-Host "Cross-project change detected: $($nonSharedOwners -join ', ')" -ForegroundColor Yellow
    Write-Host "Prefer splitting into separate commits unless this is a deliberate shared-runtime change."
}

if ($unclassified.Count -gt 0) {
    exit 1
}

Write-Host ""
Write-Host "Scope check passed." -ForegroundColor Green
