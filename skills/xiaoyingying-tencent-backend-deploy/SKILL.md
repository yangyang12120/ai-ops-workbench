---
name: xiaoyingying-tencent-backend-deploy
description: Use when deploying, syncing, restarting, or verifying the xiaoyingying/neirong-yunying production backend on Tencent Lighthouse through Tencent Cloud TAT, especially when server git pull, SSH, or PATH-based Node commands are unreliable.
---

# xiaoyingying Tencent Backend Deploy Skill

Use this for production backend sync/restart work on the xiaoyingying server. It is not for frontend Cloudflare Pages deployments.

## Known Production Shape

- Tencent Lighthouse public IP: `YOUR_SERVER_IP`.
- TAT instance used in recent successful runs: `lhins-bem6gpce`, region `ap-shanghai`.
- Runtime root: `C:\www\wechat-mp-rpa`.
- Runtime backend: `C:\www\wechat-mp-rpa\backend`.
- Shared repo mirror: `C:\www\shared`.
- PM2 app: `xiaoyingying-api`.
- Reliable runtime binaries:
  - Node: `C:\Users\Administrator\.workbuddy\binaries\node\versions\22.12.0\node.exe`
  - npm: `C:\Users\Administrator\.workbuddy\binaries\node\versions\22.12.0\npm.cmd`
  - PM2: `C:\Users\Administrator\.workbuddy\binaries\node\versions\22.12.0\pm2.cmd`

## Workflow

1. Read `PROJECT_CONTEXT.md` and confirm whether the backend actually changed.
2. Check local VCS state:
   - `git status -sb`
   - `git rev-parse --short HEAD`
   - `git rev-parse --short origin/master`
3. Do not deploy from a dirty working tree file. If local files are dirty, package backend files from `origin/master` with `git show origin/master:<path>`.
4. If trying the server-native flow, watch for known failures:
   - `git -C C:\www\shared pull --ff-only origin master` can hang or fail due GitHub connectivity.
   - TAT PowerShell may not have `node` in `PATH`, so scripts that call plain `node` can fail even when runtime Node exists.
5. Preferred fallback when server Git/PATH is unreliable:
   - Build a compressed payload from `origin/master` for all backend modules and `backend/package*.json`.
   - Upload through TAT in chunks.
   - On server, back up current runtime/shared backend to `C:\www\backups\backend-sync-<stamp>`.
   - Expand the payload into a temp folder.
   - Copy `backend\*.mjs` into both runtime backend and shared backend.
   - Copy `package.json` and `package-lock.json` to the runtime root and shared backend.
   - Run explicit syntax checks with the known Node path.
   - Run explicit `npm install --omit=dev` from `C:\www\wechat-mp-rpa`.
   - Restart with the known PM2 path: `pm2.cmd restart xiaoyingying-api --update-env`.
6. Poll `http://127.0.0.1:3088/api/state` from the server until it returns 200 instead of relying on a fixed sleep.

## Verification

Before claiming success, verify:

- Runtime `server.mjs` has expected route markers, for example `/api/pr/crisis-radar` when deploying PR radar work.
- `node.exe --check C:\www\wechat-mp-rpa\backend\server.mjs` exits 0.
- PM2 shows `xiaoyingying-api` online with a fresh PID.
- Server-local smoke:
  - `POST http://127.0.0.1:3088/api/auth/login`
  - `GET http://127.0.0.1:3088/api/state`
  - feature endpoint such as `GET http://127.0.0.1:3088/api/pr/crisis-radar?limit=2`
- Public smoke from workstation:
  - `https://api.xiaoyingying.top/api/state`
  - `https://www.xiaoyingying.top/api/state`
  - authenticated feature endpoint through `https://www.xiaoyingying.top/api/...`

## Guardrails

- Never print cloud credentials, API keys, session cookies, or `.env` contents.
- Never run destructive Git commands such as reset/checkout on the server unless the user explicitly asks.
- Do not overwrite runtime data folders such as `sessions`, `workspace`, `logs`, or PR management JSON data except when the task explicitly requires data migration.
- Do not assume the credential document's default region is correct; the production instance was found in `ap-shanghai`.
- Do not commit temporary TAT scripts or generated payloads.
- Record new deployment traps in this skill or `PROJECT_CONTEXT.md` before final delivery.
