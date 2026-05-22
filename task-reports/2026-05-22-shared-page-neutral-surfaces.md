# Shared Page Neutral Surfaces Report

Date: 2026-05-22

## Scope

Completed the P1-1 shared-page neutralization pass against the current registry reality.

The plan listed FilesView, KanbanView, DocEditor, SopEngine, and TrainingVault as shared pages. Current `workspaceRegistry.js` only mounts `FilesView` across both scenes; `training-vault` also uses `FilesView`, while `SopKanban`, `DocEditor`, and `SopEngine` are operation-only in the current app.

## Changes

- Added `--surface-1` to both scene token blocks in `style.css`.
- Changed `FilesView` document refine result cards from emerald-tinted backgrounds to neutral `--surface-1`.
- Changed `FileListPanel` empty-state message from brand glow to neutral surface styling.
- Kept brand color for true actions and states: upload/search buttons, selected rows, selected badges, file tags, and target indicators.

## Verification

```powershell
cd E:\npm-global\neirong-yunying\wechat-mp-rpa-ui
npm run build
```

Result: passed. Vite built 244 modules successfully. Existing large chunk warning remains non-blocking.

Browser smoke:

- `http://127.0.0.1:4173/login.html` loaded.
- Login form and operation tab were present.
- Console error count was `0`.

## Notes

This intentionally avoids broad visual churn in operation-only pages. If those pages later become cross-scene shared, repeat the same rule: neutral surfaces for content, brand only for actions and selected states.
