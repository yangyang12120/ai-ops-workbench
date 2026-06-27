$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Output ("HOST=" + $env:COMPUTERNAME)
Write-Output ("USER=" + [Security.Principal.WindowsIdentity]::GetCurrent().Name)
Write-Output ("OS=" + (Get-CimInstance Win32_OperatingSystem).Caption)
Write-Output ("OS_VERSION=" + (Get-CimInstance Win32_OperatingSystem).Version)

$dockerCmd = Get-Command docker -ErrorAction SilentlyContinue
Write-Output ("DOCKER_AVAILABLE=" + [bool]$dockerCmd)
if ($dockerCmd) {
    docker --version
    docker compose version
}

$wslCmd = Get-Command wsl -ErrorAction SilentlyContinue
Write-Output ("WSL_AVAILABLE=" + [bool]$wslCmd)
if ($wslCmd) {
    wsl --status
    wsl -l -v
}

Get-PSDrive -PSProvider FileSystem | ForEach-Object {
    Write-Output ("DRIVE=" + $_.Name + " FREE_GB=" + [math]::Round($_.Free / 1GB, 2))
}
