# AI Workflow

> 先读完整协作手册：
>
> - `AI_COLLAB_PLAYBOOK.md`
>
> 这份文件保留为轻量入口说明；更完整的规则、路径、禁区和飞书设计原则都在上面的手册里。

This repository is the Git source of truth for the frontend project,
the tracked backend mirror, and related reports.

## Repository layout

- `wechat-mp-rpa-ui/`
  - Frontend source project
  - Edit Vue pages, components, stores, services, `vite.config.js`, `package.json`, `index.html`, `login.html`
- `backend/`
  - Git-tracked backend mirror for runtime deployment
  - Includes `server.mjs`, `browser.mjs`, and backend sync instructions
- `pr-management/`
  - Business data files for product/customer/ops workflows
- `task-reports/`
  - Task reports and investigation notes
- `chameleon-*.md/json/css`
  - Shared protocol, mock data, and design tokens

## Where to edit

### Frontend

Preferred source workspace for local iteration:

- `E:\npm-global\wechat-mp-rpa-ui`

Git worktree used for commits:

- `D:\git\neirong-yunying\wechat-mp-rpa-ui`

When changing frontend code, keep the repo copy in sync with the local workspace before committing.

### Backend

Backend runtime files execute from:

- `D:\www\wechat-mp-rpa\backend`

Git-tracked backend source mirror now lives in:

- `D:\git\neirong-yunying\backend`

Deployment scripts:

- Frontend publish: `D:\www\wechat-mp-rpa\deploy\frontend`
- Backend restart: `D:\www\wechat-mp-rpa\deploy\backend`

## What not to edit

- `node_modules/`
- `dist/`
- generated build output under `D:\www\wechat-mp-rpa\frontend\dist`

These are generated or ignored artifacts and should not be treated as source.

## Sync flow

### Frontend source update

1. Edit the frontend in `E:\npm-global\wechat-mp-rpa-ui`
2. Mirror the changes into `D:\git\neirong-yunying\wechat-mp-rpa-ui`
3. Commit and push from the Git worktree

Example:

```powershell
git -C D:\git\neirong-yunying add wechat-mp-rpa-ui AI_WORKFLOW.md
git -C D:\git\neirong-yunying commit -m "Update frontend and workflow guide"
git -C D:\git\neirong-yunying push origin master
```

### Server publish

On the server, pull the repo and publish from Git:

```powershell
git -C D:\www\shared pull origin master
D:\www\wechat-mp-rpa\deploy\frontend\publish-frontend.cmd
```

The publish script builds `wechat-mp-rpa-ui/` and writes the output to:

- `D:\www\wechat-mp-rpa\frontend\dist`

### Backend update

For backend changes, edit the runtime backend files locally, mirror them
into `backend/` in this repo, commit, push, then sync on the server.

Server sync command:

```powershell
powershell -ExecutionPolicy Bypass -File D:\www\shared\backend\sync-backend-to-runtime.ps1
```

After sync, restart the backend using the server's restart path.

Local runtime path:

```powershell
D:\www\wechat-mp-rpa\backend
```

## Quick rules for other AIs

- Frontend source goes in `wechat-mp-rpa-ui/`
- Backend Git-tracked mirror goes in `backend/`
- Backend runtime executes from `D:\www\wechat-mp-rpa\backend`
- Do not modify `dist/` by hand
- Do not commit `node_modules/`
- Use Git as the authoritative sync path; shared copies are only deployment/runtime mirrors
