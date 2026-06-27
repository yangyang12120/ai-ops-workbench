#!/bin/sh
set -eu

cd /app

if command -v python >/dev/null 2>&1; then
  python tools/build_dashboard.py --root /app
elif command -v python3 >/dev/null 2>&1; then
  python3 tools/build_dashboard.py --root /app
else
  echo "python not found in this image; serving existing dashboard/data.js"
fi

exec sh /app/tools/static-server.sh
