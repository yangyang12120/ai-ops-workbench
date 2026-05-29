---
name: new-media-ops-ui
description: Enhance new media operations dashboards with practical creator tools, visible content planning widgets, material statistics, AI-readiness checks, and publishing schedules while preserving existing routes and backend APIs.
---

# New Media Ops UI

Use this skill when improving the new media/content operations section of the site.

## Workflow

1. Preserve the existing navigation contract.
   - Use real page keys such as `dashboard`, `pipeline`, `files`, and `media-transcribe`.
   - Do not add sidebar entries unless the route/component is already wired in `App.vue` and `workspace.js`.
   - Prefer enhancing `DashboardView.vue`, `PipelineView.vue`, `FilesView.vue`, or `MediaTranscriber.vue` before creating new pages.

2. Make the homepage immediately useful.
   - Add widgets that answer: what can be published, what needs work, what assets exist, and what should happen next.
   - Good modules: AI detection/readiness estimate, title template library, material type statistics, publishing calendar, subtitle task status, content pillar progress.
   - Use existing store data first: `store.composeForm`, `store.publishForm`, `store.packageResult`, `store.batchQueue`, `store.history`, `ws.files`.

3. Keep the visual language consistent with the new media scene.
   - Prefer bright creative gradients, warm yellow/gold accents, cyan/teal support colors, rounded cards, and clear white surfaces.
   - Avoid returning to dark-only dashboards for new media work; it should feel like a focused creative studio.
   - Keep forms dense and readable; do not over-decorate editing surfaces.

4. Avoid fake AI promises.
   - If no backend API exists, label heuristic widgets clearly as estimates or readiness checks.
   - Do not claim real AI detection unless a real API endpoint is wired.
   - For actions, either set existing forms and navigate to a real page, or keep them purely informational.

5. Verify and deploy.
   - Run `npm run build -- --outDir dist --emptyOutDir` from `wechat-mp-rpa-ui`.
   - Commit and push `master` so Cloudflare Pages builds automatically.
   - Check `https://www.xiaoyingying.top/` after deployment; the bare domain may not resolve.

## Reusable Patterns

- Title templates: replace `{topic}` with `store.composeForm.theme || store.packageResult.theme || store.publishForm.title`.
- Material stats: classify by file extension plus `file.type`, then render progress rows.
- Publishing calendar: derive a small schedule from current title/theme, subtitle queue, and material availability.
- AI-readiness estimate: use text length, formulaic words, keyword count, and clear copy that explains it is a pre-publish estimate.

## Anti-Patterns

- Do not add new backend requirements for a dashboard polish pass.
- Do not create a side navigation item just to show a mock module.
- Do not mix PR/舆情 green 3D command-center styling into the new media creator workspace.
- Do not hide useful content behind too many decorative cards.
