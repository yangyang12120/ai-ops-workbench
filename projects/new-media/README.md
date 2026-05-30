# 新媒体运营板块

这里是新媒体运营板块的项目推送位置。后续只做公众号内容、选题研究、素材处理、媒体转写、发布流水线、文章抓取、内容模板和新媒体 AI 工作流时，优先把说明、计划、验收记录和板块专属资料放在本目录下。

网站本身暂时不拆分，仍然是同一个前端站点。登录页继续选择“新媒体运营”或“舆情公关运营”，进入不同板块内容。本目录只负责开发边界和推送边界，避免新媒体提交混入舆情公关运营板块。

## 职责归属

当前我主要负责推进新媒体运营板块。默认工作范围是优化和完善新媒体内容生产链路，不主动改舆情公关运营板块，除非用户明确要求跨板块协作。

新媒体板块负责：

- 内容工作台：让首页能看清可生产的内容类型、素材状态、下一步动作和发布进度。
- 选题研究：热点快评、AI 解读、GitHub 项目解读、期货品种解读、行业资料整理。
- 文章生成：研究简报、角度生成、公众号草稿、标题、摘要、风险提示和排版准备。
- 公众号能力：公众号文章抓取、草稿准备、发布前检查、素材沉淀和历史内容复用。
- 媒体处理：音视频转写、资料抽取、素材入库、内容燃料库连接。
- 技能沉淀：维护新媒体相关 skill、模板、写作规范和验证流程。

## 主要路径

新媒体板块常用前端路径：

```text
wechat-mp-rpa-ui/src/components/DashboardView.vue
wechat-mp-rpa-ui/src/components/PipelineView.vue
wechat-mp-rpa-ui/src/components/WechatPublishView.vue
wechat-mp-rpa-ui/src/components/scene-operation/MediaTranscriber.vue
wechat-mp-rpa-ui/src/composables/useWechatRenderer.js
```

新媒体板块常用后端路径：

```text
backend/article.mjs
backend/openai-article.mjs
backend/topic-templates.mjs
backend/wechat-crawler.mjs
backend/wechat-publisher.mjs
```

新媒体板块资料和技能路径：

```text
projects/new-media/**
skills/xy-new-media-ops/**
skills/new-media-ops-ui/**
skills/content-strategy/**
skills/copywriting/**
skills/social-media-scheduler/**
skills/social-content-generator/**
skills/blog-writer/**
skills/seo/**
skills/seo-content-writer/**
skills/market-research/**
skills/qianniu-content-writing/**
```

## 共享层规则

共享路径可以跟随新媒体提交，但提交信息里要说明原因：

```text
backend/server.mjs
wechat-mp-rpa-ui/src/workspaceRegistry.js
wechat-mp-rpa-ui/src/App.vue
wechat-mp-rpa-ui/src/components/FilesView.vue
wechat-mp-rpa-ui/src/components/ai/**
wechat-mp-rpa-ui/src/components/layout/**
wechat-mp-rpa-ui/src/components/ui/**
wechat-mp-rpa-ui/src/services/**
wechat-mp-rpa-ui/src/stores/**
cloudflare/**
```

只有登录页、全局布局、共享 AI 助理、共享文件库、后端鉴权、Cloudflare 代理、构建配置这类基础设施，才放到共享提交。

## 不要混入舆情公关

只做新媒体板块时，不要顺手改这些舆情公关路径：

```text
projects/pr-ops/**
pr-management/**
wechat-mp-rpa-ui/src/components/scene-operation/DashboardOperation.vue
wechat-mp-rpa-ui/src/components/scene-operation/PrManagementWorkbench.vue
wechat-mp-rpa-ui/src/components/scene-operation/ScheduleBoard.vue
wechat-mp-rpa-ui/src/components/scene-operation/SopKanban.vue
wechat-mp-rpa-ui/src/components/scene-operation/SopEngine.vue
skills/xy-pr-ui-ops/**
skills/xy-pr-data-shape/**
skills/operation-light-3d-ui/**
skills/ops-dashboard-ui/**
```

注意：`wechat-mp-rpa-ui/src/components/scene-operation/MediaTranscriber.vue` 虽然位于 `scene-operation` 目录，但归属新媒体板块。

如果需求同时涉及两个板块，优先拆成两个提交：一个新媒体提交，一个舆情提交。不要把新媒体功能、舆情页面和共享层重构揉进一个提交。

## 推送流程

新媒体板块改动完成后，先只暂存新媒体范围和共享文件：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/stage-project-scope.ps1 -Scope new-media
```

提交前检查范围：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/check-project-scope.ps1 -Scope new-media
```

检查通过后再提交：

```powershell
git status --short
git commit -m "new-media: <本次新媒体板块改动>"
git push origin master
```

## 发布规则

前端由 Cloudflare 自动发布：

- 只提交源码和配置。
- 不提交 `wechat-mp-rpa-ui/dist`。
- 前端改动验证 `npm run build` 通过即可。

后端只有在改了后端运行逻辑时才部署：

- 改 `backend/server.mjs` 或后端依赖时，需要部署后端。
- 只改前端、文档、skill、模板资料时，不需要重启后端。
- 部署后端前先运行 `node --check backend/server.mjs`。
- 新媒体端无法直接连接服务器时，后端代码同步、服务器重启和部署检查默认由 Codex 执行；不要只提交/推送代码后就结束。

## 验证清单

新媒体前端改动：

```powershell
cd wechat-mp-rpa-ui
npm run build
```

新媒体后端改动：

```powershell
node --check backend/server.mjs
```

提交前通用检查：

```powershell
git diff --check
powershell -ExecutionPolicy Bypass -File scripts/check-project-scope.ps1 -Scope new-media
```

## 当前重点

- 继续完善新媒体工作台，让内容生产入口更清晰。
- 强化公众号文章抓取、素材入库、转写复用和发布流水线。
- 优化热点快评、AI 解读、GitHub 项目解读、期货品种解读四类内容工作流。
- 保持事实、推断、观点和投资风险提示分开，尤其是期货品种解读内容。
- 避免新增只有说明没有真实链路的“空模块”，优先把已有流程做顺手。
