# 全站 UI 整体优化方案 — 2026-05-22

**目标读者**：后续接手的 AI 或人。
**约束前置**：仓库内 `skills/xy-pr-ui-ops/SKILL.md` 是当前唯一项目 skill，下文所有改动必须复用其既定原则（list-detail / 单列内层 / 共享 list-item modifier 瘦身 / 多选反馈强度 ≥16% / Authorization ASCII 防御 / ScheduleBoard view 切换 / 视线焦点位 indicator / 多选场景显式化隐含规则）。**skill 已说过的不在本计划重复，本计划只解决 skill 没覆盖的全站层面问题**。

## 当前真源结构（已 Read 验证）

- 入口：`App.vue` 用 `v-if/v-else-if` 链按 `ws.activePage` 切组件，无 vue-router、无顶 tab。
- 全局 chrome：
  - 顶部 `AppHeader.vue`（fixed 56px，左侧 brand pulse + "XY Workspace"，右侧"退出"）
  - 左侧 `AppSidebar.vue`（mobile 抽屉 / tablet 56px hover 展开 / desktop 200px）
  - 移动端 `BottomNavBar.vue`（<768px，最多 5 项）
- 两 scene：
  - `investment`（新媒体）暗色琥珀 brand，pages: dashboard / pipeline / cover / files / monitoring / kanban / media-transcribe / training-vault / doc-editor / sop-engine
  - `operation`（舆情公关）亮色 emerald brand，pages: pr-management / products / customers / files / sop-engine / crisis-radar / kanban / training-vault / doc-editor
- 既有沉淀（不重复改）：
  - PR 模块 list-detail 双栏外层 + 内层单列 flex column（xy-pr-ui-ops L96-114）
  - 文件多选行内徽章 + 视线焦点位 indicator（xy-pr-ui-ops L126-141）
  - 多选场景三态自适应展示（xy-pr-ui-ops L143-168）
  - Authorization header ASCII 防御（xy-pr-ui-ops L170-200）

## 全站层面待解决问题（skill 没覆盖）

### P0 — 影响每个页面的全局 chrome

#### P0-1 顶 tab 缺失，仅左侧栏切页
**症状**：用户口头反馈"上方点击切换"，目前只有左侧栏。在桌面端 1366×768 笔记本屏，左 200px 栏 + 右 main 已经吃掉横向空间，移动端要靠汉堡菜单展开抽屉点 → 多一步操作。
**方案**：在 `AppHeader` 右半部分加一行水平 scene 顶 tab（仅切 scene，不切 page，避免 13+ 页全部塞顶部撑爆）。tab 配色复用既有 `--brand` / `--brand-dim`，不引入新色板。
**为什么不做"顶 tab 切 page"**：13+ pages 横向放不下，已有左栏分发是正解，再做横向只会重复。
**为什么也不做面包屑**：`activePage` 是单层结构（无父子），面包屑没有信息可填。
**取舍**：scene 顶 tab 只在 desktop ≥1024px 显示（移动端原本就有 BottomNavBar，重复反而冗余）。

#### P0-2 AppHeader 副标题"个人智控中心"在 sm 以下被 `hidden sm:block` 隐藏，桌面端却也只是冷冷地放着
**症状**：副标题对用户无信息增量，反而占 header 横向空间。
**方案**：副标题改成**当前 scene + 当前 page 的面包屑式展示**（"舆情公关 / 危机雷达"），由 `ws.sceneConfig?.label` + `ws.activeNavItem?.label` 组合。这是唯一不重复信息的副标题改造（取代纯装饰文案）。

#### P0-3 `App.vue` v-if 链分发，新增 page 改 6+ 处
**症状**：每加一页要在 App.vue 模板里加 v-else-if + import + sceneNav + sidebar icon + bottomNav icon。
**方案**：用 `defineAsyncComponent` + map 表（`pageRegistry[pageKey] = defineAsyncComponent(() => import('./...'))`），App.vue 模板退化成 `<component :is="pageRegistry[ws.activePage]" />`。新增页变成"加一行 map + 一个 nav 项"。
**约束**：不引入 vue-router（项目无 SSR、无 deep link 需求，引 router 是过度抽象）。
**风险**：异步组件首切会闪一下，需要给 fallback `<PageSkeleton />`（用既有 `--skeleton-bg`）。

### P1 — scene 切换的视觉一致性

#### P1-1 scene 切换时 brand 色一刀切，但 dashboard / files / kanban 三个跨 scene 共享页面会"色变"
**症状**：用户从 investment（琥珀）切到 operation（emerald），同一个 FilesView 颜色突变，认知跳跃。
**方案**：跨 scene 共享页（FilesView / KanbanView / DocEditor / SopEngine / TrainingVault）统一用 `--text-primary` / `--surface-1` 中性色为主，brand 色仅留给"操作动作"（按钮、徽章、selected 态）。
**怎么落**：Grep `scene-investment|scene-operation` 在共享页里的覆写规则，把面板背景 / 卡片底色 / 标题色都剥离出来用 `--surface-1`，brand 只留按钮 / pill / 多选徽章。
**为什么不做"跨 scene 同色"**：scene 内的 hero / 状态栏 / kpi 数字仍需要 brand 色做识别，全砍掉会失去 scene 标识。

