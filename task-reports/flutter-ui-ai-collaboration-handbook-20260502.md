# Flutter UI AI 协作手册

本文档给负责 UI 优化的 Flutter/前端 AI 使用。当前项目的总协调口径是：**先保功能，再做视觉；任何 UI 改动必须保留已有路由、接口、状态和部署方式。**

## 当前项目结构

- 前端源码目录：`wechat-mp-rpa-ui/src`
- 前端入口：`wechat-mp-rpa-ui/src/App.vue`
- 全局样式和主题变量：`wechat-mp-rpa-ui/src/style.css`
- 场景/导航/文件/AI 状态：`wechat-mp-rpa-ui/src/stores/workspace.js`
- 新媒体运营首页：`wechat-mp-rpa-ui/src/components/DashboardView.vue`
- 新媒体发布流水线：`wechat-mp-rpa-ui/src/components/PipelineView.vue`
- 媒体转写：`wechat-mp-rpa-ui/src/components/scene-operation/MediaTranscriber.vue`
- 素材库页面：`wechat-mp-rpa-ui/src/components/FilesView.vue`
- 素材库列表与标签筛选：`wechat-mp-rpa-ui/src/components/FileListPanel.vue`
- 舆情/运营首页：`wechat-mp-rpa-ui/src/components/scene-operation/DashboardOperation.vue`
- 任务看板：`wechat-mp-rpa-ui/src/components/scene-operation/SopKanban.vue`
- 飞书文档：`wechat-mp-rpa-ui/src/components/scene-operation/DocEditor.vue`
- 后端主文件：`backend/server.mjs`

## 可以放心改的范围

- 纯展示 CSS：`style.css` 中的颜色、间距、圆角、阴影、响应式规则。
- 组件局部样式：各 `.vue` 文件的 `<style scoped>`。
- 纯 UI 文案和说明文字，前提是不改变按钮含义。
- 新增轻量展示组件，例如检测面板、日历卡、标题模板卡。
- 新媒体运营板块内的视觉结构，但必须保留现有按钮事件和页面跳转。

## 必须谨慎改的范围

- `workspace.js`：这里管理场景、导航、文件、AI、筛选状态。改前必须确认不会删掉已有 key。
- `App.vue`：这里决定每个 `activePage` 对应哪个组件。不要随意删除路由分支。
- `DocEditor.vue` 和飞书相关组件：飞书登录、二维码、同步、导入链路很脆弱，改 UI 时不能改接口路径和状态变量。
- `server.mjs`：后端接口只能做兼容增强，不要重命名现有接口。
- `deploy`、`task-reports/new-server-deploy-runbook-*.md`、服务器部署脚本：不要做 UI AI 自行改动。

## 禁止事项

- 不要把 `investment` 和 `operation` 两个场景重新合并。
- 不要恢复左侧“新媒体运营 / 舆情公关”场景切换器，登录页已经负责选择板块。
- 不要删除这些新媒体功能入口：`pipeline`、`media-transcribe`、`cover`、`files`。
- 不要删除这些运营功能入口：`dashboard`、`kanban`、`products`、`customers`、`monitoring`、`operations`、`doc-editor`、`sop-engine`。
- 不要把构建产物提交到 Git。
- 不要修改 `.env`、密钥、服务器路径。

## 当前必须保留的功能点

- 登录页选择板块后，只进入对应板块。
- 新媒体运营板块必须看到：
  - 发布流水线
  - 媒体转写
  - 封面引擎
  - 个人库
  - 标题模板库
  - LRC/SRT/VTT 导出
  - 素材库智能标签筛选
  - AI 检测率面板
- 舆情公关/策略运营板块必须看到：
  - 工作看板中的运营日历
  - 任务看板三视图：看板、日历、表格
  - 产品、客户、运营、排班管理
  - 在线文档和飞书绑定
  - SOP 引擎

## UI 方向

- 新媒体运营：不要再做黑色夜间风格，改成“晨间运营台”：暖白、纸面、琥珀、青绿、轻阴影、清晰工作流。
- 舆情公关/策略运营：保持干净白色管理台，强调任务、客户、排班、SOP 和复盘。
- 不要使用大面积紫色渐变。
- 不要只做视觉，不补入口。用户看不到入口就等于功能不存在。

## 每次提交前必须验证

```powershell
git -C D:\git\neirong-yunying status -sb
Set-Location D:\git\neirong-yunying\wechat-mp-rpa-ui
npm run build
```

如果改了后端：

```powershell
node D:\git\neirong-yunying\backend\server.mjs --check
```

实际应使用：

```powershell
node --check D:\git\neirong-yunying\backend\server.mjs
```

## 服务器同步标准

新服务器以 Git 为唯一来源。服务器发布前必须确认：

```powershell
git -C C:\repo log -1 --oneline
```

然后构建到 Nginx 实际目录：

```powershell
Set-Location C:\repo\wechat-mp-rpa-ui
& "C:\Program Files\nodejs\npm.cmd" install
& "C:\Program Files\nodejs\node.exe" .\node_modules\vite\bin\vite.js build --outDir C:\nginx-srv\html --emptyOutDir
```

## 协作规则

- UI AI 每次改动前先说明改哪些文件。
- UI AI 每次改动后必须给出构建结果和 Git 提交号。
- 如果发现功能缺失，先查历史 Git，不要重新造同名功能。
- 如果要改飞书、AI、登录、部署，先和总协调口径同步。
