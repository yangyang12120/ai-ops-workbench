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
7. Before delivery, run `scripts/check-project-scope.ps1 -Scope pr-ops`, commit with a `pr-ops:` message, and push to `origin master` unless the user explicitly asks for local-only work.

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

## Dashboard Concision Pattern

When polishing the PR operations home/dashboard, optimize for a calm working surface instead of a descriptive landing page:

- Keep the hero title stable and short, such as `公关运营工作台`; move greeting or freshness cues into small supporting text.
- Keep hero support copy to one sentence under 24 Chinese characters when possible.
- Use one primary CTA in the hero. Secondary CTAs should be visually lighter and limited to two.
- Avoid route-list labels such as `任务 / 客户 / 排班 / SOP` when nearby buttons or cards already provide the same navigation.
- Keep visible weights mostly 400/500/700; avoid oversized bold Chinese text inside compact panels.
- Reduce green glow, border strength, and decorative 3D scale before adding new content. Atmosphere should support the task, not explain the product.
- For metric and command cards, prefer smaller icons, 10-14px gaps, 10-14px radii, and one-line descriptions with truncation.

## Crisis Radar Data Source Pattern

When replacing demo crisis data with production-ready PR data, keep the frontend contract stable and move data derivation behind a backend snapshot endpoint:

- `CrisisRadar.vue` should call `/api/pr/crisis-radar` and keep local mock data only as an offline fallback.
- The backend snapshot should derive first from existing system data: customers, products, staff, schedules, schedule warnings, and archive index. Do not require a third-party sentiment platform before the internal loop is useful.
- `SopKanban.vue` should reuse the same snapshot endpoint for crisis task cards. Do not import `chameleon-pr-mock-data.json` into the board path.
- If `CrisisRadar.vue` is meant to be a first-class page, register it in `App.vue`'s page registry and add a `workspaceRegistry.js` operation nav item. Otherwise the endpoint may be real but reachable only indirectly from the kanban sync path.
- Keep the snapshot schema compatible with the old Chameleon fields: `crisisRadar.items`, `sentimentPulse`, `mediaWatch.sources`, `alertStream.items`, `crisisTimeline`, and `enums`.
- Smoke test the endpoint with a logged-in session and a local `PR_MANAGEMENT_DIR` if the shared network directory is slow or unavailable.

## Acceptance Checklist

- The PR scene fits above-the-fold better than before without hiding primary actions.
- Crisis status, SOP generation, files, and AI assistant entry points are visually distinct.
- There is no nested-card pileup that makes boundaries unclear.
- Section labels are readable without oversized hero typography.
- Empty/loading/error states are still visible and understandable.
- Build passes, `pr-ops` scope check passes, no unrelated files are changed, and the commit has been pushed or the user has been told exactly why it was not pushed.

## Delivery Closure Rule

For PR/public-opinion operations work, "done" means the loop is closed, not only that code was edited:

1. Re-read `projects/pr-ops/README.md` when the task touches PR scope or when project ownership is unclear.
2. Verify with `npm run build` for frontend changes and `git diff --check`.
3. Run `powershell -ExecutionPolicy Bypass -File scripts/check-project-scope.ps1 -Scope pr-ops`.
4. Stage only PR/shared files with `scripts/stage-project-scope.ps1 -Scope pr-ops` or explicit file paths.
5. Commit and push to `origin master` if the user expects deployment.
6. If the task exposed a repeatable mistake or workflow gap, update this skill or a project memory before the final response.

## Shared Login Scene Switcher Pattern

When the shared login page is optimized for the PR/public-opinion entry, keep PR as the calm default and demote cross-scene switching:

- Do not place a large scene segmented control at the top of the login card when the user asked for a quieter switcher.
- Prefer a low-emphasis corner control in the left brand area: current workspace label, small "switch" action, and a compact two-option menu.
- Preserve existing auth behavior: `selectedScene`, local scene persistence, remember-me storage, login payload `sceneId`, redirects, and UI preference sync.
- Keep the switch visible enough to recover from the wrong scene, but visually below the username/password form and primary login action.
- On mobile, move the switcher into normal flow under the hero copy instead of using a fixed corner that can cover the form.
- Never gate login page mounting on `/api/state`; mount the form first, then run the session probe in the background with a short abort timeout. If the API proxy hangs, users must still see the login form.
- If the switch needs motion, keep it as subtle ambient feedback: a small breathing color cue plus a low-opacity wipe from lower-left to upper-right. Avoid large tabs, loud menus, or full-screen overlays that compete with the login form.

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

