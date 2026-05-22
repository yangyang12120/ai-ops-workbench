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

For this project, frontend delivery is git-first:

1. Run `npm run build` from `wechat-mp-rpa-ui`.
2. Confirm `dist/` is visible in `git status`.
3. Commit source changes and generated `dist/` together when the latest build should be stored in the repository.
4. Mirror the same `dist/` to `\\192.168.0.26\www\wechat-mp-rpa\frontend\dist` when the shared/public deployment needs to stay current.

Do not hand-edit files inside `dist/`; always regenerate them from source.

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
