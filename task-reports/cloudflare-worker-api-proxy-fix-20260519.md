# Cloudflare Worker API Proxy Fix - 2026-05-19

## Problem

`www.xiaoyingying.top` is hosted by Cloudflare Pages and all API requests go through the `api-proxy` Worker. The backend server itself was healthy on `YOUR_SERVER_IP:3088`, but requests to `api.xiaoyingying.top` or `api-origin.xiaoyingying.top` were redirected to Tencent DNSPod filing/block pages when the HTTP `Host` header contained those domains.

This caused:

- `https://www.xiaoyingying.top/api/state` returning a DNSPod filing page or redirect.
- Login POST sometimes succeeding, followed by `/api/state` failing.
- Browser login looping back to the login page.

## Confirmed Healthy Layer

Direct backend service:

```powershell
curl.exe -i http://YOUR_SERVER_IP:3088/api/state
```

Expected result: `200 OK` JSON from `C:\www\wechat-mp-rpa`.

## Fix

`cloudflare/api-proxy-worker.js` now supports an optional Worker TCP socket origin. This bypasses Tencent domain filing interception while still keeping the browser-facing API on `www.xiaoyingying.top/api/*`.

Cloudflare Worker variables:

```toml
BACKEND_ORIGIN = "https://api.xiaoyingying.top"
BACKEND_TCP_HOST = "api-origin.xiaoyingying.top"
BACKEND_TCP_PORT = "3088"
BACKEND_TCP_HOST_HEADER = "YOUR_SERVER_IP:3088"
```

`BACKEND_ORIGIN` stays as fallback. Runtime traffic uses TCP socket origin when `BACKEND_TCP_HOST` is configured.

## Deploy Command

Run from `D:\git\neirong-yunying\cloudflare`:

```powershell
$env:CLOUDFLARE_API_TOKEN = "<Cloudflare API token>"
npx wrangler deploy
```

Do not deploy with only `BACKEND_ORIGIN=https://api.xiaoyingying.top` unless Tencent domain filing has been fixed, otherwise login will regress.

## Verification

```powershell
curl.exe -i https://www.xiaoyingying.top/api/state

$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$body = @{ username='admin'; password='change-me-in-env'; sceneId='operation' } | ConvertTo-Json
Invoke-WebRequest https://www.xiaoyingying.top/api/auth/login -Method Post -ContentType 'application/json' -Body $body -WebSession $session -UseBasicParsing
Invoke-WebRequest https://www.xiaoyingying.top/api/state -WebSession $session -UseBasicParsing
```

Expected:

- `/api/state` returns `200 OK` JSON.
- Login returns `{"ok":true,"sceneId":"operation"}`.
- Authenticated `/api/state` returns `"loggedIn":true` and `"activeScene":"operation"`.

## Notes For Other AI Agents

- Frontend login code is not the root cause when `/api/state` returns DNSPod HTML.
- Do not point Worker directly to `http://YOUR_SERVER_IP:3088`; Cloudflare Fetch returns `error code: 1003` for direct IP origin fetch.
- Do not rely on `api.xiaoyingying.top` HTTPS until Tencent filing/proxy configuration is repaired.
- If the server IP changes, update `BACKEND_TCP_HOST_HEADER` and the DNS A record for `api-origin.xiaoyingying.top`.
