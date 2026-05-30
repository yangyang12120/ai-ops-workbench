# Frontend Build Git-First Retrospective

Date: 2026-05-21

Superseded note, 2026-05-30: this report is historical. The current rule is in `PROJECT_CONTEXT.md`, `project-scopes.json`, and `task-reports/2026-05-30-new-media-workflow-realignment.md`: Cloudflare Pages builds from GitHub `master`, `wechat-mp-rpa-ui/dist` is ignored, and generated `dist` should not be committed unless the repo policy changes again.

## Why This Exists

This note resolves a workflow conflict that caused confusion during a frontend fix: the build was mirrored to the shared/public deployment directory, but the latest generated build artifacts were not initially placed inside the git repository.

Future agents should treat this file as the current reconciliation note for older deployment reports. The canonical startup rule remains `PROJECT_CONTEXT.md`.

## Incident Summary

- A frontend bugfix was made in `wechat-mp-rpa-ui/src/components/ai/AiAssistantFloat.vue`.
- `npm run build` was first configured to output directly to `D:\www\wechat-mp-rpa\frontend\dist`.
- The shared/public directory was updated, but `wechat-mp-rpa-ui/dist` was not yet in the git working tree.
- The user clarified that the latest build must be in the git repository.
- The workflow was corrected so Vite outputs to `wechat-mp-rpa-ui/dist`, the repo ignore rules allow that directory, and the same repo build is mirrored to `\\192.168.0.26\www\wechat-mp-rpa\frontend\dist`.

## Root Cause

Several durable references contained different historical deployment models:

- Some docs said Cloudflare Pages should build from source and servers should not handle frontend `dist`.
- Some docs said not to touch or commit `dist`.
- User memory said to publish updated frontend builds to the shared/public directory.
- Current user expectation adds another requirement: the latest production build artifacts must also be generated inside the git repository.

The missing step was treating shared/public sync as equivalent to git delivery. It is not equivalent.

## Current Rule

For frontend changes, use this order:

1. Edit source under `<repo>\wechat-mp-rpa-ui`.
2. Run `npm run build` from `<repo>\wechat-mp-rpa-ui`.
3. Confirm the build output is `<repo>\wechat-mp-rpa-ui\dist`.
4. Confirm `git status --short -- wechat-mp-rpa-ui/dist` shows the generated build artifacts when the latest build should be committed.
5. Mirror `<repo>\wechat-mp-rpa-ui\dist` to `\\192.168.0.26\www\wechat-mp-rpa\frontend\dist` when shared/public deployment should stay current.
6. Commit source changes and generated `wechat-mp-rpa-ui/dist` together unless the user explicitly requests source-only work.

## Guardrails

- Do not hand-edit `dist`; regenerate it from source.
- Do not use shared/public `dist` as the source of truth.
- Do not trust old hard-coded paths. Start with `git rev-parse --show-toplevel`.
- Do not let old Cloudflare-only reports override `PROJECT_CONTEXT.md`.
- Do not include `node_modules`.
- Do not overwrite unrelated local edits in `backend/server.mjs`, `DashboardView.vue`, or other dirty files.

## Verification Checklist

```powershell
git rev-parse --show-toplevel
git status -sb
cd <repo>\wechat-mp-rpa-ui
npm run build
git -C <repo> status --short -- wechat-mp-rpa-ui/dist
```

If mirroring shared/public deployment:

```powershell
robocopy <repo>\wechat-mp-rpa-ui\dist \\192.168.0.26\www\wechat-mp-rpa\frontend\dist /MIR
```

Treat robocopy exit codes `0` through `7` as non-fatal.
