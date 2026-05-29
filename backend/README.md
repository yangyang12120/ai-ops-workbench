# Backend Sync Guide

This directory is the Git-tracked backend source for the xiaoyingying API runtime.

## Runtime target on the server

Copy the backend runtime files into:

```text
D:\www\wechat-mp-rpa\backend
```

The runtime root is:

```text
D:\www\wechat-mp-rpa
```

The runtime root should contain `.env`, `package.json`, `node_modules`, `workspace`, `sessions`, and `logs`.

## Source files in Git

The backend is split across multiple `.mjs` modules. Do not copy only `server.mjs`.

Current runtime source modules include:

```text
backend\server.mjs
backend\browser.mjs
backend\article.mjs
backend\gemini-image.mjs
backend\gemini-web.mjs
backend\openai-article.mjs
backend\topic-templates.mjs
backend\wechat-publisher.mjs
```

The dependency list is:

```text
backend\package.json
```

## Project scope checks

The backend is shared by both website scenes, but feature work should still be scoped:

- New Media changes usually touch `openai-article.mjs`, `topic-templates.mjs`, `wechat-crawler.mjs`, or `wechat-publisher.mjs`.
- PR Operations changes usually touch PR data APIs in `server.mjs` and `pr-management` data files.
- Auth, AI gateway, upload, file archive, and runtime deployment changes are shared.

Before pushing a scoped backend change:

```powershell
powershell -ExecutionPolicy Bypass -File ..\scripts\check-project-scope.ps1 -Scope new-media
powershell -ExecutionPolicy Bypass -File ..\scripts\check-project-scope.ps1 -Scope pr-ops
```

Use `-Scope all` only for deliberate shared-runtime work.

## Recommended server flow

After pulling the repo:

```powershell
git -C D:\www\shared pull --ff-only origin master
powershell -ExecutionPolicy Bypass -File D:\www\shared\backend\sync-backend-to-runtime.ps1 `
  -RuntimeBackendDir D:\www\wechat-mp-rpa\backend
```

The script will:

1. Copy all `backend\*.mjs` files to `D:\www\wechat-mp-rpa\backend`.
2. Copy `backend\package.json` to `D:\www\wechat-mp-rpa\package.json`.
3. Run `node --check` against the runtime `server.mjs`.

Then install/update runtime dependencies and restart:

```powershell
cd D:\www\wechat-mp-rpa
npm install --omit=dev
pm2 restart xiaoyingying-api
```

If the server uses another process manager, restart the existing backend service after the copy succeeds.

## Optional restart script

If the server already has a restart script, run it after sync:

```powershell
powershell -ExecutionPolicy Bypass -File D:\www\shared\backend\sync-backend-to-runtime.ps1 `
  -RuntimeBackendDir D:\www\wechat-mp-rpa\backend `
  -Restart `
  -RestartScriptPath 'D:\www\wechat-mp-rpa\deploy\backend\restart-private-api.cmd'
```

## Health check

```powershell
Invoke-WebRequest http://127.0.0.1:3088/api/state -UseBasicParsing
```

Public checks should go through:

```text
https://api.xiaoyingying.top/api/state
https://www.xiaoyingying.top/api/state
```
