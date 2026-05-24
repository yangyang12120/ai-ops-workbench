# xiaoyingying Project Context

This is the stable startup context for AI agents working on this project. Read this file first, then open only the specific plan, file, or skill needed for the current task. Do not use the full chat history as the project database.

Last updated: 2026-05-24

## Why This File Exists

The project has a long history and repeated context compression lowers cache hit rate. The fix is to keep durable context in small files:

- `PROJECT_CONTEXT.md`: always-read project entry point.
- `docs/plans/*.md`: phase plans and detailed implementation specs.
- `~/memory/projects/wechat-mp-rpa.md`: local durable project memory.
- `~/.codex/skills/*`: reusable workflows and traps.

For a new task, load this file plus at most 1 to 3 directly relevant files. Avoid rereading old reports unless the task specifically asks for them.

Current deployment-flow reconciliation note:

- `task-reports/frontend-build-git-first-retrospective-20260521.md`

## Source Of Truth

- Current git repo is the directory returned by `git rev-parse --show-toplevel`; in this workspace it is `E:\npm-global\neirong-yunying`.
- Remote: `git@github.com:yangyang12120/neirong-yunying.git`
- Branch: `master`
- Frontend source: `<repo>\wechat-mp-rpa-ui`
- Backend source mirror: `<repo>\backend`
- Frontend build artifact source of truth: generate `<repo>\wechat-mp-rpa-ui\dist` with `npm run build` and keep it visible to git.
- Shared/public frontend deployment mirror: `\\192.168.0.26\www\wechat-mp-rpa\frontend\dist`.
- Current local server frontend runtime mirror on this machine: `D:\www\wechat-mp-rpa\frontend\dist`.
- Active long-term frontend deployment may be Cloudflare Pages from GitHub `master`, root directory `wechat-mp-rpa-ui`, but current local delivery still keeps the built `dist` in git and mirrors that same build to the shared/public directory.
- Backend runtime is server-side and must be synced/restarted separately when backend code changes.
- AI calls must stay backend-only: configure `OPENAI_BASE_URL`, `OPENAI_API_KEY`, and model values in the server runtime `.env`; do not commit keys or let frontend request bodies override AI endpoint/key settings.
- New server quick start: `task-reports/new-server-quick-start-20260514.md`.
- Backend dependency manifest: `backend\package.json`. Server runtime root should install these dependencies before starting `backend\server.mjs`.
- Cloudflare Worker API proxy source: `cloudflare\api-proxy-worker.js` and `cloudflare\wrangler.toml`.
- Worker official origin is `BACKEND_ORIGIN=https://api.xiaoyingying.top`. Do not permanently point Worker to `http://YOUR_SERVER_IP:3088`; Cloudflare Worker direct IP fetch can trigger `error code: 1003`.
- If `http://YOUR_SERVER_IP:3088/api/state` returns JSON but `https://api.xiaoyingying.top/api/state` fails, fix server-side HTTPS/reverse proxy/domain blocking first. This is not a frontend bug.

Generated output policy:

- Do not hand-edit `dist/`.
- Do generate `wechat-mp-rpa-ui\dist` from source with `npm run build` after frontend changes.
- Do include the generated `wechat-mp-rpa-ui\dist` in git status/commit when delivering frontend changes, unless the user explicitly asks for source-only work.
- Do not commit `node_modules/`.
- Do not commit historical noise files: `commit-msg.txt`, `git-err.txt`, `git-out.txt`, `cloudflare/neirong-yunying-dist.zip`.

## Current Product Shape

The site has two separated workspaces selected from login:

- `investment`: new media operations workspace.
- `operation`: operations / PR management workspace.

Operation workspace page keys and current visible meaning:

- `kanban`: task board.
- `products`: product management.
- `customers`: customer management.
- `monitoring`: monitoring management.
- `operations`: operations work / staff management.
- `doc-editor`: personal document library.
- `sop-engine`: AI workflow engine.
- `training-vault`: archive library.

Keep old page keys stable even if visible labels change.

AI assistant strategy presets:

- Frontend source: `wechat-mp-rpa-ui\src\services\aiStrategies.js`.
- The floating AI assistant filters presets by `activeScene` and `activePage`, then sends the selected strategy context to the backend.
- Backend source: `backend\server.mjs`, `buildAiSystemPrompt()` includes page label, strategy preset, output bias, and selected file names in the system prompt.
- Keep strategy presets page-aware. Do not hard-code broad operation-only prompts back into `AiAssistantFloat.vue`.

## Completed Recent Phases

Use the commit IDs as anchors instead of reloading full chat history:

- `6b9a649`: Phase 0, renamed operation workspace visible modules while preserving route/page keys.
- `77ee14a`: Phase 1, extended backend data models for products, customers, staff, schedules, and archive index APIs.
- `ddd6734`: Phase 2, added product/customer management fields and product-customer matrix.
- `83b6906`: Phase 3, added weekly drag schedule board, Feishu copy, and CSV export.

Active plan:

- `docs/plans/2026-05-09-operation-management-requirements.md`

When continuing phases, read the active plan section for the requested phase only.

## Standard Verification

Frontend changes:

```powershell
cd <repo>\wechat-mp-rpa-ui
npm run build
```

Backend changes:

```powershell
cd <repo>
node --check backend\server.mjs
```

Before reporting done:

```powershell
git rev-parse --show-toplevel
git status -sb
git rev-parse --short HEAD
git rev-parse --short origin/master
```

For frontend bundle marker checks in PowerShell, prefer `Select-String` or Node scripts. Raw Chinese `rg` checks can be misleading because of console encoding.

## Deployment Rule

Current frontend delivery rule:

- Build from `<repo>\wechat-mp-rpa-ui`.
- Ensure `<repo>\wechat-mp-rpa-ui\dist` is not ignored and is visible in `git status`.
- Mirror that exact repository `dist` to `\\192.168.0.26\www\wechat-mp-rpa\frontend\dist` when shared/public deployment should stay current.
- When mirroring to a live `dist`, clear the target `assets` directory after verifying the resolved absolute path, then copy the new build. Vite hashed JS files are immutable-looking; leaving old hashes in the live directory can keep stale browser sessions loading fixed-but-obsolete chunks.
- Commit source changes and generated `wechat-mp-rpa-ui\dist` together when the user expects the latest build in the git repository.
- Do not hand-edit or manually patch deployed JS/CSS in shared/public `dist`.

Long-term Cloudflare Pages notes in `task-reports/` are historical background unless they match the current repo-first build rule above.

Backend deployment still needs server sync/restart according to `backend\README.md` and `task-reports/new-server-quick-start-20260514.md`.

## Skills Policy

At task start:

- Use `task-skill-reuse-loop`.
- Choose only 1 to 3 relevant skills.
- Prefer project-specific skills such as `ops-dashboard-ui`, `scene-login-ui`, `new-media-ops-ui`, `operation-light-3d-ui`.
- For login loops or Cloudflare Worker API proxy failures, use `xiaoyingying-cloudflare-api-proxy`.

At task end:

- Update an existing skill only if the work fixes a recurring trap or creates a reusable pattern.
- Do not create vague one-off skills.

## Context Compression Rule

Do not paste or depend on long conversation summaries. If important project knowledge appears in chat, move it into one of these durable places:

- Broad current-state rule: update this file.
- Detailed implementation plan: update `docs/plans/`.
- Reusable workflow/trap: update a skill.
- Durable local memory: update `~/memory/projects/wechat-mp-rpa.md`.

This keeps future tasks short, cacheable, and less dependent on automatic context compression.
