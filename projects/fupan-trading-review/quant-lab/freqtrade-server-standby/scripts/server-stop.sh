#!/usr/bin/env bash
set -euo pipefail
cd /opt/fupan/freqtrade
docker compose -f docker-compose.live.yml down
