# WeChat Crawler Login Fix

Date: 2026-05-30

## Problem

The New Media dashboard's official-account crawler kept failing before article search. A local reproduction showed:

- `/api/state` worked.
- Authenticated `/api/v1/wechat/crawl` reached the backend.
- The crawler failed at `ensureLoggedIn()` with `WeChat session expired`.
- The login endpoint used blocking automation, so `/api/login` did not return until QR login completed or timed out.

That made the UI feel broken: users clicked login but could not reliably see the QR preview or task state.

## Fix

- Changed `POST /api/login` / `POST /api/wechat-login` to start an asynchronous login task.
- The endpoint now returns `202` immediately with `task.id`, `previewUrl`, and `readyPreviewUrl`.
- The New Media dashboard now displays the login task, QR screenshot preview, refresh status action, and clearer disabled states while login is running.
- The crawler panel now uses `authorizedFetch` for login and crawl requests.

## Verification

```powershell
cd backend
npm.cmd run check

cd ..\wechat-mp-rpa-ui
npm.cmd run build
```

Additional smoke test:

- Started a temporary backend on port `3091` with an invalid WeChat browser channel to avoid opening Chrome.
- Authenticated to the app.
- Called `POST /api/login`.
- Confirmed it returned `202` in about 13 ms with preview URLs.

## Follow-Up

Users still need a valid WeChat official-account session before article crawling can succeed. If WeChat changes `searchbiz` or `appmsg` response formats, debug the browser-side JSON response in `backend/wechat-crawler.mjs` rather than replacing the feature with a third-party iframe.

## Deployment Status

The fix was pushed to GitHub, but the real backend runtime is on the server. Restarting or syncing `D:\www\wechat-mp-rpa\backend` on this workstation is only a local fallback check and does not deploy the production/server backend.

Server-side deployment still needs to be completed on the server:

```powershell
git -C D:\www\shared pull --ff-only origin master
powershell -ExecutionPolicy Bypass -File D:\www\shared\backend\sync-backend-to-runtime.ps1 `
  -RuntimeBackendDir D:\www\wechat-mp-rpa\backend
cd D:\www\wechat-mp-rpa
npm install --omit=dev
pm2 restart xiaoyingying-api
```

If the server uses a different process manager, restart the existing backend service after the sync script succeeds.
