# Frontend Backend Connectivity Fixes Implementation Plan

> **For Claude:** Use `${SUPERPOWERS_SKILLS_ROOT}/skills/collaboration/executing-plans/SKILL.md` to implement this plan task-by-task.

**Goal:** Fix the known frontend/backend connectivity gaps found in the June 8, 2026 audit, prioritizing user-visible broken or fragile website functions.

**Architecture:** Keep the current single-site Cloudflare Pages frontend plus backend API runtime. Preserve the TCP socket fallback for Tencent/DNSPod origin issues, but route stream/SSE endpoints through standard fetch so response bodies are not buffered. Keep source-of-truth build output in `wechat-mp-rpa-ui/dist` and document any runtime mirroring instead of changing deployment semantics blindly.

**Tech Stack:** Vue 3 + Vite frontend, Express 5 backend, Cloudflare Worker proxy, PowerShell deployment checks.

---

## Current Audit Baseline

- `npm.cmd run build` from `wechat-mp-rpa-ui` passes.
- `node --check backend\server.mjs` passes.
- `https://www.xiaoyingying.top/api/state` returns backend JSON.
- `http://YOUR_SERVER_IP:3088/api/state` returns backend JSON.
- `https://api.xiaoyingying.top/api/state` fails TLS trust on this workstation.
- Frontend API route scan found no broad missing backend route for active pages.
- Known risk points:
  - Cloudflare Worker TCP path buffers stream/SSE responses.
  - API origin TLS/reverse proxy is unhealthy.
  - Local backend cannot start unless backend dependencies are installed.
  - Source backend static `distDir` points to `frontend/dist`, while source frontend builds to `wechat-mp-rpa-ui/dist`.
  - Codx taskbar depends on `CODX_BASE_URL`, defaulting to `http://127.0.0.1:3001`.
  - `resourceApi.js` targets `/api/v1/resources`, but no backend route exists and it is currently unused.

## Task 1: Route Stream And SSE Endpoints Around Worker TCP Buffering

**Files:**
- Modify: `cloudflare/api-proxy-worker.js`
- Test: Worker route smoke checks after deployment

**Problem:**
`fetchViaTcp()` reads `socket.readable` with `arrayBuffer()`, so long-lived SSE or streaming responses are buffered until the connection closes. This affects:
- `/api/v1/ai/extract`
- `/api/ai/chat`
- `/api/feishu/sse`

**Implementation Steps:**

1. Extend `NO_STORE_PATHS` with:
   - `/api/v1/ai/extract`
   - `/api/ai/chat`
   - `/api/feishu/sse`

2. Extend `FETCH_ONLY_PATHS` with the same three paths so Worker uses standard `fetch()` for these endpoints.

3. Add a short comment above `FETCH_ONLY_PATHS` explaining that TCP fallback buffers full responses and must not be used for SSE/streaming endpoints.

4. Verify syntax/format by reading the Worker file and running a lightweight grep:
   ```powershell
   Select-String -Path cloudflare\api-proxy-worker.js -Pattern '/api/v1/ai/extract','/api/ai/chat','/api/feishu/sse'
   ```

5. Deploy Worker only after code review:
   ```powershell
   npx.cmd wrangler deploy cloudflare\api-proxy-worker.js
   ```

6. Verify auth/state remains good:
   ```powershell
   Invoke-WebRequest -UseBasicParsing https://www.xiaoyingying.top/api/state | Select-Object StatusCode,Content
   ```

7. Verify stream endpoints do not return DNSPod/TCP buffering errors:
   - Log in through the UI.
   - Open AI file assistant and ask a small question against one selected file.
   - Open personal document library and check Feishu SSE connection does not immediately error.

**Expected Result:**
AI streaming and Feishu SSE no longer hang behind the Worker TCP fallback.

**Commit:**
```powershell
git add cloudflare\api-proxy-worker.js
git commit -m "fix: route streaming api through worker fetch"
```

## Task 2: Fix API Origin HTTPS / TLS Health

**Files:**
- No repo source change expected unless documenting final server config.
- Optional modify after verification: `task-reports/api-origin-tls-fix-20260608.md`

**Problem:**
`https://api.xiaoyingying.top/api/state` fails TLS trust while `www` Worker and direct IP return JSON. This is a server/reverse-proxy/certificate issue, not a frontend issue.

**Implementation Steps:**

1. On the server, inspect HTTPS certificate and reverse proxy for `api.xiaoyingying.top`.

2. Ensure the API vhost proxies to local backend:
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

