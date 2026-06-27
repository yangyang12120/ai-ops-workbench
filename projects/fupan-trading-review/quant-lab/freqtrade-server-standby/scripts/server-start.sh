#!/usr/bin/env bash
set -euo pipefail
cd /opt/fupan/freqtrade
if [ ! -f .env ]; then
  echo "Missing .env. Create it from .env.example and fill Binance API credentials first." >&2
  exit 1
fi
docker compose -f docker-compose.live.yml pull
docker compose -f docker-compose.live.yml up -d
docker ps --filter name=fupan-freqtrade-live
