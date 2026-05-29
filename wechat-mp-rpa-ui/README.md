# wechat-mp-rpa-ui

Frontend source project for the XY Workspace web app.

## Requirements

- Node.js 18+
- npm

## Install

```powershell
npm install
```

## Run locally

```powershell
npm run dev
```

## Build

```powershell
npm run build
```

The current Vite build writes output to:

```text
wechat-mp-rpa-ui\dist
```

For this project, frontend delivery is Cloudflare-first:

1. Commit source changes only.
2. Do not commit `wechat-mp-rpa-ui\dist`.
3. Let Cloudflare build and publish the frontend from Git.
4. Use backend deployment only when backend source changes.

Do not hand-edit files inside `dist/`; always regenerate them from source.

## Project scope checks

The website remains one frontend with login scene selection, but work should be committed by project scope:

```powershell
powershell -ExecutionPolicy Bypass -File ..\scripts\check-project-scope.ps1 -Scope new-media
powershell -ExecutionPolicy Bypass -File ..\scripts\check-project-scope.ps1 -Scope pr-ops
```

Use `-Scope all` only for deliberate shared shell, auth, layout, backend, Cloudflare, or tooling changes.

## Project files

- `src/` application source code
- `index.html` main entry
- `login.html` login entry
- `vite.config.js` Vite configuration
- `package.json` dependency and script definition

## Repo seeding workflow

When the remote repository does not yet contain the full frontend app,
use the deployment helper scripts under:

```text
D:\www\wechat-mp-rpa\deploy\frontend
```

They can mirror this local frontend project into a repository subfolder
such as `wechat-mp-rpa-ui`, after which the repository build output can
be committed and mirrored to the shared/public deployment directory.
