---
name: ops-dashboard-ui
description: Redesign operations, PR, content, CRM, or management dashboards with functional preservation, light 3D atmosphere, widget-first data clarity, and production-safe Vue/CSS implementation. Use when asked to improve UI aesthetics, refactor dashboard layout, add charts/animations, apply a design brief, or coordinate frontend visual direction for business operations websites.
---

# Ops Dashboard UI

Use this skill to redesign business operations dashboards without breaking existing workflows.

## Workflow

1. Preserve behavior first.
   - Inventory current routes, store page keys, API calls, forms, tables, and upload flows before changing UI.
   - Reuse existing page keys and store actions. Do not create buttons that point to missing routes.
   - Keep dense editing, tables, and forms mostly 2D.

2. Classify each surface.
   - Heavy atmosphere: dashboard, monitoring, crisis/risk overview.
   - Hybrid: task kanban, customer overview, command centers.
   - Pure 2D: product forms, document editor, SOP editor, upload forms, data tables.

3. Build visual hierarchy.
   - Start with one memorable hero or command surface.
   - Add 3 to 6 action cards mapped to real workflows.
   - Add widgets that answer "what needs attention now": status, trend, risk split, activity feed, next actions.

4. For P1 polish passes, tighten instead of expanding.
   - Localize English kicker labels when the product scene is primarily Chinese.
   - Keep visible UI weights mostly to 400, 500, and 700; avoid 800/900/950 unless a brand display title explicitly needs it.
   - Scope typography cleanup to the active dashboard/page first. Do not sweep editors, import flows, backup files, or high-risk forms just because a search result matches.
   - If an action grid is already balanced and mapped to real workflows, do not change its count only because an older report said it was uneven.

5. For P2 empty-state polish, make blank screens actionable.
   - Replace plain "暂无数据" text with a compact reusable empty-state component when one exists.
   - Give users the next concrete action, such as "去生成选题" or "去上传素材", only if that route/action already exists.
   - Keep this as guidance copy and lightweight CTAs; do not invent new workflows during a polish pass.

6. For high-density dashboard passes, compress without hiding work.
   - Move heavy 3D or atmospheric visuals below the first task viewport unless they directly drive the next action.
   - Replace decorative hero stats with real synced snapshot data when available; use safe fallback values only when storage/server data is empty.
   - Apply no-hero rules to secondary management pages too, not only the main dashboard. Single-tab pages such as customer, product, monitoring, and staff management should use compact work summaries with chart bars, funnels, or actionable distributions instead of full-width hero banners.
   - Keep primary filters and view toggles visible near the top. For task boards, preserve the drag kanban view and add calendar/table views as alternate projections of the same cards, not new data models.
   - Make sticky filter bars lightweight and scoped to the work page so editors and file import flows are not affected.

7. For schedule boards and export workflows, keep the data path boring.
   - Prefer one reusable board component with `modelValue` / `update:modelValue` over embedding drag logic in a large workbench file.
   - Preserve legacy payload fields while introducing new structure. For weekly schedules, save both `days` and legacy `shifts` until all consumers migrate.
   - Use native drag/drop plus manual select/input fallback, so the workflow works on devices where dragging is awkward.
   - Export from persisted server data, not unsaved UI draft state. If the draft is not saved, show a clear "save before export" message.
   - For Feishu spreadsheet paste, generate tab-separated text on the client; for Excel-compatible files, return CSV with UTF-8 BOM from the server.
   - Put scheduling rule checks in a pure utility function so the board, workbench, and future tests use the same logic.
   - Rule warnings should update immediately after drag/select/manual input and be saved with the schedule payload.
   - Smart scheduling warnings should enter the task board as recommendations first. Do not auto-create persistent kanban cards unless the user clicks an explicit "sync/add to task board" action.
   - Holiday or special-date rotation should be advisory first: read historical duty/rest frequency, rank candidates, and show reasons. Do not auto-fill or overwrite the current schedule unless the user explicitly applies a recommendation.
   - When a weekly schedule has many days and shifts, prefer a table-first view over stacked day cards. Keep days as columns, shifts as rows, and make drag/drop/select/manual input editing affordances inside cells rather than the main information architecture.

8. For attendance and staff issue management, preserve human review.
   - Generate monthly attendance from persisted schedules and staff data, then store it as an editable report separate from the schedule source.
   - Keep generated fields and manual fields distinct. Scheduled days and shift count are read-only references; actual days, rest days, late count, absence count, leave days, and notes are editable.
   - Merge existing monthly report rows when regenerating, so manual corrections are not silently lost.
   - Staff issue records should capture date, type, description, impact, resolution, and performance-impact notes. Do not turn issue records into salary calculations unless the product explicitly asks.
   - Add staff profile fields near staff management, not the schedule board: strengths, focus areas, capable modules, growth direction, onboarding status, and proposed role.

9. Add depth safely.
   - Prefer CSS gradients, grid overlays, glow, perspective transforms, particle dots, and optional card tilt before adding WebGL.
   - Apply tilt only to selected cards via an explicit prop/class.
   - Respect `prefers-reduced-motion` and mobile breakpoints.
   - Avoid applying heavy effects globally to lists, editors, or forms.

10. For archive/document libraries, preserve the old list and add intelligence around it.
   - Keep upload, preview, delete, and existing file list behavior intact; add metadata, filters, and search as adjacent layers instead of replacing the list.
   - Store archive metadata in a lightweight sidecar when changing file layout would risk old links. Merge metadata into list results and index results server-side.
   - Upload metadata should be optional and backward compatible. Old callers should still be able to call `uploadFiles(files)` without a second argument.
   - Cross-document search should return file name, snippet, tags, module, and open/copy actions. If a file cannot be parsed, mark it as `unindexed` or `name-only` rather than failing the whole index rebuild.
   - Keep archive-specific filter chips scoped to the archive page so generic personal-file pages do not become noisy.
   - Single-document AI refinement should reuse the same server-side file resolver/parser as preview/search. Cache refined variants by user and file key so refreshes do not repeatedly call the model.
   - For AI document variants, return structured sections such as concise, execution, and report. Add local fallback output when the model is unavailable or returns non-JSON so the UI remains useful.

11. Keep brand intent explicit.
   - Use existing design tokens first.
   - For PR/operations surfaces, prefer white + light green `#0ECB81`, with blue/amber/rose only as secondary semantic colors.
   - For content creation surfaces, use brighter creative gradients, template cards, and fast-start search.

12. Verify.
   - Run the project build.
   - Check that every new CTA uses a real page key/API.
   - Confirm mobile degrades to one-column 2D.
   - For Chinese bundle marker checks in PowerShell, prefer Node scripts or Unicode escapes to avoid console encoding turning markers into `?`.
   - If the site deploys from GitHub/Cloudflare Pages, commit and push to trigger deployment.

## Implementation Patterns

- Create small reusable pieces: `ParticleField`, `useTiltEffect`, widget cards, section headers.
- Keep animation CSS local to the component unless it is a generic utility.
- Use existing widget components such as stat cards, mini bar charts, progress rings, and activity feeds before inventing new visualization primitives.
- If adding Three.js, lazy-load it and keep it out of dense work pages.

## Anti-Patterns

- Do not redesign everything at once.
- Do not replace working forms with decorative layouts.
- Do not add fake navigation labels.
- Do not force dark mode for work dashboards unless the product specifically asks for it.
- Do not introduce a large dependency for a visual effect that CSS can handle.
