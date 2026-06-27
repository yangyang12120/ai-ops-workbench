# Freqtrade Server Standby Deployment

This folder is the standby deployment package for the live Freqtrade bot.

Important safety rule: do not run this server bot at the same time as the local bot when both use the same Binance API key. Running both can duplicate entries and exits.

## Target Server Found

- Provider: Tencent Cloud Lighthouse
- Instance ID: `lhins-bem6gpce`
- Region: `ap-shanghai`
- Public IP: `YOUR_SERVER_IP`
- OS: Windows Server 2022 Datacenter 64-bit CN
- Reachable ports from local: 3389, 80, 443, 3088
- Not reachable: SSH 22, WinRM 5985/5986, Docker remote 2375

## Current Package

- Service: `fupan-freqtrade-live`
- Mode: Binance USDT-M futures, isolated margin
- Strategy: `SupportPressureSystemV1`
- Max open trades: 1
- Stake amount: 20 USDT
- Whitelist: ETH, CL, XAU, MU, NVDA, AMD, SMCI, AVGO, TSM, ARM, MRVL, INTC, QCOM, DELL

## Windows Server Handover Procedure

Recommended server path:

```powershell
C:\fupan\freqtrade
```

1. Stop the local live container first:

```powershell
cd E:\fupanjihua\quant-lab\freqtrade
docker compose -f docker-compose.live.yml down
```

2. Remote desktop into `YOUR_SERVER_IP` and copy this folder to `C:\fupan\freqtrade`.

3. On the server, copy `.env.example` to `.env`, then fill Binance API key/secret.

4. Start server bot from an elevated PowerShell:

```powershell
cd C:\fupan\freqtrade
powershell -ExecutionPolicy Bypass -File .\scripts\server-start.ps1
```

5. Verify:

```powershell
docker ps --filter "name=fupan-freqtrade-live"
docker logs -f fupan-freqtrade-live
```

## Stop Server Bot

```powershell
cd C:\fupan\freqtrade
powershell -ExecutionPolicy Bypass -File .\scripts\server-stop.ps1
```

## Linux Server Notes

Linux helper scripts are also included under `scripts/server-start.sh` and `scripts/server-stop.sh`, but the detected target server is Windows.
