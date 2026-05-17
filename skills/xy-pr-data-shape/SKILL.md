---
name: xy-pr-data-shape
description: Use when extending product/customer/staff/schedule data fields in the neirong-yunying repo. Covers the backend normalize-then-shape pattern + frontend createEmpty/normalizeForDraft contract that keeps old JSON loadable while adding new fields.
---

# XY PR Data Shape Extension

## When to use

- 给 `产品 / 客户 / 员工 / 排班 / 合同 / 跟进记录` 加新字段
- 改既有字段语义（例如 A09 把 4 档使用状态扩成 5 档）
- 加历史/版本数组（例如 A05 报价历史）

不要在"做新页面 / 改 UI 排版"任务里用本 skill — 这只是数据骨架的扩展模式。

## The pattern

PR 模块的数据落地方式是 **JSON 文件 + 双向 normalize**：

```
[user 编辑 UI]
   └─ drafts.product/customer/...           (前端 reactive state)
       └─ normalizeXxxForDraft()            (前端落库前清洗，保证类型纯净)
           └─ POST /api/pr/<kind>            (后端入口)
               └─ shapePrRecord(kind, …)    (后端再 normalize 一次)
                   └─ JSON 文件
```

读侧反过来：JSON → `shapePrRecord(kind, item, { touch: false })` → 前端 → `normalizeXxxForDraft` 兜底。

**要点：两端都不 trust 对方** — 后端 normalize 是兼容老 JSON 的关键，前端 normalize 是处理 `drafts` 里 `''` 当 number 的关键。

## Standard checklist

加任意新字段，按这 6 步走：

1. 后端 `backend/server.mjs` 找到对应的 `normalizeXxx(value)`，加默认值（数组用 `ensureArray`，字符串用 `ensureString`，数字用 `Number.isFinite` 包装）。
2. 后端 `shapePrRecord` 在对应 `kind === "..."` 分支里调 `normalizeXxx`，必要时加 fallback（旧字段名映射到新字段）。
3. 前端 `createEmptyXxx()` 加同名字段，初始值匹配 UI 输入控件（`type="number"` 用 `''` 占位，`type="date"` 用 `''`）。
4. 前端 `normalizeXxxForDraft(draft)` 加同名字段清洗，重点把 `''` 转成 `null`/`0`/默认值，避免后端二次 normalize 当字符串 trim。
5. UI 模板里加输入控件，遵循现有 `.pr-field` / `.pr-form-grid` / `.pr-block` / `.pr-material-card` class，不发明新样式。
6. 如果是数组（历史/多项），在 setup 里加 `addRow / removeRow` 方法；用 unshift（最新在最上）或 push（追加），看产品语义。

## Don't

- 不要在前端单独保留新字段不动后端 normalize — 一刷新就丢。
- 不要把后端 normalizeXxx 改成 throw — 老 JSON 必须仍能加载，否则 prod 直接挂。
- 不要用新 class 名一上来就大改样式 — 先用现有 `.pr-block / .pr-material-card / .pr-field` 拼，只在必要时补最少 CSS。
- 不要在 normalize 里调 AI / 远程 — normalize 是同步纯函数。
- 不要省 `node --check backend\server.mjs` — `server.mjs` 已 300KB，肉眼看不出语法错。

## Verification

```powershell
cd D:\git\neirong-yunying
node --check backend\server.mjs
cd D:\git\neirong-yunying\wechat-mp-rpa-ui
npm run build
```

build 通过且 node check 无报错即数据骨架 OK。功能验收要在浏览器手测：新建一条 → 保存 → 刷新 → 字段还在。

## Examples in repo

- A05 报价版本 + 历史：见 commit log，搜 `quote versioning` 即可看到 normalizePrice + normalizeQuoteHistoryEntry + UI 改动的最小样例。
- 合同子表 / 跟进记录 / staff issues：均按本模式扩展过，可作为参考。

## Cross-refs

- [skills/xy-pr-ui-ops/SKILL.md] — UI 视觉/交互规则（与本 skill 互补）
- [skills/xy-requirement-gap-audit/SKILL.md] — 改前先对账，避免做了又被推翻
- 整体 plan：`docs/plans/2026-05-09-operation-management-requirements.md`
