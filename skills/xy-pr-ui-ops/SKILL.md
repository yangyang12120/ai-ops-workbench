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
2. Identify the active component and its source file. Never patch `dist/` unless the user explicitly asks for an emergency hotfix.
3. Reduce visual clutter before adding new UI. Prefer grouping, progressive disclosure, tabbing, sticky inspectors, and row-based lists.
4. Preserve existing data flow and API contracts. UI refactors must not change backend payloads unless requested.
5. Check responsive behavior at desktop, tablet, and mobile widths.
6. Run at least `npm run build` from `wechat-mp-rpa-ui` after code changes when dependencies are available.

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
- Build passes and no unrelated files are changed.

## ScheduleBoard view-switch pattern (added 2026-05-21)

监测排班和运营排班共用一个 `ScheduleBoard.vue`，**不要 fork 成两个组件**。用 `view` prop 区分：

- `view="matrix"`（监测默认）：dense 7×N 表格，sticky 班次列 + sticky 日期表头，适合班次类型固定、需要横向对比成员负载的场景。
- `view="calendar"`（运营默认）：7 列 day-column 卡片布局，每列一个班次卡片堆 + 当天交接 textarea，自带 `+ 添加班次` 入口，适合班次数量灵活、关注当天工作量分布的场景。

两套视图共享同一个 `modelValue`（`days[].shifts[]`）、同一个 staff 池、同一套 drag/drop 处理函数和 warnings 渲染。新增 emit：`add-shift`（无参，父组件自己决定加在哪一行）、`remove-shift`（参数 = shiftIndex，父组件遍历 7 天 splice）。

班次增减必须**跨整周一起做**，否则 `shiftRows = computed(() => modelValue[0]?.shifts)` 会让矩阵第一行 vs 其他天行数错位、列对不上。父组件套路：

```js
function addShiftAcrossWeek(kind) {
  const days = drafts[draftKey].days
  const nextIndex = days[0]?.shifts?.length || 0
  days.forEach((day) => day.shifts.push(createEmptyShift(nextIndex)))
  drafts[draftKey].warnings = validateSchedule(days, store.staff)
}
```

日期单源：`weekStart` 是唯一真源，`weekEnd` 改动通过 `syncScheduleWeek(kind, 'end')` 反推回 weekStart 再走主流程。**不要在每天表头放独立的 date input**，会破坏单源契约（用户实测会 confused 为什么"上面设了一次还要再改下面"）。

预警面板务必包 `<details>`：>5 条默认折叠、≤5 条默认展开、内部 `max-height: 240px; overflow-y: auto`，否则 15 条预警直接把整页撑爆。无预警时给绿色空状态 `当前周排班无规则冲突。`，用户主观上需要"看到"清除信号。
