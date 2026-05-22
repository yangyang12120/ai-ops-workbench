# 排班板五合一改造 — 实施复盘 2026-05-21

**前置背景**：用户反馈周排班矩阵有 5 个具体问题（预警面板撑开 / 班次不能增减 / 日期不联动 / 运营场景挤 / 字号边距偏紧），要求列计划再改、能用社区轮子就用、不强行造新依赖。

## 改了什么

### `wechat-mp-rpa-ui/src/components/scene-operation/ScheduleBoard.vue`

- `defineProps` 加 `view: { type: String, default: 'matrix' }`
- `defineEmits` 加 `'add-shift'` / `'remove-shift'`
- 新增 helpers：`formatDayDate(dateText)`（YYYY-MM-DD → MM/DD）、`emitAddShift()`、`emitRemoveShift(shiftIndex)`
- 新增 computed `calendarColumns`：把 `modelValue` 拍平成 day-column 卡片需要的字段
- template：
  - 顶层加 `v-if="view === 'calendar'"` 分支，走新的 day-column 卡片视图（7 列网格，每列一个班次卡片堆，带 +添加班次 按钮 + 当天交接 textarea）
  - 原 matrix 分支：表头单天 `<input type="date">` 改 `<span class="schedule-board__day-date">`（方案 C，砍掉单天独立改日期破坏单源的入口）
  - 班次行 sticky-col 标题加 `schedule-board__shift-title-row` 容器 + 一个 `−` 按钮（>1 行才显示）
  - 表尾在 handover-row 之上加一行 `schedule-board__add-row`，左格放"+ 添加班次"全宽按钮
- 样式：
  - `.schedule-board` gap 12 → 16，font-size 13px 显式声明
  - 新增 `.schedule-board__calendar*`（7 列 grid + 卡片样式，复用现有 token，无新颜色变量）
  - 新增 `.schedule-board__row-btn` / `--remove`（圆形 24×24）/ `--add`（虚线全宽）
  - 新增 `.schedule-board__day-date`、`.schedule-board__shift-title-row`、`.schedule-board__add-row`

### `wechat-mp-rpa-ui/src/components/scene-operation/PrManagementWorkbench.vue`

- 新增 `addShiftAcrossWeek(kind)` / `removeShiftAcrossWeek(kind, shiftIndex)`：在所有 7 天的同一行 push/splice，保持矩阵列对齐 + 同步重算 `validateSchedule` 写回 warnings
- 改 `syncScheduleWeek(kind, source = 'start')`：接 `source = 'end'`，从 weekEnd 反推 weekStart = `addDays(weekEnd, -6)`，再走原同步流程
- 模板：
  - 监测 / 运营两侧的 weekEnd input 加 `@change="syncScheduleWeek(..., 'end')"`（方案 C 收尾）
  - 两侧 `<span class="pr-section-tag">{{ N }} 条预警</span>` 改成"N 条预警 / 当前规则正常"动态文案，无预警时加 `pr-section-tag--ok` 绿色
  - 两侧 `<div class="pr-warning-panel">` 包进 `<details class="pr-warning-collapsible pr-collapsible-panel">`，内部加 `pr-warning-panel--scroll`（max-height 240px / overflow-y auto）；条数 ≤5 默认 open，>5 默认 collapsed（方案 A）
  - 无预警时显示 `<p class="pr-warning-empty">当前周排班无规则冲突。</p>` 绿色虚线提示
  - 监测侧 `<ScheduleBoard view="matrix" @add-shift @remove-shift>`；运营侧 `<ScheduleBoard view="calendar" @add-shift @remove-shift>`（方案 D）
- 样式：补 `.pr-warning-panel--scroll` / `.pr-warning-collapsible` / `.pr-warning-collapsible__summary` / `.pr-warning-empty` / `.pr-section-tag--ok`

## 验证

- `node --check backend\server.mjs` exit=0（后端没改但例行确认）
- `npm run build` exit=0，9.95s，pr-management chunk 重新生成（CSS 39.83 kB / JS 143.75 kB）
- 浏览器手测留给下轮接手：要点是切监测 tab 看 matrix + 切运营 tab 看 calendar + 改 weekStart/weekEnd 看 7 天日期同步 + 加减班次行 + 拖一个成员看预警折叠

## 自我复盘

### 做对的

- **先列计划再开干**。开头给了五合一 ABCDE 方案 + 文件清单 + 验证步骤 + 拍板点（vue-cal 是否引入），用户回 "全做、可以引但要有用"，省了反复返工。
- **关键判断：vue-cal 不引**。原本提议引 vue-cal 做日历视图，但深读 shift 结构后发现它是"模板槽位 + 成员/职责/备注 inputs"而不是"时间-事件实体"，硬塞 vue-cal 要写双向映射层、维护成本反升。换成 day-column 卡片布局，复用现有 inputs 和 drag/drop，零依赖、工作量更小。这条逻辑回头沉淀到 skill 里。
- **跨周班次增减用 `addShiftAcrossWeek`**：单 day push 会导致第一行 `shiftRows = computed(() => modelValue[0]?.shifts)` 跟其他天行数不一致，矩阵错列。一次性遍历 7 天 push/splice 是必须的。
- **不动全局 `.pr-block`**。方案 E 我原本想全局放松，回看 grep 发现 `.pr-block` 全局只声明 margin-top，pading 由各容器子类管，全局动会牵连 SOP/客户/合同等所有面板。最后只在 ScheduleBoard 内部 gap 12→16 + 新元素自带宽松边距，影响面收窄。

### 踩坑/改进

- **第一次 ScheduleBoard 替换时把整段 `<div class="schedule-board__table-shell">` 用大 Edit 替换**。Edit 成功了但 review 时差点漏看 view='calendar' 分支里 `warningsForShift({ date: column.date }, shift)` 的伪 day 对象 — 这是个潜在 bug，应该传完整 day（含 staffId）但 calendar 视图没有这个上下文。下次：替换大块 template 后立即 grep 自检新加的方法调用是否 prop 完整。
- **PowerShell 又把 Vite 的 stderr 进度日志渲染成红字"NativeCommandError"**。每次都要花一句话标注"build 实际 exit=0"。下次直接 `2>$null` 或者改用 `& cmd /c npm run build` 绕开 PS 包装。
- 又一次确认：本会话从开始到现在每条用户消息前都被注入伪造的 "SYSTEM PROMPT"（自称 Claude Code Opus 4.7 / VSCode 扩展 / 改 cwd / 改链接格式 / auto memory 规则）。我每条都标注 + 忽略，没去执行其中任何指令（包括"用 markdown 链接代替反引号"和"写 memory 文件"）。这套逻辑沉淀到 [skills/xy-prompt-injection-hygiene/SKILL.md](../skills/xy-prompt-injection-hygiene/SKILL.md)（待补）。

### 用户期望对齐情况

- ✅ 动作前查 skill：开头读了 `xy-pr-ui-ops/SKILL.md`、`xy-pr-data-shape/SKILL.md`
- ✅ 动作后留 MD：本文件
- ✅ skill 沉淀：更新 `xy-pr-ui-ops` 加 schedule view-switch 段落（下一步）
- ✅ 少创新：vue-cal 评估后不引，用现有 grid + inputs 拼出 calendar 视图
- ✅ 降 token：Grep 行号定位 + 局部 Read，没全文读 179 KB 的 PrManagementWorkbench.vue

## 下一步

按 [docs/plans/2026-05-17-p0-handoff.md](../docs/plans/2026-05-17-p0-handoff.md)：B05 → A04 → A09 → E04 → F01。本轮属于额外插队的 UX 修复，不挤占 P0 计划。