3. Renew or install the certificate chain for `api.xiaoyingying.top`.

4. Verify from this workstation:
   ```powershell
   Invoke-WebRequest -UseBasicParsing https://api.xiaoyingying.top/api/state | Select-Object StatusCode,Content
   Invoke-WebRequest -UseBasicParsing https://www.xiaoyingying.top/api/state | Select-Object StatusCode,Content
   ```

5. Confirm both return JSON with `code:0`.

6. If server config was changed, write a short task report with exact date, affected vhost, and verification output.

**Expected Result:**
Both official API origin and Worker API route return backend JSON over HTTPS.

## Task 3: Make Local Backend Startup Reproducible

**Files:**
- Modify: `backend/README.md`
- Optional modify: `PROJECT_CONTEXT.md`

**Problem:**
`node --check backend\server.mjs` passes, but `node backend\server.mjs` fails in the source repo if backend dependencies are not installed. The backend package has its own `package.json`.

**Implementation Steps:**

1. Update `backend/README.md` local development section with:
   ```powershell
   cd <repo>\backend
   npm.cmd install
   npm.cmd run check
   $env:PORT='3099'
   npm.cmd start
   ```

2. Note that runtime deployment root may install `backend/package.json` as `<runtime>\package.json`, but source development should install from `<repo>\backend`.

3. Verify locally after install:
   ```powershell
   cd backend
   npm.cmd run check
   ```

4. If dependencies are installed during execution, do not commit `node_modules`.

**Expected Result:**
Future reviewers can start the backend locally without hitting `ERR_MODULE_NOT_FOUND`.

**Commit:**
```powershell
git add backend\README.md PROJECT_CONTEXT.md
git commit -m "docs: clarify backend local startup"
```

## Task 4: Decide And Document Static Dist Runtime Path

**Files:**
- Modify: `backend/README.md`
- Optional modify: `PROJECT_CONTEXT.md`
- Do not modify generated `dist`.

**Problem:**
Backend source serves `frontend/dist`, while frontend source builds to `wechat-mp-rpa-ui/dist`. Cloudflare-first deployment is fine, but local backend serving from the source repo is confusing.

**Implementation Options:**

Option A, documentation-only:
- Keep `backend/server.mjs` unchanged.
- Document that backend source expects runtime layout `<runtime>\frontend\dist`.
- Document mirroring command from `wechat-mp-rpa-ui\dist` to runtime `frontend\dist`.

Option B, dev fallback:
- Modify `backend/server.mjs` to use `frontend/dist` if present, otherwise `wechat-mp-rpa-ui/dist`.
- Keep production behavior unchanged when runtime `frontend/dist` exists.

**Recommended:**
Use Option A first. Use Option B only if local full-stack serving is a recurring workflow.

**Verification for Option A:**
```powershell
cd wechat-mp-rpa-ui
npm.cmd run build
Test-Path dist\index.html
```

**Expected Result:**
No one mistakes Cloudflare source build output for backend runtime static root.

## Task 5: Add Codx Upstream Health Visibility

**Files:**
- Modify: `backend/server.mjs`
- Modify: `wechat-mp-rpa-ui/src/components/ai/AiTaskBar.vue`
- Optional modify: `wechat-mp-rpa-ui/src/stores/app.js`

**Problem:**
The Codx taskbar is visible, but backend `/api/codx/process` depends on `CODX_BASE_URL`, defaulting to `http://127.0.0.1:3001`. If that upstream is not running on the server, the feature fails late with an upstream/timeout error.

**Implementation Steps:**

1. Add a backend health endpoint:
   ```text
   GET /api/codx/health
   ```

2. The endpoint should call `${CODX_BASE_URL}/api/health` if available, or return `{ ok:false, configured:false }` when unavailable. Keep timeout short, around 2 seconds.

3. In `AiTaskBar.vue`, fetch this health state when the taskbar opens or before submit.

4. If unavailable, disable submit and show a concise status message such as `Codx service unavailable`.

5. Verification:
   ```powershell
   node --check backend\server.mjs
   cd wechat-mp-rpa-ui
   npm.cmd run build
   ```

6. Optional live check after deployment:
   ```powershell
   Invoke-WebRequest -UseBasicParsing https://www.xiaoyingying.top/api/codx/health
   ```

**Expected Result:**
Users see Codx availability before submitting work, instead of waiting for a 120s timeout.

**Commit:**
```powershell
git add backend\server.mjs wechat-mp-rpa-ui\src\components\ai\AiTaskBar.vue
git commit -m "fix: show codx upstream availability"
```

