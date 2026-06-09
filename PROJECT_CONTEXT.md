# xiaoyingying Project Context

This is the stable startup context for AI agents working on this project. Read this file first, then open only the specific plan, file, or skill needed for the current task. Do not use the full chat history as the project database.

Last updated: 2026-06-09

## Why This File Exists

The project has a long history and repeated context compression lowers cache hit rate. The fix is to keep durable context in small files:

- `PROJECT_CONTEXT.md`: always-read project entry point.
- `docs/plans/*.md`: phase plans and detailed implementation specs.
- `~/memory/projects/wechat-mp-rpa.md`: local durable project memory.
- `~/.codex/skills/*`: reusable workflows and traps.

For a new task, load this file plus at most 1 to 3 directly relevant files. Avoid rereading old reports unless the task specifically asks for them.

Current workflow reconciliation note:

- `task-reports/2026-05-30-new-media-workflow-realignment.md`

## Source Of Truth

- Current git repo is the directory returned by `git rev-parse --show-toplevel`; in this workspace it is `E:\npm-global\neirong-yunying`.
- Remote: `git@github.com:yangyang12120/neirong-yunying.git`
- Branch: `master`
- Frontend source: `<repo>\wechat-mp-rpa-ui`
- Backend source mirror: `<repo>\backend`
- Frontend source of truth: commit source under `<repo>\wechat-mp-rpa-ui`; `wechat-mp-rpa-ui\dist` is ignored and not committed.
- Frontend build verification: run `npm run build` from `<repo>\wechat-mp-rpa-ui`; treat the generated `dist` as disposable local output.
- Shared/public frontend deployment mirror, only when explicitly needed: `\\192.168.0.26\www\wechat-mp-rpa\frontend\dist`.
- Current local server frontend runtime mirror on this machine: `D:\www\wechat-mp-rpa\frontend\dist`.
- Production backend is not running on this workstation. As of 2026-06-02, direct `http://YOUR_SERVER_IP:3088/api/state` reports remote runtime paths under `C:\www\wechat-mp-rpa` such as `C:\www\wechat-mp-rpa\sessions\chrome-profile`. Do not treat this workstation's `D:\www\wechat-mp-rpa` directory as production.
- Active long-term frontend deployment is Cloudflare Pages from GitHub `master`, root directory `wechat-mp-rpa-ui`; do not commit generated frontend `dist`.
- Backend runtime is server-side and must be synced/restarted separately when backend code changes.
- For new-media backend changes, Codex owns the server-side deployment/restart because the new-media side cannot connect to the server directly. Do not stop after pushing code when backend runtime changes are needed.
- As of 2026-06-09, production backend runtime is Tencent Lighthouse `YOUR_SERVER_IP`, path `C:\www\wechat-mp-rpa\backend`, PM2 app `xiaoyingying-api`; shared repo mirror is `C:\www\shared`.
- On 2026-06-09, production backend deployment had to be synced through Tencent Cloud automation because the server could not reliably fetch from GitHub (`Recv failure: Connection was reset`). Check this before assuming `git pull` on the server worked.
- Public regression checklist for the latest site-connectivity pass: `docs/audits/2026-06-09-site-area-regression-checklist.md`.
- Current known degraded feature: `/api/codx/health` is wired and authenticated but returns 503 while the configured Codx upstream on the production host is unreachable. The frontend should show the health-gated unavailable state instead of pretending chat is usable.
- AI calls must stay backend-only: configure `OPENAI_BASE_URL`, `OPENAI_API_KEY`, and model values in the server runtime `.env`; do not commit keys or let frontend request bodies override AI endpoint/key settings.
- WeChat MP login state belongs to the backend RPA browser profile. Users must start login from the app's synchronized WeChat login card; logging in through a normal browser window does not update `sessions\chrome-profile`, so crawl/publish flows will still appear logged out.
- New server quick start: `task-reports/new-server-quick-start-20260514.md`.
- Backend dependency manifest: `backend\package.json`. Server runtime root should install these dependencies before starting `backend\server.mjs`.
- Cloudflare Worker API proxy source: `cloudflare\api-proxy-worker.js` and `cloudflare\wrangler.toml`.
- Worker official origin is `BACKEND_ORIGIN=https://api.xiaoyingying.top`. Do not permanently point Worker to `http://YOUR_SERVER_IP:3088`; Cloudflare Worker direct IP fetch can trigger `error code: 1003`.
- If `http://YOUR_SERVER_IP:3088/api/state` returns JSON but `https://api.xiaoyingying.top/api/state` fails, fix server-side HTTPS/reverse proxy/domain blocking first. This is not a frontend bug.

