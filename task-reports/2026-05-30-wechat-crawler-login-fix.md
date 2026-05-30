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