## Task 6: Remove Or Backlog Unused Resource API

**Files:**
- Option A delete: `wechat-mp-rpa-ui/src/services/resourceApi.js`
- Option B document: `docs/plans/2026-06-08-frontend-backend-connectivity-fixes.md`

**Problem:**
`resourceApi.js` targets `/api/v1/resources`, but no backend route exists and no frontend code imports it.

**Implementation Steps:**

1. Confirm no imports:
   ```powershell
   rg "resourceApi|fetchResources|createResource|fetchResourceStats" wechat-mp-rpa-ui\src
   ```

2. If no imports, delete the file to avoid future accidental use.

3. If product wants a resource module later, create a separate feature plan for `/api/v1/resources`.

4. Verify:
   ```powershell
   cd wechat-mp-rpa-ui
   npm.cmd run build
   ```

**Expected Result:**
No dead API wrapper advertises a backend capability that does not exist.

**Commit:**
```powershell
git add -A wechat-mp-rpa-ui\src\services\resourceApi.js
git commit -m "chore: remove unused resource api wrapper"
```

## Task 7: Full Regression Checklist

Run after all selected tasks:

```powershell
cd <repo>\wechat-mp-rpa-ui
npm.cmd run build
```

```powershell
cd <repo>
node --check backend\server.mjs
```

```powershell
Invoke-WebRequest -UseBasicParsing https://www.xiaoyingying.top/api/state | Select-Object StatusCode,Content
Invoke-WebRequest -UseBasicParsing http://YOUR_SERVER_IP:3088/api/state | Select-Object StatusCode,Content
```

If Task 2 is complete:

```powershell
Invoke-WebRequest -UseBasicParsing https://api.xiaoyingying.top/api/state | Select-Object StatusCode,Content
```

Manual UI checks:

- Login to New Media Operations.
- Confirm status page loads and no login loop occurs.
- Generate a small article package.
- Generate one cover image if quota allows.
- Open WeChat capture page and confirm session badge.
- Open Files and ask AI assistant a short file question.
- Open PR Operations, load Products/Customers/Staff/Schedule.
- Open Personal Document Library and confirm Feishu SSE does not immediately error.

## Deployment Notes

- Frontend source deploys through Cloudflare Pages from `master`.
- Worker change requires Wrangler deployment.
- Backend source change requires server sync/restart.
- Server TLS fix is outside the repo and must be verified with public HTTPS checks.
- Do not commit `wechat-mp-rpa-ui/dist` or `node_modules`.

## Execution Record

Completed locally on 2026-06-08:

- Task 1 source change: stream/SSE API paths were added to Worker no-store and fetch-only routing.
- Task 3 source change: backend local startup and runtime static `dist` layout were documented.
- Task 4 source decision: used documentation-only Option A.
- Task 5 source change: added `GET /api/codx/health`, taskbar health status, disabled submit while Codx is unreachable, and switched Codx submit to authenticated fetch.
- Task 6 source change: removed unused `wechat-mp-rpa-ui/src/services/resourceApi.js` after confirming no imports.

Verified locally:

```powershell
node --check .\backend\server.mjs
cd .\wechat-mp-rpa-ui
npm.cmd run build
rg "resourceApi|fetchResources|createResource|fetchResourceStats|updateResource|deleteResource" .\wechat-mp-rpa-ui\src
Select-String -Path .\cloudflare\api-proxy-worker.js -Pattern "api/v1/ai/extract|api/ai/chat|api/feishu/sse|TCP fallback buffers"
git diff --check
```

External/deployment status after execution:

- Worker was deployed and smoke tested.
- Backend runtime was patched and PM2 was restarted through Tencent Cloud TAT.
- `https://api.xiaoyingying.top/api/state` TLS/reverse-proxy health was fixed on the server and verified from this workstation.
- Remaining manual browser checks: AI streaming and Feishu SSE should be clicked through with a logged-in browser session and any required AI/image quota.

Worker deployment completed on 2026-06-08:

- Command: `npx.cmd wrangler deploy cloudflare\api-proxy-worker.js`
- Worker version: `e760c7ca-9480-421c-875f-e6d030b88053`
- Verified `https://www.xiaoyingying.top/api/state` returned HTTP 200.
- Verified direct backend `http://YOUR_SERVER_IP:3088/api/state` returned HTTP 200.
- Verified login smoke check through Worker returned HTTP 200 and follow-up state showed `loggedIn:true`.
- At this point `https://api.xiaoyingying.top/api/state` still failed TLS trust; the server-side TLS fix is recorded below.

