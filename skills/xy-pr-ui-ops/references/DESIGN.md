# XY PR Operations UI Design

## Purpose

This design reference standardizes the `舆情/公关运营` section of XY Workspace. It is built for crisis monitoring, SOP generation, document-backed AI assistance, and task handoff.

The target feeling is: calm, precise, operational, and readable under pressure.

## Open-Source Inputs

Curated from the local clone of `bergside/awesome-design-skills`, especially these patterns:

- `dashboard`: modular grids, strong data hierarchy, explicit states.
- `enterprise`: structured workflows, professional tone, practical component rules.
- `clean`: limited palette and reduced visual clutter.
- `spacious`: consistent spacing and readable grouping.

Do not copy the upstream styles verbatim. Adapt the system to XY Workspace's PR scene and existing Vue components.

## Current UI Problems

- Hero blocks and metric numerals compete with actual work areas.
- Card radii, shadows, gradients, and glass effects are repeated too often.
- SOP generation, file selection, and detail preview all appear with similar visual weight.
- Crisis radar uses many small cards, badges, and animations, which can make high-risk items less obvious.
- PR management forms have too many nested card surfaces.

## Information Architecture

Recommended PR scene structure:

1. Status strip: active alerts, selected scene, last sync, quick refresh.
2. Primary work area: crisis list, SOP generator, or management form depending on current tab.
3. Context panel: selected crisis details, selected files, selected SOP, or AI assistant.
4. Secondary utilities: templates, history, imports, downloads, shown as tabs or drawers.

## Layout Tokens

- Page gap: `14px` to `18px`.
- Primary grid gap: `14px` to `18px`.
- Card padding: `14px` to `20px`.
- Dense row padding: `10px` to `14px`.
- Section radius: `16px` to `20px`.
- Utility row radius: `10px` to `14px`.
- Avoid radii above `24px` in dense PR screens.

## Typography Tokens

- Page title: `24px` to `28px`, weight `700`, line-height `1.15`.
- Section title: `16px` to `20px`, weight `700`, line-height `1.25`.
- Card title: `13px` to `16px`, weight `600` or `700`.
- Body text: `13px` to `14px`, line-height `1.55` to `1.7`.
- Label text: `11px` to `12px`, uppercase only for short English labels.
- Metrics: `22px` to `28px`, weight `700` or `800`.

## Color Tokens

- Base surface: white or near-white.
- Text primary: deep charcoal, not pure black.
- Text secondary: cool gray.
- PR brand accent: green/mint for normal operational success.
- Crisis red: only for high-risk status, destructive states, or urgent alerts.
- Amber: warning or pending decision.
- Blue: informational source, sync, or neutral intelligence.

## Component Guidance

### Crisis Radar

- Keep the top summary to 3 or 4 compact stat cards.
- Make red/orange alert rows more prominent than decorative cards.
- Keep the live alert feed secondary unless it contains critical alerts.
- Move detailed timeline into a selected detail panel or collapsible area.
- Avoid continuous auto-scrolling unless the user can pause it.

### SOP Engine

- Treat upload, file selection, and generation as one linear flow.
- Keep upload and selected files close together.
- Use compact source rows with file name, type, size, and action.
- Generate output only when the user clicks a generation action.
- Generated Excel/SOP downloads must appear as an explicit result block.

### PR Management Workbench

- Keep the hero compact and use it mainly for scene context.
- Reduce form nesting. Use section dividers and grouped fields instead of nested glass cards.
- Keep list/detail layout stable: left list, right detail.
- In long forms, surface save/delete actions in a sticky header or top action row.

### AI Assistant

- For PR mode, the assistant should use crisis-public-relations language and show source-file context.
- The assistant entry should stay visible but should not occupy primary page space by default.
- Stream output should be readable in paragraph blocks, not tiny chat bubbles only.

## Anti-Patterns

- Do not create a giant marketing hero above operational controls.
- Do not use multiple competing accent colors in one card.
- Do not make every card hover-lift; reserve lift for clickable items.
- Do not use icon-only destructive actions without label, tooltip, or confirmation.
- Do not hide critical alert status behind neutral gray badges.
- Do not patch `frontend/dist/assets` as the source of truth.

## QA Checklist

- Desktop: primary PR workflows fit in one scan without excessive vertical scrolling.
- Tablet: major grids collapse to one column without losing actions.
- Mobile: tabs become stacked or sticky, detail panels become drawers or below-content sections.
- Keyboard: all buttons, rows, file checkboxes, and tabs are reachable with visible focus.
- Contrast: labels and placeholders are readable on glass/gradient surfaces.
- Build: `npm run build` passes from `wechat-mp-rpa-ui`.
