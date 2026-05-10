# AI Workflow

Read this file only as a lightweight pointer. The canonical short startup context is:

- `PROJECT_CONTEXT.md`

Do not load long historical reports or full conversation summaries at task start. Read `PROJECT_CONTEXT.md`, then open only the current phase plan section, relevant source files, and at most 1 to 3 relevant skills.

## Standard Flow

1. Read `PROJECT_CONTEXT.md`.
2. Check `git status -sb`.
3. For phase work, read the matching section in `docs/plans/2026-05-09-operation-management-requirements.md`.
4. Implement small, reversible changes.
5. Verify:

```powershell
cd D:\git\neirong-yunying\wechat-mp-rpa-ui
npm run build
```

```powershell
cd D:\git\neirong-yunying
node --check backend\server.mjs
```

6. Commit and push to `master` when code changes are complete.
7. If the work created reusable knowledge, update a project skill or memory entry. Do not create vague one-off skills.

## Source Directories

- Frontend: `D:\git\neirong-yunying\wechat-mp-rpa-ui`
- Backend: `D:\git\neirong-yunying\backend`
- Active plan: `D:\git\neirong-yunying\docs\plans\2026-05-09-operation-management-requirements.md`

## Do Not Touch

- `dist/`
- `node_modules/`
- `commit-msg.txt`
- `git-err.txt`
- `git-out.txt`
- `cloudflare/neirong-yunying-dist.zip`
