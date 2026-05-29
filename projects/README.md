# Project Boundaries

This repository still builds one website. The login page keeps the scene selection so users can enter New Media Operations or PR Operations from the same domain.

The separation here is a development and push boundary:

- `projects/new-media` owns the content, WeChat publishing, topic generation, transcription, SEO, hot-project, and market-research workflows.
- `projects/pr-ops` owns the PR operations workspace: tasks, products, customers, monitoring schedules, staff, SOP, and archive workflows.
- Shared runtime files stay in the root app, backend, auth, layout, AI assistant, Cloudflare, and common services.

Use the scope checker before committing or pushing:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/check-project-scope.ps1 -Scope new-media
powershell -ExecutionPolicy Bypass -File scripts/check-project-scope.ps1 -Scope pr-ops
```

Use `-Scope all` only for deliberate cross-project infrastructure changes.

To stage only one project plus shared runtime files:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/stage-project-scope.ps1 -Scope new-media
powershell -ExecutionPolicy Bypass -File scripts/stage-project-scope.ps1 -Scope pr-ops
```

Path ownership is defined in `project-scopes.json`.

## Optional Local Pre-Push Guard

Install a local pre-push hook if you want Git to run the scope check automatically:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/install-project-scope-hooks.ps1 -DefaultScope all
```

Use `-DefaultScope new-media` in a new-media-only working copy and `-DefaultScope pr-ops` in a PR-ops-only working copy.