#### P1-2 双 scene 的 typography 不同源
**症状**：暗色 scene 用 `--text-primary: #eaecef`，亮色用 `--text-primary: #1c1917`，但 weight / line-height / letter-spacing 在两边分别定义，标题大小不齐（22-28 / 16-20 / 13-16 三档在 skill 里写过但没强制用 token）。
**方案**：在 `style.css` `:root` 抽出 `--font-page-title / --font-section-title / --font-card-title / --font-metric` 四个 size token，scene 切换只换颜色不换字号。
**约束**：仅在 `style.css` 加 4 个 token + `:root` 默认值；不动各页面已有的 inline `font-size`（破坏面太大），新代码必须用 token，旧代码"看到才改"。

### P2 — 数据密集页的渲染优化

#### P2-1 KanbanView / TrainingVault / FilesView 长列表无虚拟滚动
**症状**：100+ 行 file 列表 / 50+ 卡片 kanban，初次渲染卡顿（实测 1500+ DOM 节点）。
**方案**：引入 `vue-virtual-scroller`（社区轮子，1.4MB 安装体积，已是 vue 生态标准）。仅在 FilesView / KanbanView 列表组件里加 `<RecycleScroller>`，其它页面不动。
**为什么不做"自己写虚拟滚动"**：项目少创新原则，社区轮子稳定 5+ 年。
**为什么不在所有列表都加**：PR 客户/产品列表 < 30 项是常态，加虚拟滚动反而引入 scrollPosition 闪烁。

#### P2-2 全站 fetch 无 stale-while-revalidate，切页回切重 fetch
**症状**：用户在 dashboard ↔ files 之间反复切，每次切都重新发 `/api/v1/files` 等同样请求。
**方案**：在 `services/http.js` 加一层 60s in-memory cache（GET only，stale-while-revalidate 模式）。POST/PUT/DELETE 后 invalidate 对应 key。
**为什么不引 swr / vue-query**：项目少创新 + 60s 简单 cache 用 50 行代码搞定，引外部库要管 devtools / pinia 集成 / cache key 设计 / stale time 配置等一坨。
**约束**：cache key = url + sorted query string + Authorization header 前 10 字符（防多账号串扰）。

### P3 — 可访问性 / 国际化 / 错误边界（声明式短点）

#### P3-1 没有全局错误边界
**方案**：App.vue 顶层包 `<ErrorBoundary>`，捕获子组件异常显示降级 UI + "重新加载"按钮。Vue 3 用 `app.config.errorHandler` + provide/inject 模式。
**约束**：不依赖第三方（如 sentry），只在前端做 UX 兜底。

#### P3-2 focus-visible 全站不一致
**方案**：`style.css` 顶层加 `:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }`，对所有按钮 / 链接 / input 生效。各组件已有的覆写不动。

#### P3-3 国际化按下不表
跳过。当前用户全是中文场景，强制 i18n 抽 key 是过度工程。

## 验证

每条 P0/P1 改动后跑一次：
```bash
cd D:\git\neirong-yunying\wechat-mp-rpa-ui
npm run build
```
exit=0 才算过。手测留给真人。

## 实施顺序（优先级 + 依赖）

1. **P0-3 page registry**（基础设施，后续改 chrome 都基于此）
2. **P0-1 scene 顶 tab + P0-2 副标题面包屑**（chrome 一起改，build 一次）
3. **P1-2 typography token**（不依赖前两步，可并行）
4. **P1-1 跨 scene 共享页中性化**（依赖 P1-2 token 落地）
5. **P3-2 focus-visible 全站规则**（独立小改）
6. **P3-1 全局错误边界**（独立中改）
7. **P2-2 http 缓存层**（独立改 services/，不动 UI）
8. **P2-1 虚拟滚动**（最大改动，最后做，依赖前面页面结构稳定）

每完成一项留一份 `task-reports/2026-05-2X-<topic>.md` 复盘 MD（按既有 workflow 规则）。

## 不在本计划范围

- 后端 / backend/server.mjs 改动（用户未要求）
- 部署脚本 / CI（项目无）
- 业务逻辑（products / customers / pr-management 的字段、API 契约）
- vue-router 引入（过度抽象）
- swr / vue-query / pinia-plugin-persistedstate（少创新原则）
- 主题切换器（用户没要求 toggle，scene 切换已经是事实主题）

## 决策记录

- **不做顶 tab 切 page**：13+ 页横向放不下，左栏分发已是正解。
- **不引 vue-router**：无 SSR / deep link 需求。
- **不引 swr/vue-query**：60s 简单 cache 50 行解决。
- **不做 i18n**：纯中文场景。
- **scene 顶 tab 仅 desktop**：mobile 已有 BottomNavBar。
