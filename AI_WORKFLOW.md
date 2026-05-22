# AI Workflow

Read this file only as a lightweight pointer. The canonical short startup context is:

- `PROJECT_CONTEXT.md`

Do not load long historical reports or full conversation summaries at task start. Read `PROJECT_CONTEXT.md`, then open only the current phase plan section, relevant source files, and at most 1 to 3 relevant skills.

For frontend build/deploy confusion, read `task-reports/frontend-build-git-first-retrospective-20260521.md`; it supersedes older Cloudflare-only or source-only historical reports.

## Standard Flow

1. Read `PROJECT_CONTEXT.md`.
2. Check `git rev-parse --show-toplevel` and `git status -sb`; use the actual repo root, not stale paths in old reports.
3. For phase work, read the matching section in `docs/plans/2026-05-09-operation-management-requirements.md`.
4. Implement small, reversible changes.
5. For frontend changes, build inside the repo and keep the generated build visible to git:

```powershell
cd <repo>\wechat-mp-rpa-ui
npm run build
git -C <repo> status --short -- wechat-mp-rpa-ui/dist
```

6. For backend changes, verify syntax:

```powershell
cd <repo>
node --check backend\server.mjs
```

7. If shared/public deployment should stay current, mirror `<repo>\wechat-mp-rpa-ui\dist` to `\\192.168.0.26\www\wechat-mp-rpa\frontend\dist`.
8. Commit source changes and generated `wechat-mp-rpa-ui/dist` to `master` when code changes are complete.
9. If the work created reusable knowledge, update a project skill or memory entry. Do not create vague one-off skills.

## Source Directories

- Repo root: use `git rev-parse --show-toplevel` each session.
- Frontend: `<repo>\wechat-mp-rpa-ui`
- Backend: `<repo>\backend`
- Active plan: `<repo>\docs\plans\2026-05-09-operation-management-requirements.md`

## Do Not Hand-Edit

- `wechat-mp-rpa-ui\dist\` generated assets; generate with `npm run build` and commit when frontend delivery requires latest build artifacts in git.
- `node_modules/`
- `commit-msg.txt`
- `git-err.txt`
- `git-out.txt`
- `cloudflare/neirong-yunying-dist.zip`