## 运营 tab 内层 layout 单列原则（added 2026-05-21）

PR 模块外层用 `pr-layout`（list-detail），运营 tab 的右栏 detail 区已经是独立一栏。**运营 tab 内层 `.pr-operations-layout` 必须用 `display: flex; flex-direction: column`，不要再嵌一层两列 grid**。原代码用 `grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.95fr)` 把"成员编辑卡 + 排班矩阵卡"横排，结果在 1920px 屏上算下来排班板第三栏只有 ~480px，矩阵班次列被挤成 1 字宽、detail-head 顶部按钮被压成竖排单字符列。

正解：

```css
.pr-operations-layout {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
```

配套规则：

- `.pr-detail-head__actions` 必须独立加 `flex-wrap: wrap` + 子按钮 `white-space: nowrap; flex-shrink: 0`。这是个不依赖 layout 的独立防御，将来即使再调成两列也防按钮压成竖排。
- ScheduleBoard `.schedule-board__insight` 在 1280px 以下要折成 2×2，`.schedule-board__calendar` 同步退化为 `minmax(140px, 1fr); overflow-x: auto`。1280 是中等桌面（笔记本 1366 屏开侧栏后）的真实痛点断点，不要塞到老的 1023 平板断点里。
- `.schedule-board__calendar` 桌面默认 `minmax(160px, 1fr)`，160×7=1120px 在 1200px 容器里有足够富余给 gap+padding。

## 共享 list-item 加 modifier 的瘦身原则（added 2026-05-21）

`.pr-list-item` 是 PR 模块全局共享的列表卡（产品 / 客户 / 排班 / 成员 / 合同 / SOP 都用），**不要直接改它本体的样式**。需要瘦身或加新视觉只针对某一个列表时，给容器和卡片各加一个 modifier class（例如 `.pr-list--staff` + `.pr-list-item--staff`）再写限定样式。

成员列表的具体取舍（用户截图反馈空洞 / 高度过大 / 脏数据外露）：

- 卡片高度 ~96px → ~60px：`padding: 8px 12px`、`gap: 4px`、`strong` 字号 15→14、`pr-pill` 字号收 11px / `padding: 2px 8px`。
- "未填写岗位 / 待补充本周重点 / 问题记录 N 条"三行从纵向堆叠改成 `pr-list-item__meta` 单行 flex（role + warn badge + focus 文本省略号），节省两行高度同时保留信息密度。
- 兜底文案：`item.name || item.position || \`成员 ${ID 后 6 位}\``，避免脏数据时空字符串看着像断行。
- `pr-list-item__focus` 用 `flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis` 吃掉剩余空间——长文本不会撑破卡片，hover 时通过 `title` 属性显示完整内容。

## 列表多选视觉反馈最低强度（added 2026-05-21）

文件列表 / 多选场景里 `--selected` 状态的视觉强度有底线，用户截图反馈「点了没勾选反馈」**九成不是功能 bug，而是 CSS 透明度太低**。`FileListPanel.vue` 原本暗色 `.file-row--selected` 用 `var(--brand-glow)` 做背景（黄色 ~6% 透明度），亮色 scene-operation 用 `rgba(14, 203, 129, 0.06)`——两个都低于 10%，普通显示器上几乎和未选中态没区别。

底线 + 推荐配方（多选行 row 选中态）：

- **背景透明度 ≥ 16%**（暗色 `rgba(252, 213, 53, 0.16)` / 亮色 `rgba(14, 203, 129, 0.18)`）
- **边框透明度 ≥ 40%**（实色边比 dim glow 更明显）
- **左侧 3px 实色 inset shadow** 当 indicator：`box-shadow: inset 3px 0 0 var(--brand)` / `inset 3px 0 0 #0ab874`——这条几何形状反馈天然不受透明度影响，是兜底
- **checkbox 选中态加光环**：`box-shadow: 0 0 0 3px rgba(brand, 0.2)`，进一步强化"我点中了"反馈

顶部"已选 N 项" pill 同理：`!bg-yellow-500/10 !border-yellow-500/20` 这种 10%/20% 的 tailwind inline class 在淡色背景上看不清，要升到 18%/50% + 加 SVG icon + 数字 `<strong>` 加粗。

