---
name: xiaoyingying-cloudflare-api-proxy
description: Use when xiaoyingying.top has login loops, API proxy failures, Cloudflare Worker issues, /api state errors, or Cloudflare Pages frontend cannot reach the backend.
---

# xiaoyingying Cloudflare API Proxy

Use this for `xiaoyingying.top` API/Worker/login-loop debugging.

## Source Of Truth

- Repo: `D:\git\neirong-yunying`
- Worker file: `cloudflare\api-proxy-worker.js`
- Worker config: `cloudflare\wrangler.toml`
- Official Worker origin: `BACKEND_ORIGIN=https://api.xiaoyingying.top`
- DNSPod-block bypass variables:
  - `BACKEND_TCP_HOST=api-origin.xiaoyingying.top`
  - `BACKEND_TCP_PORT=3088`
  - `BACKEND_TCP_HOST_HEADER=YOUR_SERVER_IP:3088`
- Backend service port on server: `3088`

## Debug Order

1. Check the Worker route:
   - `https://www.xiaoyingying.top/api/state`
2. Check the official backend origin:
   - `https://api.xiaoyingying.top/api/state`
3. Check direct server backend:
   - `http://YOUR_SERVER_IP:3088/api/state`
4. Interpret results:
   - If direct IP returns JSON but `api.xiaoyingying.top` fails, the problem is server domain HTTPS/reverse proxy/domain blocking, not frontend code.
   - If `www.../api/state` returns DNSPod webblock or redirects to `dnspod.qcloud.com/static/webblock.html`, the Worker is forwarding correctly but the origin domain is not returning backend JSON.
   - If direct IP works and any API-domain Host gets DNSPod filing/block HTML, use Worker TCP socket origin from `cloudflare/api-proxy-worker.js`; do not keep debugging frontend login.

## Guardrails

- Do not "fix" login loops by changing frontend auth logic before checking `/api/state`.
- Do not set the formal Worker origin to `http://YOUR_SERVER_IP:3088`; Cloudflare Worker direct IP fetch can trigger `error code: 1003`.
- Do not store Cloudflare API tokens in repo files.
- Keep auth/state routes no-store in both backend and Worker.
- Do not remove the Worker TCP socket fallback unless Tencent filing/proxy issues are fully fixed and verified.

## Current Working Worker Strategy

When Tencent Cloud blocks requests whose `Host` is `api.xiaoyingying.top` or `api-origin.xiaoyingying.top`, standard Worker `fetch()` will return DNSPod filing pages. Direct IP `fetch()` is also not acceptable because Cloudflare returns `error code: 1003`.

The working pattern is:

```toml
BACKEND_ORIGIN = "https://api.xiaoyingying.top"
BACKEND_TCP_HOST = "api-origin.xiaoyingying.top"
BACKEND_TCP_PORT = "3088"
BACKEND_TCP_HOST_HEADER = "YOUR_SERVER_IP:3088"
```

`BACKEND_TCP_HOST` gives Cloudflare a DNS hostname for socket connection, while `BACKEND_TCP_HOST_HEADER` avoids Tencent's domain filing block at the origin.

Verify login after deployment:

```powershell
$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$body = @{ username='<username>'; password='<password>'; sceneId='operation' } | ConvertTo-Json
Invoke-WebRequest https://www.xiaoyingying.top/api/auth/login -Method Post -ContentType 'application/json' -Body $body -WebSession $session -UseBasicParsing
Invoke-WebRequest https://www.xiaoyingying.top/api/state -WebSession $session -UseBasicParsing
```

Expected state includes `"loggedIn":true` and `"activeScene":"operation"`.

## Required Server-Side Fix

The server must make this command return JSON:

```powershell
curl.exe -i https://api.xiaoyingying.top/api/state
```

Nginx-style target:

```nginx
server {
    listen 443 ssl;
    server_name api.xiaoyingying.top;

    location / {
        proxy_pass http://127.0.0.1:3088;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

After server fix, verify:

```powershell
curl.exe -i https://api.xiaoyingying.top/api/state
curl.exe -i https://www.xiaoyingying.top/api/state
```
