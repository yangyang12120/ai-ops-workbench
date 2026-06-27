#!/bin/sh
set -eu

ROOT="${ROOT:-/app}"
IFS= read -r REQUEST_LINE || REQUEST_LINE=""
REQUEST_LINE="$(printf '%s' "$REQUEST_LINE" | tr -d '\r')"

while IFS= read -r line; do
  line="$(printf '%s' "$line" | tr -d '\r')"
  [ -z "$line" ] && break
done

METHOD="$(printf '%s' "$REQUEST_LINE" | awk '{print $1}')"
URL_PATH="$(printf '%s' "$REQUEST_LINE" | awk '{print $2}')"

if [ "$METHOD" != "GET" ] && [ "$METHOD" != "HEAD" ]; then
  printf 'HTTP/1.1 405 Method Not Allowed\r\nContent-Type: text/plain; charset=utf-8\r\nConnection: close\r\n\r\nMethod Not Allowed'
  exit 0
fi

[ -z "$URL_PATH" ] && URL_PATH="/dashboard/index.html"
URL_PATH="${URL_PATH%%\?*}"
[ "$URL_PATH" = "/" ] && URL_PATH="/dashboard/index.html"
URL_PATH="$(printf '%s' "$URL_PATH" | sed 's#^/##')"

case "$URL_PATH" in
  *..*|/*)
    printf 'HTTP/1.1 403 Forbidden\r\nContent-Type: text/plain; charset=utf-8\r\nConnection: close\r\n\r\nForbidden'
    exit 0
    ;;
esac

FILE="$ROOT/$URL_PATH"
if [ -d "$FILE" ]; then
  FILE="$FILE/index.html"
fi

if [ ! -f "$FILE" ]; then
  printf 'HTTP/1.1 404 Not Found\r\nContent-Type: text/plain; charset=utf-8\r\nConnection: close\r\n\r\nNot Found'
  exit 0
fi

case "$FILE" in
  *.html) TYPE="text/html; charset=utf-8" ;;
  *.css) TYPE="text/css; charset=utf-8" ;;
  *.js) TYPE="application/javascript; charset=utf-8" ;;
  *.png) TYPE="image/png" ;;
  *.jpg|*.jpeg) TYPE="image/jpeg" ;;
  *.webp) TYPE="image/webp" ;;
  *.md) TYPE="text/markdown; charset=utf-8" ;;
  *.csv) TYPE="text/csv; charset=utf-8" ;;
  *) TYPE="application/octet-stream" ;;
esac

SIZE="$(wc -c < "$FILE" | tr -d ' ')"
printf 'HTTP/1.1 200 OK\r\nContent-Type: %s\r\nContent-Length: %s\r\nConnection: close\r\n\r\n' "$TYPE" "$SIZE"
if [ "$METHOD" = "GET" ]; then
  cat "$FILE"
fi
