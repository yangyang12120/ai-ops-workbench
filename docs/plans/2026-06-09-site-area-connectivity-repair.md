# Site Area Connectivity Repair Implementation Plan

> **For Claude:** Use `${SUPERPOWERS_SKILLS_ROOT}/skills/collaboration/executing-plans/SKILL.md` to implement this plan task-by-task.

**Goal:** Restore website area connectivity after the June 9 smoke test, especially production backend route parity, mobile ICP placement, Codx availability messaging, and repeatable regression checks.

**Architecture:** The public site is served by Cloudflare Pages, with API traffic proxied through the Cloudflare Worker to the private Node backend. Frontend fixes should stay in `wechat-mp-rpa-ui`, while backend parity fixes should sync the clean `backend/*.mjs` source into the private runtime directory and restart the API process. Verification must cover both direct backend health and public `https://www.xiaoyingying.top` paths.

**Tech Stack:** Vue 3 + Vite frontend, Node/Express-style backend in `.mjs` modules, Cloudflare Pages/Worker edge routing, PM2/private Windows runtime, Playwright/mobile smoke checks.

---

## Current Findings

- Public static assets load correctly from `https://www.xiaoyingying.top/`.
- Login and core state are connected: `/api/auth/login` succeeds, `/api/state` returns active scene and model configuration.
- Most common APIs return expected 200 or validation 400 responses.
- Production public routes currently missing: `/api/new-media/hotspots` and `/api/pr/crisis-radar` return 404.
- Local source already defines those routes in `backend/server.mjs`, while `D:\www\wechat-mp-rpa\backend\server.mjs` does not. This means the production runtime backend is behind the repository source.
- `/api/codx/health` returns 503 because the Codx upstream is unavailable. The frontend should clearly degrade rather than look broken.
- Mobile screenshots show the ICP footer overlapping the bottom navigation.
- `/api/v1/wechat/crawl` returns 500 for an empty request body. It should fail early with a user-facing 400 validation error.

## Execution Notes: 2026-06-09

- Frontend ICP footer fix was committed in `fb27269` and pushed to `master`.
- WeChat crawl validation was committed in `509070f` and pushed to `master`.
- Production backend is on Tencent Lighthouse `YOUR_SERVER_IP`, not this workstation. Do not treat local `D:\www\wechat-mp-rpa` as production.
- Production backend runtime path is `C:\www\wechat-mp-rpa\backend`; production shared repo path is `C:\www\shared`.
- Production server could not fetch GitHub raw or `git fetch origin master` during this run, so backend files were deployed through Tencent Cloud TAT in chunks.
- Production backup created before overwrite: `C:\www\backups\backend-sync-20260609-111519`.
- Production PM2 process `xiaoyingying-api` was restarted; observed process path `C:\Users\Administrator\.workbuddy\binaries\node\versions\22.12.0\node.exe C:\www\wechat-mp-rpa\backend\server.mjs`.
- Verified public `https://www.xiaoyingying.top/api/new-media/hotspots` with an `operation` login returned HTTP 200.
- Verified public `https://www.xiaoyingying.top/api/pr/crisis-radar?limit=20` with an `operation` login returned HTTP 200.
- Verified public `https://www.xiaoyingying.top/api/v1/wechat/crawl` empty POST with an `operation` login returned HTTP 400.
- Verified `https://api.xiaoyingying.top/api/state` returned HTTP 200.
- Verified `https://www.xiaoyingying.top/` and `/login` contain `豫ICP备2026023711号` and the responsive `site-icp-footer` class.
- Remaining known degraded feature: `https://www.xiaoyingying.top/api/codx/health` returns HTTP 503 because Codx upstream `127.0.0.1:3001` is not running on the production server.

## Task 1: Production Backend Route Parity

**Files:**
- Source: `backend/server.mjs`
- Runtime target: `D:\www\wechat-mp-rpa\backend\server.mjs`
- Tooling: `backend/sync-backend-to-runtime.ps1`

**Step 1: Confirm source backend is clean**

Run:

```powershell
git diff -- backend
node --check backend\server.mjs
```

Expected:

- `git diff -- backend` has no output.
- `node --check` exits 0.

**Step 2: Confirm runtime is missing the routes**

Run:

```powershell
Select-String -Path 'D:\www\wechat-mp-rpa\backend\server.mjs' -Pattern 'new-media/hotspots','pr/crisis-radar'
```

Expected:

- No route matches before sync.

**Step 3: Sync backend source to runtime**

Run:

```powershell
powershell -ExecutionPolicy Bypass -File .\backend\sync-backend-to-runtime.ps1 -RuntimeBackendDir D:\www\wechat-mp-rpa\backend
```

Expected:

- `server.mjs` and related backend modules are copied.
- The script reports successful `node --check`.

**Step 4: Restart private API**

Run the available private runtime restart path:

```powershell
pm2 restart xiaoyingying-api
```

If PM2 is unavailable, inspect the existing runtime deploy/restart scripts under `D:\www\wechat-mp-rpa` and use the project-owned restart command.

Expected:

- API process restarts cleanly.
- `http://127.0.0.1:3088/api/state` returns 200.

**Step 5: Verify public route parity**

Run:

