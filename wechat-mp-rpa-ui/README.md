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
D:\www\wechat-mp-rpa\frontend\dist
```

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
such as `wechat-mp-rpa-ui`, after which the server-side publish script
can build and deploy from Git.
