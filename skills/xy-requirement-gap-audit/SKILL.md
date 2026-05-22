---
name: xy-requirement-gap-audit
description: Use when comparing original requirement docs (需求稿/UI 报告/handoff) against the actual neirong-yunying repo to find unimplemented or partially landed items. Output is an audit report, not code changes.
---

# XY Requirement Gap Audit

## When to use

- 用户给一份原文需求/UI 复盘/handoff，问"网站有没有漏的、有没有更新的点"
- 接续 plan 下一个 Phase 之前要确认上一 Phase 真落地了
- **不要**在"实现某功能"任务里调用本 skill — 那是动作类任务，本 skill 只做审计

## Inputs

- 原文稿目录：`c:\Users\Administrator\Desktop\网站总结内容\`
- 仓库工作副本：`D:\git\neirong-yunying\`（或 `%TEMP%\neirong-yunying-clone\`）
- 当前 plan：`docs/plans/2026-05-09-operation-management-requirements.md`

## Workflow

1. **列基线**：从原文稿抽出验收点，编号成 A/B/C... 矩阵；每条只留一句"做什么 + 验收"。
2. **委派 grep**：把矩阵 + 仓库路径喂给 Explore subagent，要它逐条用 Grep 找证据；主上下文只接摘要。
3. **三态打标**：✅ 已落地 / 🟡 部分 / ❌ 未落地 / ❓ 证据不足。每条给文件路径 + 行号 + 1-2 行代码片段。
4. **汇总**：按 A/B/C... 分组列结果，结尾必须有 P0/P1/P2 排序的"未落地清单"+ "待用户拍板"列表。
5. **落地**：报告写到 `task-reports/<日期>-requirements-gap-audit.md`，commit 进 git；只有当审计模式本身有改进点时才更新本 skill。

## Don't

- 不要在 audit 里改代码 — audit 只输出清单和待办
- 不要把"plan 里写了"等同于"代码实现了"，必须看实际代码
- 不要把 ❓ 当 ✅ — 证据不足时如实标记，下次审计前再取证
- 不要写一次性 skill；如果同类任务以后不会再做，只写 task-report 即可
- 不要全读 >50KB 的源文件；用 Grep + 行号定位，省 token

## Verification

- 报告控制在 600 行以内
- P0 列表条目数 ≤ 10，多了说明拆分粒度太细，需合并
- 文件引用一律 `path:Lline` 格式（GitHub 可点击），不写绝对路径
- 提交前跑 `git status -sb` 确认没误带源码改动

## Cross-refs

- 上次审计报告：`task-reports/2026-05-17-requirements-gap-audit.md`
- PR/运营场景设计规则：`skills/xy-pr-ui-ops/SKILL.md`
- Plan：`docs/plans/2026-05-09-operation-management-requirements.md`
