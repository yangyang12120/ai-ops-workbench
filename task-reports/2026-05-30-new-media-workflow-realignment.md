# New Media Workflow Realignment

Date: 2026-05-30

## Why This Exists

The user pointed out recurring delivery drift:

- Completed work was not always pushed.
- Task startup did not consistently load the relevant project Markdown and skills.
- New lessons stayed in chat instead of being distilled into skills or durable reports.
- Some older Git/deployment Markdown conflicted with the current project scope rules.

This report records the corrected operating rule for future new-media work.

## Current Source Of Truth

Use these files before starting new-media work:

```text
PROJECT_CONTEXT.md
projects/README.md
projects/new-media/README.md
project-scopes.json
skills/xy-new-media-ops/SKILL.md
```

Use `AI_WORKFLOW.md` and `AI_COLLAB_PLAYBOOK.md` as supporting workflow docs after checking the files above.

## Current Delivery Rule

Frontend:

- Edit source under `wechat-mp-rpa-ui`.
- Run `npm run build` for verification.
- Do not commit `wechat-mp-rpa-ui/dist`; Cloudflare Pages builds from GitHub `master`.

Backend:

- Edit Git-tracked source under `backend`.
- Run `node --check backend/server.mjs` or `npm.cmd run check` from `backend`.
- Deploy/sync runtime only when backend runtime behavior changed.

Git:

- Pull with `git pull --ff-only origin master` before starting if the worktree is clean.
- Use `scripts/stage-project-scope.ps1` and `scripts/check-project-scope.ps1` before committing.
- Commit and push before reporting completion unless explicitly blocked.

## Skill Rule

At task start:

1. Use `task-skill-reuse-loop` when available.
2. Load only the 1-3 relevant skills.
3. For new-media work, include `xy-new-media-ops` unless the task is purely repository housekeeping.

At task end:

1. If the work fixed a recurring trap, update an existing skill.
2. If the work changed collaboration or deployment behavior, add or update a task report.
3. If the lesson is local to the agent's behavior, log it in self-improving memory.

## Guardrails

- Do not mix new-media and PR-ops implementation changes in one commit.
- Do not treat runtime folders or generated `dist` as source of truth.
- Do not leave "done" work unpushed.
- Do not create vague skills; update the nearest existing project skill when possible.
