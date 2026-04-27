# AI Workflow

This repository is the Git source of truth for the frontend project and related reports.

## Repository layout

- `wechat-mp-rpa-ui/`
  - Frontend source project
  - Edit Vue pages, components, stores, services, `vite.config.js`, `package.json`, `index.html`, `login.html`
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

Backend runtime files live outside this Git repo:

- `D:\www\wechat-mp-rpa\backend`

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

For backend changes, edit the runtime backend files directly, then restart:

```powershell
D:\www\wechat-mp-rpa\deploy\backend\restart-private-api.cmd
```

## Quick rules for other AIs

- Frontend source goes in `wechat-mp-rpa-ui/`
- Backend runtime code goes in `D:\www\wechat-mp-rpa\backend`
- Do not modify `dist/` by hand
- Do not commit `node_modules/`
- Use Git as the authoritative sync path; shared copies are only deployment/runtime mirrors