```powershell
Invoke-WebRequest -UseBasicParsing 'https://www.xiaoyingying.top/api/new-media/hotspots'
Invoke-WebRequest -UseBasicParsing 'https://www.xiaoyingying.top/api/pr/crisis-radar?limit=20'
```

Expected:

- No 404.
- Responses are either 200 with data or an intentional auth/validation status with JSON.

## Task 2: Mobile ICP Footer Placement

**Files:**
- Modify: `wechat-mp-rpa-ui/index.html`
- Modify: `wechat-mp-rpa-ui/login.html`

**Step 1: Replace inline footer styling with `.site-icp-footer`**

Add a small page-local style block in both HTML files. On desktop the filing number remains fixed at bottom right. On mobile it moves above the bottom navigation safe area.

**Step 2: Build the frontend**

Run:

```powershell
cd wechat-mp-rpa-ui
npm run build
```

Expected:

- Vite build exits 0.

**Step 3: Verify mobile screenshot**

Run the mobile smoke script against the deployed or local site:

```powershell
cd wechat-mp-rpa-ui
$env:MOBILE_SMOKE_BASE_URL='https://www.xiaoyingying.top/'
npm run smoke:mobile
```

Expected:

- Dashboard and operation pages render.
- ICP footer no longer overlaps the bottom navigation.

## Task 3: WeChat Crawl Request Validation

**Files:**
- Modify: `backend/server.mjs`

**Step 1: Locate the crawl handler**

Run:

```powershell
Select-String -Path backend\server.mjs -Pattern '/api/v1/wechat/crawl' -Context 8,24
```

**Step 2: Add early validation**

Before the handler touches crawler/session logic, validate the required body fields. Empty JSON should return:

```json
{
  "ok": false,
  "error": "公众号文章抓取需要提供链接或任务参数"
}
```

with HTTP 400.

**Step 3: Verify locally**

Run:

```powershell
node --check backend\server.mjs
```

Expected:

- Syntax check exits 0.

**Step 4: Deploy with Task 1 flow**

Use the same backend sync and restart steps, then verify:

```powershell
Invoke-WebRequest -UseBasicParsing 'https://www.xiaoyingying.top/api/v1/wechat/crawl' -Method POST -ContentType 'application/json' -Body '{}'
```

Expected:

- HTTP 400 with the validation message, not HTTP 500.

## Task 4: Codx Availability Degradation

**Files:**
- Inspect: `backend/server.mjs`
- Inspect/modify if needed: `wechat-mp-rpa-ui/src/components/ai/AiTaskBar.vue`

**Step 1: Verify current behavior**

Run:

```powershell
Invoke-WebRequest -UseBasicParsing 'https://www.xiaoyingying.top/api/codx/health'
```

Expected:

- HTTP 503 while upstream `127.0.0.1:3001` is not running.

**Step 2: Decide operational state**

Choose one:

- Start and supervise the Codx upstream, then `/api/codx/health` must return 200.
- Keep Codx disabled, and ensure the UI shows a clear unavailable state without repeated failing actions.

**Step 3: Verify frontend messaging**

Use a logged-in browser session and open the AI assistant area. Expected:

- Codx-only actions are disabled or labeled unavailable.
- Normal AI assistant functions continue to use the configured model provider.

## Task 5: Scene Deep-Link Policy

**Files:**
- Inspect: `wechat-mp-rpa-ui/src/stores/app.js`
- Inspect: `wechat-mp-rpa-ui/src/workspaceRegistry.js`

**Step 1: Reproduce**

Open URLs such as:

```text
https://www.xiaoyingying.top/?scene=operation&page=pr-management
```

Expected:

- Either route opens when the logged-in session is allowed to use that scene, or the app redirects to the current scene intentionally.

**Step 2: Document the policy**

If scene is account/session locked, keep the redirect and add a small developer note in the relevant store. If deep-link switching is required, update initialization order so query parameters are applied after user scene permissions are known.

## Task 6: Regression Checklist

**Files:**
- Create or update: `docs/audits/2026-06-09-site-area-regression-checklist.md`

**Checklist:**

- Public home page loads with all static assets 200.
- Login succeeds for each intended scene account.
- `/api/state` returns 200 after login.
- New media routes return non-404.
- PR routes return non-404.
- AI chat/extract streams return SSE headers and first event.
- Feishu SSE holds connection without worker timeout errors.
- Mobile dashboard, pipeline, new media, PR, AI assistant, and login pages render at iPhone SE and iPhone 13 widths.
- ICP footer is visible and does not overlap bottom navigation.
- `api.xiaoyingying.top` TLS health returns 200 or redirects by policy.

## Task 7: Commit and Push

**Step 1: Stage only owned files**

Run:

```powershell
git status --short
git add docs/plans/2026-06-09-site-area-connectivity-repair.md wechat-mp-rpa-ui/index.html wechat-mp-rpa-ui/login.html
git diff --cached --name-status
```

Expected:

- Only the plan and ICP footer files are staged.

**Step 2: Commit**

Run:

```powershell
git commit -m "fix: stabilize site connectivity smoke issues"
```

**Step 3: Push**

Run:

```powershell
git push origin HEAD
```

Expected:

- Cloudflare Pages receives the frontend change.
- Backend runtime sync is handled separately by Task 1 because it is not deployed by Pages.
