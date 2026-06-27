$ErrorActionPreference = "Stop"

$projectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$labRoot = Join-Path $projectRoot "quant-lab\freqtrade"

Push-Location $labRoot
try {
    @'
import hashlib
import hmac
import os
import time
import urllib.error
import urllib.parse
import urllib.request

key = os.environ.get("FREQTRADE__EXCHANGE__KEY", "")
secret = os.environ.get("FREQTRADE__EXCHANGE__SECRET", "")

print("env_key_present=", bool(key), "key_len=", len(key))
print("env_secret_present=", bool(secret), "secret_len=", len(secret))
print("key_sha256_8=", hashlib.sha256(key.encode()).hexdigest()[:8] if key else "missing")


def signed_request(label, base, path):
    if not key or not secret:
        print(label, "SKIP missing env")
        return

    query = urllib.parse.urlencode({
        "timestamp": int(time.time() * 1000),
        "recvWindow": 10000,
    })
    signature = hmac.new(secret.encode(), query.encode(), hashlib.sha256).hexdigest()
    url = f"{base}{path}?{query}&signature={signature}"
    req = urllib.request.Request(url, headers={"X-MBX-APIKEY": key})

    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            body = resp.read(240).decode(errors="replace")
            print(label, "OK", resp.status, body[:180].replace("\n", " "))
    except urllib.error.HTTPError as exc:
        body = exc.read(500).decode(errors="replace")
        print(label, "HTTP", exc.code, body.replace("\n", " "))
    except Exception as exc:
        print(label, "ERR", type(exc).__name__, str(exc))


def public_request(label, url):
    try:
        with urllib.request.urlopen(url, timeout=15) as resp:
            print(label, "OK", resp.status, resp.read(120).decode(errors="replace"))
    except Exception as exc:
        print(label, "ERR", type(exc).__name__, str(exc))


public_request("public_futures_time", "https://fapi.binance.com/fapi/v1/time")
signed_request("signed_spot_account", "https://api.binance.com", "/api/v3/account")
signed_request("signed_futures_account", "https://fapi.binance.com", "/fapi/v2/account")
signed_request("signed_sapi_capital_config", "https://api.binance.com", "/sapi/v1/capital/config/getall")
'@ | docker compose -f docker-compose.live.yml run --rm --entrypoint python freqtrade-live -
}
finally {
    Pop-Location
}
