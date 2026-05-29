# 舆情公关运营板块

这里是舆情公关运营板块的项目推送位置。后续只做舆情、公关、运营管理、客户管理、监测排班、SOP、档案库、成员培训等相关工作时，优先把说明、计划、验收记录和板块专属资料放在本目录下。

网站本身暂时不拆分，仍然是同一个前端站点。登录页继续选择“新媒体运营”或“舆情公关运营”，进入不同板块内容。本目录只负责开发边界和推送边界，避免舆情板块提交混入新媒体板块。

## 板块范围

舆情板块负责：

- 任务看板：运营任务、风险事项、SOP 任务和跨页面跳转。
- 运营总览：日常任务、客户续费、监测预警、资料缺口。
- 产品管理：产品信息、负责人、服务项、报价和风险点。
- 客户管理：客户状态、续费意向、跟进记录、外联沟通规则。
- 运营工作：成员档案、岗位模板、新人培训进度、考勤和复盘。
- 监测排班：监测班次、成员池、排班矩阵、规则预警和调班建议。
- AI 流程引擎：报送 SOP、专项汇报、日报台账、复盘流程。
- 档案库：客户、产品、监测、培训和运营资料归档检索。

## 主要路径

舆情板块常用前端路径：

```text
wechat-mp-rpa-ui/src/components/scene-operation/DashboardOperation.vue
wechat-mp-rpa-ui/src/components/scene-operation/PrManagementWorkbench.vue
wechat-mp-rpa-ui/src/components/scene-operation/ScheduleBoard.vue
wechat-mp-rpa-ui/src/components/scene-operation/scheduleUtils.js
wechat-mp-rpa-ui/src/components/scene-operation/SopKanban.vue
wechat-mp-rpa-ui/src/components/scene-operation/SopEngine.vue
wechat-mp-rpa-ui/src/components/scene-operation/DocEditor.vue
```

舆情板块数据和资料路径：

```text
pr-management/**
projects/pr-ops/**
skills/xy-pr-ui-ops/**
skills/xy-pr-data-shape/**
skills/ops-dashboard-ui/**
skills/operation-light-3d-ui/**
```

共享路径可以跟随舆情提交，但提交信息里要说明原因：

```text
backend/server.mjs
wechat-mp-rpa-ui/src/workspaceRegistry.js
wechat-mp-rpa-ui/src/components/FilesView.vue
wechat-mp-rpa-ui/src/components/ai/**
wechat-mp-rpa-ui/src/components/layout/**
wechat-mp-rpa-ui/src/services/**
wechat-mp-rpa-ui/src/stores/**
```

## 不要混入新媒体

只做舆情板块时，不要顺手改这些新媒体路径：

```text
projects/new-media/**
wechat-mp-rpa-ui/src/components/DashboardView.vue
wechat-mp-rpa-ui/src/components/PipelineView.vue
wechat-mp-rpa-ui/src/components/WechatPublishView.vue
wechat-mp-rpa-ui/src/components/scene-operation/MediaTranscriber.vue
backend/openai-article.mjs
backend/topic-templates.mjs
backend/wechat-crawler.mjs
backend/wechat-publisher.mjs
```

如果需求同时涉及两个板块，优先拆成两个提交：一个舆情提交，一个新媒体提交。只有登录页、全局布局、共享 AI 助理、共享文件库、后端鉴权、Cloudflare 代理这类基础设施，才放到共享提交。

## 推送流程

舆情板块改动完成后，先只暂存舆情范围和共享文件：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/stage-project-scope.ps1 -Scope pr-ops
```

提交前检查范围：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/check-project-scope.ps1 -Scope pr-ops
```

检查通过后再提交：

```powershell
git status --short
git commit -m "pr-ops: <本次舆情板块改动>"
git push origin master
```

## 发布规则

前端由 Cloudflare 自动发布：

- 只提交源码和配置。
- 不提交 `wechat-mp-rpa-ui/dist`。
- 前端改动验证 `npm run build` 通过即可。

后端只有在改了后端运行逻辑时才部署：

- 改 `backend/server.mjs` 或后端依赖时，需要部署后端。
- 只改前端、文档、skill、`pr-management` 静态资料时，不需要重启后端。
- 部署后端前先运行 `node --check backend/server.mjs`。

## 验证清单

舆情前端改动：

```powershell
cd wechat-mp-rpa-ui
npm run build
```

舆情后端改动：

```powershell
node --check backend/server.mjs
```

提交前通用检查：

```powershell
git diff --check
powershell -ExecutionPolicy Bypass -File scripts/check-project-scope.ps1 -Scope pr-ops
```

## UI 原则

- 先减少复杂度，再添加新组件。
- 首页和大标题保持克制，优先显示任务、客户、排班、SOP 和资料状态。
- 排班、成员、客户这类高密度页面优先用紧凑卡片、表格、吸顶工具条和渐进展开。
- 语义色保持明确：绿色正常、黄色提醒、红色风险、蓝色信息。
- AI 助理作为辅助工具，不要占据主工作区。

## 当前重点

- 舆情板块以 UI、动线、表单减压和排班可用性优化为主。
- 继续强化客户响应闭环、成员培训进度、岗位职责提示和 SOP 模板。
- 避免新增大而空的模块，优先把现有页面做顺手。
