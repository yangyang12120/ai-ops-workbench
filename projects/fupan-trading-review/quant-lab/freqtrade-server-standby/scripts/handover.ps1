param(
  [string]$Server = "YOUR_SERVER_IP",
  [string]$RemoteDir = "/opt/fupan/freqtrade"
)

Write-Host "This package is a standby deployment. Do not run it at the same time as the local live bot."
Write-Host "1. Stop local bot first: docker stop fupan-freqtrade-live"
Write-Host "2. Upload this folder to server: $RemoteDir"
Write-Host "3. Create .env on server with Binance API key/secret."
Write-Host "4. Start on server: docker compose -f docker-compose.live.yml up -d"
Write-Host "5. Verify: docker logs -f fupan-freqtrade-live"
