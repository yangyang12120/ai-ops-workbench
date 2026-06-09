# Five-Lane Git Push Policy - 2026-06-09

This policy keeps the five active website development lanes from overwriting each other:

- New media
- PR / public opinion
- Content operations
- AI assistant
- Mobile adaptation

## Hard Rules

1. Never push directly to `master` from an active feature thread.
2. Every lane works on its own branch or worktree.
3. Stage only owned files. Do not use `git add .` from the repository root.
4. Before pushing, fetch and rebase onto `origin/master`.
5. Use `git push --force-with-lease` only on your own feature branch after a rebase. Never force-push `master`.
6. If a file is already modified by another lane, coordinate before editing it.
7. Generated files, logs, `dist/`, and `node_modules/` must not be committed.

## Branch Names

Use these branch prefixes:

| Lane | Branch Prefix | Example |
| --- | --- | --- |
| New media | `feature/new-media-*` | `feature/new-media-compose-readiness` |
| PR / public opinion | `feature/pr-ops-*` | `feature/pr-ops-crisis-radar` |
| Content operations | `feature/content-ops-*` | `feature/content-ops-dashboard` |
| AI assistant | `feature/ai-assistant-*` | `feature/ai-assistant-page-context` |
| Mobile adaptation | `feature/mobile-*` | `feature/mobile-navigation-polish` |
| Cross-lane integration | `integration/*` | `integration/five-lane-staging` |
| Hotfix | `hotfix/*` | `hotfix/api-state-cookie` |

## File Ownership

Prefer these ownership boundaries. If a change must cross lanes, note it in the commit message and final handoff.

| Lane | Primary Ownership | Shared Files Need Coordination |
| --- | --- | --- |
| New media | `wechat-mp-rpa-ui/src/components/PipelineView.vue`, `DashboardView.vue`, `WechatCaptureView.vue`, `WechatPublishView.vue`, `components/pipeline/*`, new-media backend routes | `stores/app.js`, `stores/workspace.js`, `main.js`, `style.css` |
| PR / public opinion | `wechat-mp-rpa-ui/src/components/scene-operation/*`, PR backend routes and fixtures | `workspaceRegistry.js`, `stores/workspace.js`, `style.css` |
| Content operations | dashboard shell, content review / distribution panels, content ops docs | `App.vue`, layout components, shared registry |
| AI assistant | `wechat-mp-rpa-ui/src/components/ai/*`, `src/services/ai*.js`, `src/services/copilot*.js`, AI backend endpoints | `stores/workspace.js`, `backend/server.mjs` |
| Mobile adaptation | `src/components/layout/*`, responsive CSS, mobile smoke scripts | `App.vue`, `style.css`, page components touched for overflow fixes |

## Safe Push Checklist

Run this before every feature-branch push:

```powershell
git fetch origin master
git status -sb
git diff --name-status origin/master...HEAD
git diff --check
cd wechat-mp-rpa-ui
npm.cmd run build
```

For backend changes also run:

```powershell
cd <repo>
node --check backend\server.mjs
```

Then push:

```powershell
git push -u origin <branch-name>
```

If you rebased your own branch:

```powershell
git push --force-with-lease origin <branch-name>
```

## Staging Rules

Use explicit staging:

```powershell
git add wechat-mp-rpa-ui\src\components\scene-operation\CrisisRadar.vue
git add wechat-mp-rpa-ui\src\workspaceRegistry.js
```

Allowed only after checking `git status -sb` carefully:

```powershell
git add -p <file>
```

Do not use these in active shared workspaces:

```powershell
git add .
git add -A
git commit -am "..."
```

## Integration Order

Use this order when merging multiple lanes into `master`:

1. Low-risk docs and plans.
2. Backend/API compatibility fixes.
3. Shared shell/navigation changes.
4. Lane-specific feature branches.
5. Mobile adaptation after feature layout is stable.
6. Final integration branch smoke test.

When two branches edit the same shared file, merge them into `integration/five-lane-staging` first, not directly into `master`.

## Required Handoff Message

Every lane should end with this short handoff:

```text
Branch:
Commit:
Owned files changed:
Shared files changed:
Verification run:
Known risks:
Needs integration with:
```

## Conflict Policy

- If conflict is in an owned file, the lane owner resolves it.
- If conflict is in a shared file, the team lead resolves it in an integration branch.
- Do not resolve a conflict by accepting all of one side unless the losing side is confirmed obsolete.
- After conflict resolution, rerun build and any lane-specific smoke tests.

## Current Recommended Flow

For the five active lanes, create or continue these remote branches:

```text
feature/new-media-current
feature/pr-ops-current
feature/content-ops-current
feature/ai-assistant-current
feature/mobile-current
```

Team lead then merges them through:

```text
integration/five-lane-staging
```

Only the integration branch should be fast-forwarded or PR-merged into `master` after full regression.