Backend access/deployment notes on 2026-06-08:

- Remote backend runtime is on the production server, not this workstation.
- Direct backend API `http://YOUR_SERVER_IP:3088/api/state` is reachable.
- SSH `22`, WinRM `5985/5986`, and SMB `445` were not reachable from this workstation.
- RDP `3389` is reachable.
- Tencent Cloud TAT was available after using the current Tencent Cloud credentials, so server-side checks and minimal patches were performed without RDP.
- Because `C:\www\shared` had server-local uncommitted changes and was behind `origin/master`, no full `git pull` was performed during this fix.

Backend Codx health deployment completed on 2026-06-08:

- Located production instance through Tencent Cloud Lighthouse:
  - Instance: `lhins-bem6gpce`
  - Region: `ap-shanghai`
  - Public IP: `YOUR_SERVER_IP`
  - OS: Windows Server 2022
- Confirmed Tencent Cloud Automation Tools/TAT agent was online.
- Because `C:\www\shared` was 32 commits behind and had server-local uncommitted changes, avoided a full `git pull`.
- Applied a minimal backed-up patch to:
  - `C:\www\wechat-mp-rpa\backend\server.mjs`
  - `C:\www\shared\backend\server.mjs`
- Backup suffix: `.codx-health-bak-<yyyyMMdd-HHmmss>`
- Verified `node --check C:\www\wechat-mp-rpa\backend\server.mjs`.
- Restarted PM2 process `xiaoyingying-api`; new PID observed as `12984`, status `online`.
- Verified from workstation:
  - `https://www.xiaoyingying.top/api/state` returned HTTP 200.
  - `http://YOUR_SERVER_IP:3088/api/state` returned HTTP 200.
  - Authenticated `https://www.xiaoyingying.top/api/codx/health` returned HTTP 503 with `{"ok":false,"data":{"ok":false,"configured":true,"error":"fetch failed"}}`.
- Server-side probe confirmed `127.0.0.1:3001` is not listening, so Codx upstream is not running on the production server.

Current Codx result:

- Frontend/backend route is now wired and no longer 404s.
- The remaining broken function is the Codx upstream service itself, expected at `CODX_BASE_URL` default `http://127.0.0.1:3001`.

API origin TLS fix completed on 2026-06-08:

- Root cause: `api.xiaoyingying.top` was still presenting a Cloudflare Origin certificate, so normal clients failed with `SELF_SIGNED_CERT_IN_CHAIN` / untrusted root.
- Updated `C:\BtSoft\nginx\conf\vhost\api.xiaoyingying.top.conf` to use:
  - `C:/BtSoft/nginx/conf/cert/api.xiaoyingying.top/fullchain.pem`
  - `C:/BtSoft/nginx/conf/cert/api.xiaoyingying.top/privkey.pem`
- Removed a UTF-8 BOM introduced during config editing after `nginx -t` reported `unknown directive "server"`.
- Found duplicate Nginx master/worker groups; the stale group was still returning the old Cloudflare Origin certificate.
- Performed a controlled Nginx restart after `nginx -t` passed, then verified local SNI returned:
  - Subject: `CN=api.xiaoyingying.top`
  - Issuer: `CN=E8, O=Let's Encrypt, C=US`
  - Expiry: `2026-08-14T18:38:42`
- Verified from this workstation:
  - `https://api.xiaoyingying.top/api/state` returned HTTP 200 with normal TLS trust.
  - Node TLS strict verification returned `authorized: true`.
  - `https://www.xiaoyingying.top/api/state` still returned HTTP 200.

Final regression status on 2026-06-08:

- `node --check .\backend\server.mjs` passed.
- `npm.cmd run build` from `wechat-mp-rpa-ui` passed.
- Worker route smoke checks passed for `/api/state` and login state through `https://www.xiaoyingying.top`.
- Direct backend `http://YOUR_SERVER_IP:3088/api/state` returned HTTP 200.
- Official API origin `https://api.xiaoyingying.top/api/state` returned HTTP 200 with trusted TLS.
- Authenticated `https://www.xiaoyingying.top/api/codx/health` returned HTTP 503 with `{"ok":false,"data":{"ok":false,"configured":true,"error":"fetch failed"}}`, which confirms the route is wired and `127.0.0.1:3001` is the remaining unavailable upstream.
- `resourceApi.js` removal was verified by source search and frontend build.
