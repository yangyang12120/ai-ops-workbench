# Backend Sync Guide

This repository now includes the backend source mirror used for the
Feishu import and document workflow.

## Source files in Git

- `backend/server.mjs`
- `backend/browser.mjs`

These files are the Git-tracked source mirrors of the runtime backend
files.

## Runtime target on the server

Copy the Git-tracked backend files into:

```text
D:\www\wechat-mp-rpa\backend
```

## Recommended server flow

After pulling the repo:

```powershell
git -C D:\www\shared pull --ff-only origin master
powershell -ExecutionPolicy Bypass -File D:\www\shared\backend\sync-backend-to-runtime.ps1
```

This script will:

1. Copy `backend/server.mjs` to `D:\www\wechat-mp-rpa\backend\server.mjs`
2. Copy `backend/browser.mjs` to `D:\www\wechat-mp-rpa\backend\browser.mjs`
3. Run `node --check` against the runtime `server.mjs`

## Optional restart

If the server already has a restart script, run it after sync:

```powershell
powershell -ExecutionPolicy Bypass -File D:\www\shared\backend\sync-backend-to-runtime.ps1 `
  -Restart `
  -RestartScriptPath 'D:\www\wechat-mp-rpa\deploy\backend\restart-private-api.cmd'
```

If there is no restart script on the server, use the existing backend
process restart method after the copy succeeds.
