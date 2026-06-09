# Site Area Regression Checklist - 2026-06-09

This checklist records the post-fix public-site regression state for `xiaoyingying.top`.

## Production Topology

- Frontend: Cloudflare Pages from GitHub `master`, root `wechat-mp-rpa-ui`.
- API edge: Cloudflare Worker routes `www.xiaoyingying.top/api/*` and related static API paths.
- API origin: Tencent Lighthouse `YOUR_SERVER_IP`.
- Production backend runtime: `C:\www\wechat-mp-rpa\backend`.
- Production shared repo mirror: `C:\www\shared`.
- Backend process: PM2 app `xiaoyingying-api`.
- Important trap: this workstation's `D:\www\wechat-mp-rpa` is not production.

## Fresh Verification

Run time: 2026-06-09 around 11:24 Asia/Shanghai.

| Area | Check | Result | Notes |
| --- | --- | --- | --- |
| Root domain | `https://xiaoyingying.top/` | 308 | Redirects to `https://www.xiaoyingying.top/`. |
| MP subdomain | `https://mp.xiaoyingying.top/` | 308 | Redirects to `https://www.xiaoyingying.top/`. |
| Main site | `https://www.xiaoyingying.top/` | 200 | Footer contains ICP license number `2026023711`. |
| Login page | `https://www.xiaoyingying.top/login` | 200 | Footer contains `site-icp-footer`. |
| API domain TLS | `https://api.xiaoyingying.top/api/state` | 200 | Trusted HTTPS path is healthy. |
| Worker API path | `https://www.xiaoyingying.top/api/state` | 200 | Works after operation login. |
| New media API | `/api/new-media/hotspots` | 200 | Was previously missing in production backend. |
| PR API | `/api/pr/crisis-radar?limit=20` | 200 | Was previously missing in production backend. |
| WeChat crawl validation | `/api/v1/wechat/crawl` empty POST | 400 | Expected validation error; no longer returns 500. |
| Codx health | `/api/codx/health` | 503 | Expected degraded state while local Codx upstream is unavailable. |

## Operation Workspace API Matrix

Authenticated as the operation workspace:

- `/api/templates`: 200
- `/api/topic-templates`: 200
- `/api/v1/files?scene_id=operation`: 200
- `/api/pr/products`: 200
- `/api/pr/customers`: 200
- `/api/pr/staff`: 200
- `/api/pr/schedule`: 200
- `/api/archive/index`: 200
- `/api/archive/search?q=`: 200
- `/api/v1/ai/memory`: 200
- `/api/v1/ai/document-intel`: 200
- `/api/codx/health`: 503 expected, JSON health response returned

## Remaining Known Degraded Feature

Codx is correctly wired through the backend and the frontend has health-gated availability UI. The production health endpoint returns JSON, but `ok=false` because the configured upstream on the production host is not reachable:

```json
{"ok":false,"data":{"ok":false,"configured":true,"error":"fetch failed"}}
```

Do not treat this as a Worker or frontend routing failure unless the upstream process is confirmed running on the production host.

## Repeatable Smoke Commands

```powershell
curl.exe -I https://www.xiaoyingying.top/
curl.exe -I https://www.xiaoyingying.top/login
curl.exe -I https://api.xiaoyingying.top/api/state
```

For authenticated API checks, log in through `/api/login` first and reuse the returned cookies for the endpoint matrix above.

## Deployment Notes

- Production backend deploy on 2026-06-09 was performed by syncing local `backend/` files to Tencent Lighthouse because the server could not fetch GitHub raw content and `git fetch origin master` reset with `Recv failure: Connection was reset`.
- A backup was created at `C:\www\backups\backend-sync-20260609-111519` before overwriting production backend files.
- PM2 reported `xiaoyingying-api` online and listening on port `3088` after restart.
- The three durable commits for this repair line are:
  - `fb27269 fix: plan site connectivity repairs`
  - `509070f fix: validate wechat crawl input`
  - `f64ce8e docs: record site connectivity deployment`
