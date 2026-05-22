---
name: xy-pr-ui-ops
description: Use when designing, reviewing, or implementing XY Workspace public-relations and public-opinion operation UI. Applies to CrisisRadar, SopEngine, PrManagementWorkbench, PR assistant, files, SOP, crisis radar, and scene-specific dashboard changes.
---

# XY PR Operations UI Skill

Use this skill only for the `舆情/公关运营` scene. Keep other scenes, backend logic, and deployment scripts out of scope unless the task explicitly asks for them.

## Source Context

This skill is a project-local synthesis inspired by the `awesome-design-skills` dashboard, enterprise, clean, and spacious design-system patterns, plus the current XY Workspace component structure.

Before implementing, inspect the current source files instead of editing built assets:

- `wechat-mp-rpa-ui/src/components/scene-operation/CrisisRadar.vue`
- `wechat-mp-rpa-ui/src/components/scene-operation/SopEngine.vue`
- `wechat-mp-rpa-ui/src/components/scene-operation/PrManagementWorkbench.vue`
- `wechat-mp-rpa-ui/src/components/ai/AiAssistantFloat.vue`
- `wechat-mp-rpa-ui/src/components/FilesView.vue`

Read `references/DESIGN.md` before making visual changes.

## Design Intent

The PR scene should feel like a calm command center for crisis response: information-rich, fast to scan, restrained, and operational. It should not feel like a landing page, poster, or decorative demo.

## Workflow

1. Confirm the requested change is limited to PR/public-opinion operations.
2. Identify the active component and its source file. Never hand-patch `dist/` unless the user explicitly asks for an emergency hotfix; after source changes, regenerate repository `wechat-mp-rpa-ui/dist` with the build command.
3. Reduce visual clutter before adding new UI. Prefer grouping, progressive disclosure, tabbing, sticky inspectors, and row-based lists.
4. Preserve existing data flow and API contracts. UI refactors must not change backend payloads unless requested.
5. Check responsive behavior at desktop, tablet, and mobile widths.
6. Run at least `npm run build` from `wechat-mp-rpa-ui` after code changes when dependencies are available.
7. Confirm regenerated `wechat-mp-rpa-ui/dist` is visible to git and include it with source changes when delivering a frontend build.

## Layout Rules

- Use a two-zone operational layout: primary work area plus contextual side panel.
- Keep top hero sections compact. Use them for status and actions, not marketing copy.
- Prefer tables, rows, and compact cards for SOP/files/crisis items.
- Use one active panel per workflow step. Hide or collapse secondary modules until needed.
- Keep the AI assistant available as a drawer/floating tool, not as a large page-blocking card.

## Visual Rules

- Use neutral surfaces as the base. Use green, amber, red, and blue only as semantic signal colors.
- Avoid stacking multiple glass cards inside other glass cards.
- Avoid large decorative gradients when the screen is already data-heavy.
- Keep headings restrained: page title 22-28px, section title 16-20px, card title 13-16px.
- Keep metrics readable but not dominant: dashboard numerals usually 22-28px.
- Use 8px spacing rhythm. Common gaps should be 8, 12, 16, 20, or 24px.

## Interaction Rules

- Every interactive row must have hover, active, focus-visible, disabled, loading, and empty states where applicable.
- Destructive actions must be visually quieter until hover or explicit selection.
- File and SOP actions should stay near the row they affect.
- Long names must truncate gracefully with title text or a detail panel.
- Motion should clarify state changes only. Avoid continuous decorative animation in dense PR views.

## Acceptance Checklist

- The PR scene fits above-the-fold better than before without hiding primary actions.
- Crisis status, SOP generation, files, and AI assistant entry points are visually distinct.
- There is no nested-card pileup that makes boundaries unclear.
- Section labels are readable without oversized hero typography.
- Empty/loading/error states are still visible and understandable.
- Build passes, regenerated `dist` is git-visible when required, and no unrelated files are changed.
