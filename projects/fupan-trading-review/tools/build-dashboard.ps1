param(
    [string]$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
)

$ErrorActionPreference = 'Stop'

function Get-RelativePath {
    param(
        [string]$BasePath,
        [string]$TargetPath
    )

    $baseUri = [Uri]((Resolve-Path $BasePath).Path.TrimEnd('\') + '\')
    $targetUri = [Uri](Resolve-Path $TargetPath).Path
    return [Uri]::UnescapeDataString($baseUri.MakeRelativeUri($targetUri).ToString()).Replace('/', '\')
}

function Get-ReviewSummary {
    param([string]$Path)

    $lines = Get-Content -Encoding UTF8 -LiteralPath $Path
    $title = ($lines | Where-Object { $_ -match '^# ' } | Select-Object -First 1) -replace '^#\s+', ''
    $summary = ''
    $start = -1

    for ($i = 0; $i -lt $lines.Count; $i++) {
        if ($lines[$i] -match '^##\s+(当日结论|今日结论|总结)') {
            $start = $i + 1
            break
        }
    }

    if ($start -ge 0) {
        $parts = New-Object System.Collections.Generic.List[string]
        for ($j = $start; $j -lt $lines.Count; $j++) {
            if ($lines[$j] -match '^##\s+') { break }
            if (-not [string]::IsNullOrWhiteSpace($lines[$j])) {
                $parts.Add($lines[$j].Trim())
            }
        }
        $summary = ($parts -join ' ')
    }

    if ([string]::IsNullOrWhiteSpace($summary)) {
        $summary = ($lines | Where-Object {
            $_ -and $_ -notmatch '^\s*#' -and $_ -notmatch '^\s*[-|`]' -and $_ -notmatch '^\s*$'
        } | Select-Object -First 2) -join ' '
    }

    return [pscustomobject]@{
        title = $title
        summary = $summary
    }
}

$dataDir = Join-Path $Root 'data'
$dashboardDir = Join-Path $Root 'dashboard'
New-Item -ItemType Directory -Force -Path $dashboardDir | Out-Null

$tradeFiles = Get-ChildItem -LiteralPath $dataDir -Filter 'trades-*.csv' | Sort-Object Name
$trades = foreach ($file in $tradeFiles) {
    Import-Csv -Encoding UTF8 -LiteralPath $file.FullName | ForEach-Object {
        $_ | Add-Member -NotePropertyName source_file -NotePropertyValue $file.Name -Force
        $_ | Add-Member -NotePropertyName session_id -NotePropertyValue ($file.BaseName -replace '^trades-', '') -Force
        $_
    }
}

$plansPath = Join-Path $dataDir 'trade-plans.csv'
$rulesPath = Join-Path $dataDir 'rule-log.csv'
$equityPath = Join-Path $dataDir 'equity-snapshots.csv'
$plans = if (Test-Path -LiteralPath $plansPath) { Import-Csv -Encoding UTF8 -LiteralPath $plansPath } else { @() }
$rules = if (Test-Path -LiteralPath $rulesPath) { Import-Csv -Encoding UTF8 -LiteralPath $rulesPath } else { @() }
$equitySnapshots = if (Test-Path -LiteralPath $equityPath) { Import-Csv -Encoding UTF8 -LiteralPath $equityPath } else { @() }

$reviewsDir = Join-Path $Root 'daily-reviews'
$reviews = if (Test-Path -LiteralPath $reviewsDir) {
    Get-ChildItem -LiteralPath $reviewsDir -Filter '*.md' | Sort-Object Name | ForEach-Object {
        $meta = Get-ReviewSummary -Path $_.FullName
        [pscustomobject]@{
            id = $_.BaseName
            title = $meta.title
            summary = $meta.summary
            path = Get-RelativePath -BasePath $dashboardDir -TargetPath $_.FullName
            modified = $_.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss')
        }
    }
} else { @() }

$assetsDir = Join-Path $Root 'assets'
$assets = if (Test-Path -LiteralPath $assetsDir) {
    Get-ChildItem -LiteralPath $assetsDir -Directory | Sort-Object Name | ForEach-Object {
        $dir = $_
        [pscustomobject]@{
            id = $dir.Name
            images = @(Get-ChildItem -LiteralPath $dir.FullName -File | Sort-Object Name | ForEach-Object {
                [pscustomobject]@{
                    name = $_.Name
                    path = Get-RelativePath -BasePath $dashboardDir -TargetPath $_.FullName
                }
            })
        }
    }
} else { @() }

$payload = [ordered]@{
    generated_at = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
    trades = @($trades)
    plans = @($plans)
    rules = @($rules)
    equity_snapshots = @($equitySnapshots)
    reviews = @($reviews)
    assets = @($assets)
}

$json = $payload | ConvertTo-Json -Depth 12
$dataJs = "window.REVIEW_DATA = $json;`n"
Set-Content -Encoding UTF8 -LiteralPath (Join-Path $dashboardDir 'data.js') -Value $dataJs

Write-Host "Dashboard data built: $(Join-Path $dashboardDir 'data.js')"
Write-Host "Trades: $(@($trades).Count), Plans: $(@($plans).Count), Rules: $(@($rules).Count), Reviews: $(@($reviews).Count), Equity: $(@($equitySnapshots).Count)"