**关键判断准则**：当用户报"点击没反馈"先 Grep 验证 `toggleX` / `isSelected` 链路是否完整，链路对的就是视觉强度问题，**不要去改逻辑层**。

**进阶：反馈 indicator 要长在视线焦点位置而不是控件位置**。文件列表的 checkbox 在最左侧 28-46px 区域，但用户点击后眼睛盯着文件名，所以反馈也要在那里。在 `.file-name-row` 里把文件名 + 选中徽章并排 `display: flex`，文件名 `truncate + flex: 0 1 auto`、徽章 `flex-shrink: 0` 确保长文件名先省略徽章不消失。徽章用 `cubic-bezier(0.16, 1, 0.3, 1) 0.18s` 弹出动画（项目既有 ease-out spring 曲线，与 ScheduleBoard/AiTaskBar 同款）强化"我刚刚点中了"瞬时反馈。

## 多选场景显式化隐含规则（added 2026-05-21）

后端协议是单文件操作（如 `/api/v1/ai/document-refine` body `{ file, force }`），但用户在前端多选了 N 个文件，UI 不能只显示第一个文件名假装其他都不存在。**改 `selectedFile = ws.selectedFiles[0]` 这个 computed 的语义不是好选项**——后端不支持多文件、产品语义也不一定合理（三版本精炼 = 单文档三角度，合并精炼是另一个决策）。

正解：UI 显式化隐含规则。三态自适应展示：

```vue
<p class="xxx-current">
  <template v-if="!ws.selectedFiles?.length">
    <span class="hint">请先在下方文件列表选择一个文件</span>
  </template>
  <template v-else-if="ws.selectedFiles.length === 1">
    当前文件：<strong>{{ ws.selectedFiles[0].name }}</strong>
  </template>
  <template v-else>
    <span class="lead">已选 {{ ws.selectedFiles.length }} 个文件，将对第 1 个生成精炼：</span>
    <span class="list">
      <span v-for="(f, idx) in ws.selectedFiles" :class="{ 'item--target': idx === 0 }" :title="f.name">
        <span v-if="idx === 0" class="dot" />{{ f.name }}
      </span>
    </span>
  </template>
</p>
```

第 1 个文件加 emerald 圆点 + 加粗 + brand 色，其他文件正常字重灰色——告诉用户"我们只会处理这个，你选的其他几个也展示给你确认"。比强行改后端协议或不告诉用户都好。

## Authorization header ASCII 防御（added 2026-05-21）

`services/http.js` 的 axios 请求拦截器把 `tokenStorage.get()` 写入 `config.headers['Authorization']` 时，如果 token 含非 ASCII 字符（>0xFF code point），axios 底层 `XHR.setRequestHeader` 直接抛 `String contains non ISO-8859-1 code point`——HTTP header 值规范要求 ByteString，非 ASCII 字符不允许。这个未捕获错误浏览器会弹成顶部红条提示。

症状特征：用户操作（点击、上传、任何触发 axios 请求的动作）后偶发弹"... ByteString ..."红条，但功能本身没受影响。

修复方案（不是 `encodeURIComponent`——会破坏后端解码）：

```js
function isAsciiSafe(str) {
  if (typeof str !== 'string') return false
  for (let i = 0; i < str.length; i += 1) {
    if (str.charCodeAt(i) > 0xff) return false
  }
  return true
}

http.interceptors.request.use((config) => {
  const token = tokenStorage.get()
  if (token && isAsciiSafe(token)) {
    config.headers['Authorization'] = `Bearer ${token}`
  } else if (token) {
    tokenStorage.clear() // 损坏的 token 直接清掉，下次匿名请求触发 401 → 登录流程
  }
  return config
})
```

**为什么是清掉而不是逃逸**：Bearer token 协议本来就要求 ASCII（base64 / JWT），含非 ASCII 字符 = token 已经损坏（手动改、第三方扩展注入、跨标签页同步异常），逃逸只是带病发请求，后端也解码不出来。生产端（LoginModal/LoginView 的 `tokenStorage.set`）建议同步加同款校验，从源头拦截。

**诊断路径**：遇到 ByteString 错误先 Grep 全 src/ `setRequestHeader|new Headers|Content-Disposition|X-File-Name|X-Filename` 排除显眼嫌疑（自定义 header 塞中文文件名），最后落到 axios/fetch 拦截器的运行时变量注入点。
