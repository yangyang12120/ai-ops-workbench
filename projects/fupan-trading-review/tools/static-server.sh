#!/bin/sh
set -eu

PORT="${PORT:-8765}"
ROOT="${ROOT:-/app}"
export ROOT

echo "Serving $ROOT on 0.0.0.0:$PORT"
exec nc -lk -p "$PORT" -e /app/tools/http-handler.sh
