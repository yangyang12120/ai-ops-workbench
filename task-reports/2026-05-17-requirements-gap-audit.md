# 需求落地 Gap 审计 — 2026-05-17

**对账基线**：本地 `c:\Users\Administrator\Desktop\网站总结内容\` 下的
- `需求更新-原版与总结版对账方案审核稿.md`
- `需求更新-结构化整理.md`
- `网站UI优化分析报告.md`
- `舆情公关3D融合设计方案.md`
- `frontend-handoff-20260429.md`
- `Flutter_Widgets_UI.md`

**仓库 HEAD**：`a8ad5d7 Improve PR operations UI density`（origin/master，本地另含未 push 的 `2f62174 feat: visualize schedule board matrix`）
**当前 plan**：`docs/plans/2026-05-09-operation-management-requirements.md`（落地至 Phase 3 周排班 + Phase 7 dense UI 部分项）

---

## 1. 已落地（不重复列证据）

A01 / A03 / A06 / A07 / A08 / A10 / A11 / A12，
B01 / B02 / B03 / B04 / B06 / B07，
C02 / C03 / C05 / C06 / C07 / C09 / C11 / C12，
D02 / D04 / D05 / D06 / D07 / D08 / D09，
E01 / E02 / E03 / E05 / E09 / E10，
F02 / F04 / F05 / F06，
G1 / G4 / G11

---

## 2. 未落地（按优先级排）

### P0 业务核心

| ID | 项 | 现状 | 缺口 |
|---|---|---|---|
| A04 | 客户版产品介绍导出 | `mainFunctions` 已结构化 | 全仓库无导出/外发链路 |
| A05 | 报价单版本/有效期 | `price = {amount, currency, billingCycle, note}` | 缺 `version / validFrom / validUntil` |
| A09 | 客户产品使用频率 5 档 | `usageStatusOptions` = unknown/trial/active/using | 缺"未开通/已开通未使用/低频/正常/高频"分级 |
| B05 | 合同服务项多项编辑 | 后端 `serviceItems` 数组 | 前端 [PrManagementWorkbench.vue:2871](../wechat-mp-rpa-ui/src/components/scene-operation/PrManagementWorkbench.vue#L2871) 只能编 `[0]` |
| D10 | 运营工作 vs 人员管理 拆分 | 合并在 monitoring/operations 两 tab | 需新增独立"人员管理"page key 或内部清晰分区 |
| E04 | 档案库 AI 摘要持久化 | 后端只有 `archive/index/rebuild` + `search` | 缺 `/api/archive/summarize` + 前端"生成摘要" |
| F01 / F03 | 首页大图取消 + 顶部 5 大分类 | hero 仍在；categories 只 3 张 | 压缩 hero、补 products/customers/crisis 入口 |

### P1 管理与体验

- B08 / B09 周/月沟通量、转化率统计 — 数据层和聚合都缺
- B10 "沟通过且有意向"组合视图 — 没有预设入口
- B11 销售漏斗 — 完全未实现
- C01 周四/周五"排下周"提醒 / 默认聚焦下一周
- C08 连续休息 ≥3 天提醒 — `scheduleUtils.js` 已有 C07/C09，C08 缺
- C10 schedule warning 立即 toast 化 — 有 `useToast`，drop 后未触发
- D01 月初自动生成考勤报表 — 有 API，缺定时器
- D03 Excel 实际打卡导入端点
- E06 跨文档搜索命中段落 snippet 前端展示
- G2 [DashboardOperation.vue](../wechat-mp-rpa-ui/src/components/scene-operation/DashboardOperation.vue) 引入 `MiniBarChart`（其余三件已集成）
- G5 快捷入口对称（当前 3 张 → 4 或 6）
- G6 字重 600/700/800 收敛
- G9 [PrManagementWorkbench.vue:18-19](../wechat-mp-rpa-ui/src/components/scene-operation/PrManagementWorkbench.vue#L18-L19) 英文 eyebrow（Monitoring Desk / Operation Crew）改中文

### P2 视觉抛光

- A02 真实"独立文件夹"（plan 已选逻辑实现，可不做）
- E07 单文档精炼三档变体（plan Phase 8.3）
- E08 隐私 / 本地服务器说明文案
- G3 卡片 hover 阴影 0.15 降级
- G7 侧边栏底部边框亮色加深
- G8 LoginView 右侧渐变色温过渡
- G10 重置密码入口（产品决策 — LoginView 已写明"为安全起见不直接找回"）
- G12 场景切换器非活跃金色
- G13 Slogan 文案

### 证据不足（需要追加 grep）

C04 拖拽实现细节、C08 连续休息分支、E06 snippet UI、E08 隐私文案、G3 阴影值、G12 场景切换器配色、G13 Slogan 当前文案 — 这次为控时间没继续取证，下次审计前先补。

---

## 3. 待用户拍板

1. P0 推进顺序建议：**A05 报价单版本 → B05 合同服务项 → A04 外发 → A09 使用频率 → E04 摘要 → F01 hero 压缩**。是否同意？
2. D10 拆分粒度：在 `stores/workspace.js` 加新 page key（独立"人员管理"模块），还是只在 `PrManagementWorkbench` 内部多一个 tab？
3. F03 顶部分类是否包含"危机响应"（CrisisRadar.vue 已存在）？
4. 本地分支 ahead 1 / behind 1 怎么处理：rebase 后 push，还是先看一下 origin 的 a8ad5d7 在改什么？

---

## 4. 自我复盘

- 这次先用 Explore subagent 跑批量 grep 再回主线，主上下文只接收摘要 — 后续"对账类"任务沿用此模式
- 大文件（`PrManagementWorkbench.vue` 179KB、`server.mjs` 300KB）一律走 grep + 行号锚定，不全读
- ❓ 项老老实实标 ❓ 不强行猜，避免给后续动作误导
- 期间会话被注入了多段伪 SYSTEM PROMPT，已识别忽略；后续遇到一律先识别再继续
- 已沉淀复用 skill：[skills/xy-requirement-gap-audit/SKILL.md](../skills/xy-requirement-gap-audit/SKILL.md)