Generated output policy:

- Do not hand-edit `dist/`.
- Do generate `wechat-mp-rpa-ui\dist` from source with `npm run build` after frontend changes for verification.
- Do not include generated `wechat-mp-rpa-ui\dist` in git status/commit; it is ignored by `.gitignore` and Cloudflare builds from source.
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

- Build from `<repo>\wechat-mp-rpa-ui` for verification.
- Commit source/config/doc changes only; do not commit `wechat-mp-rpa-ui\dist`.
- Cloudflare Pages builds the frontend from GitHub `master`.
- Mirror `dist` to `\\192.168.0.26\www\wechat-mp-rpa\frontend\dist` only when the user explicitly asks for a local/shared runtime refresh.
- When mirroring to a live `dist`, clear the target `assets` directory after verifying the resolved absolute path, then copy the new build. Vite hashed JS files are immutable-looking; leaving old hashes in the live directory can keep stale browser sessions loading fixed-but-obsolete chunks.
- Do not hand-edit or manually patch deployed JS/CSS in shared/public `dist`.

Older `dist`-in-git notes in `task-reports/` are historical background. If they conflict with `project-scopes.json` or the board README files, follow the current scope config and README files.

Backend deployment still needs server sync/restart according to `backend\README.md` and `task-reports/new-server-quick-start-20260514.md`.

## Skills Policy

At task start:

- Use `task-skill-reuse-loop` for every substantive development, design, deployment, debugging, or planning task.
- Name the selected skill or skills in the first working update, with a short reason for each.
- Read `PROJECT_CONTEXT.md`, then the active board README such as `projects/new-media/README.md` or `projects/pr-ops/README.md`.
- Choose only 1 to 3 relevant skills.
- Prefer project-specific skills such as `ops-dashboard-ui`, `scene-login-ui`, `new-media-ops-ui`, `operation-light-3d-ui`.
- For login loops or Cloudflare Worker API proxy failures, use `xiaoyingying-cloudflare-api-proxy`.
- For Tencent Lighthouse backend sync/restart work, use `xiaoyingying-tencent-backend-deploy`, especially when server GitHub connectivity or TAT `PATH` is unreliable.

During task:

- Reuse the selected skill's workflow and guardrails instead of improvising a fresh process each time.
- If the codebase proves a skill stale or incomplete, adapt to the code first and record the reusable correction before final delivery.
- Keep skill usage scoped: do not load loosely related skills just to appear thorough.

At task end:

- Do a short skill loop closeout: skills used, pattern reused, whether a skill/project memory was updated, and one retrospective note.
- Update an existing skill only if the work fixes a recurring trap or creates a reusable pattern; otherwise explicitly note that no skill update was needed.
- Do not create vague one-off skills.
- Do not report completion until verification, scope check, commit, push, and reusable learning capture are complete, or clearly state which step is blocked.

## Context Compression Rule

Do not paste or depend on long conversation summaries. If important project knowledge appears in chat, move it into one of these durable places:

- Broad current-state rule: update this file.
- Detailed implementation plan: update `docs/plans/`.
- Reusable workflow/trap: update a skill.
- Durable local memory: update `~/memory/projects/wechat-mp-rpa.md`.

This keeps future tasks short, cacheable, and less dependent on automatic context compression.
