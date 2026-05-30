# AI 协作作业手册

这份文档是给所有接手本项目的 AI / 自动化代理看的统一操作说明。

目标只有 3 个：

1. 不再走旧的“共享盘拷文件 + 手工猜路径”方式
2. 让前端、后端、服务器发布三条链路都能按同一规则执行
3. 降低沟通成本，让任何 AI 接手时都知道应该改哪里、怎么验证、怎么上线

---

## 0. 当前覆盖规则（2026-05-30）

如果本文旧路径或旧部署方式与当前仓库冲突，优先执行下面这组规则：

- 仓库根目录一律用 `git rev-parse --show-toplevel` 确认；当前工作副本是 `E:\npm-global\neirong-yunying-sync`。
- 远端是 `git@github.com:yangyang12120/neirong-yunying.git`，主分支是 `master`。
- 新媒体和舆情公关按 `project-scopes.json`、`projects/new-media/README.md`、`projects/pr-ops/README.md` 分开检查、暂存、提交。
- 前端由 Cloudflare Pages 从 GitHub `master` 构建，`wechat-mp-rpa-ui/dist` 不提交。
- 每次任务开始先读 `PROJECT_CONTEXT.md` 和当前板块 README，再选择 1 到 3 个相关 skill。
- 每次任务结束必须完成验证、scope check、commit、push，并判断是否需要更新 project skill 或复盘报告；如果任何一步没做，最终说明必须明确写出原因。

---

## 1. 项目总原则

### 1.1 Git 是源码唯一真相

不要把共享盘、`dist/`、运行目录当成源码真相。

当前应遵守：

- 前端源码真相：Git 仓库里的 `wechat-mp-rpa-ui/`
- 后端源码真相：Git 仓库里的 `backend/`
- 服务器运行目录：只是部署目标，不是长期编辑源

### 1.2 不要手改构建产物

以下目录不是源码，禁止直接当作开发主目录：

- `D:\www\wechat-mp-rpa\frontend\dist`
- `node_modules/`
- 任何发布后的备份目录

### 1.3 本地开发和 Git 提交是两步

当前这套工程里，本地可编辑工作区和 Git 工作副本不是一个目录。

所以每次改完都必须做“镜像回 Git 工作副本”这一步。

---

## 2. 当前目录约定

## 2.1 Git 仓库根目录

- 用 `git rev-parse --show-toplevel` 确认。
- 当前工作副本：`E:\npm-global\neirong-yunying-sync`

## 2.2 前端

### 本地可编辑工作区

- `E:\npm-global\wechat-mp-rpa-ui`

### Git 中的前端源码目录

- `D:\git\neirong-yunying\wechat-mp-rpa-ui`

### 服务器工作副本目录

- `D:\www\shared`

### 服务器构建子目录

- `D:\www\shared\wechat-mp-rpa-ui`

### 前端发布目标目录

- `D:\www\wechat-mp-rpa\frontend\dist`

## 2.3 后端

### 本地运行后端目录

- `D:\www\wechat-mp-rpa\backend`

### Git 中的后端镜像目录

- `D:\git\neirong-yunying\backend`

### 服务器运行后端目录

- `D:\www\wechat-mp-rpa\backend`

### 服务器 Git 拉取后的后端镜像目录

- `D:\www\shared\backend`

## 2.4 部署脚本

### 前端发布脚本

- `D:\www\wechat-mp-rpa\deploy\frontend\publish-frontend.cmd`
- `D:\www\wechat-mp-rpa\deploy\frontend\publish-frontend.ps1`

### 后端同步脚本

- Git 中：
  - `backend\sync-backend-to-runtime.ps1`
- 服务器 pull 后：
  - `D:\www\shared\backend\sync-backend-to-runtime.ps1`

### 后端重启脚本

优先使用服务器现有重启方式。

如果服务器上存在：

- `D:\www\wechat-mp-rpa\deploy\backend\restart-private-api.cmd`

则同步后执行它。

---

## 3. 谁该改哪里

## 3.1 改页面样式、交互、布局、组件

去改前端：

- `E:\npm-global\wechat-mp-rpa-ui\src\...`

常见位置：

- 页面组件：`src/components/...`
- 场景页面：`src/components/scene-operation/...`
- 状态管理：`src/stores/...`
- 请求封装：`src/services/...`

### 改完后必须同步到 Git 工作副本

把改动镜像到：

- `D:\git\neirong-yunying\wechat-mp-rpa-ui\...`

## 3.2 改飞书同步逻辑、文档留存、服务端解析、Webhook、媒体代理

去改后端：

- `D:\www\wechat-mp-rpa\backend\server.mjs`
- `D:\www\wechat-mp-rpa\backend\browser.mjs`

改完后再镜像到 Git：

- `D:\git\neirong-yunying\backend\server.mjs`
- `D:\git\neirong-yunying\backend\browser.mjs`

## 3.3 改部署方式、发布逻辑、服务器同步

看这些目录：

- `D:\www\wechat-mp-rpa\deploy\frontend`
- `D:\git\neirong-yunying\backend`
- `D:\git\neirong-yunying\AI_WORKFLOW.md`
- `D:\git\neirong-yunying\AI_COLLAB_PLAYBOOK.md`

---

## 4. 标准工作流

## 4.1 前端标准工作流

### 第一步：在本地前端工作区开发

编辑：

- `E:\npm-global\wechat-mp-rpa-ui`

### 第二步：本地验证

至少执行：

```powershell
cd E:\npm-global\wechat-mp-rpa-ui
npm run build
```

### 第三步：镜像到 Git 工作副本

把改动同步到：

- `D:\git\neirong-yunying\wechat-mp-rpa-ui`

### 第四步：提交并推送

```powershell
git -C D:\git\neirong-yunying add wechat-mp-rpa-ui
git -C D:\git\neirong-yunying commit -m "你的提交说明"
git -C D:\git\neirong-yunying push origin master
```

### 第五步：服务器发布

服务器执行：

```powershell
git -C D:\www\shared pull --ff-only origin master
D:\www\wechat-mp-rpa\deploy\frontend\publish-frontend.cmd
```

---

## 4.2 后端标准工作流

### 第一步：在本地运行后端目录开发

编辑：

- `D:\www\wechat-mp-rpa\backend\server.mjs`
- `D:\www\wechat-mp-rpa\backend\browser.mjs`

### 第二步：本地验证

至少执行：

```powershell
node --check D:\www\wechat-mp-rpa\backend\server.mjs
```

如果改了浏览器链路，也建议一起检查：

```powershell
node --check D:\www\wechat-mp-rpa\backend\browser.mjs
```

### 第三步：镜像到 Git

复制到：

- `D:\git\neirong-yunying\backend\server.mjs`
- `D:\git\neirong-yunying\backend\browser.mjs`

### 第四步：提交并推送

```powershell
git -C D:\git\neirong-yunying add backend AI_WORKFLOW.md AI_COLLAB_PLAYBOOK.md
git -C D:\git\neirong-yunying commit -m "你的提交说明"
git -C D:\git\neirong-yunying push origin master
```

### 第五步：服务器同步运行目录

服务器执行：

```powershell
git -C D:\www\shared pull --ff-only origin master
powershell -ExecutionPolicy Bypass -File D:\www\shared\backend\sync-backend-to-runtime.ps1
```

### 第六步：重启后端

如果服务器有重启脚本：

```powershell
D:\www\wechat-mp-rpa\deploy\backend\restart-private-api.cmd
```

如果没有，就使用服务器当前既有的后端重启方式。

---

## 5. 当前飞书模块的设计思想

这部分非常重要，后续所有 AI 不要再把飞书同步理解成“只把一个外链放进页面里”。

## 5.1 正确目标

飞书同步不是为了“能打开飞书”，而是为了：

1. 把飞书内容同步到本地系统
2. 在网页中优先显示本地留存内容
3. 即使刷新网页，也能继续从本地内容渲染
4. 只有在必要时，才把飞书原链作为辅助入口

## 5.2 当前目录导入正确模型

对于飞书共享文件夹，不应该只生成一篇“目录摘要长文”。

正确模型是：

- 父文档：保存整个目录概览
- 子目录项：每项都应有本地留存字段

每个目录项理想上应包含：

- `title`
- `href`
- `kind`
- `summary`
- `text`
- `html`
- `fileName`
- `fileUrl`
- `parser`
- `method`
- `linkType`
- `hasLocalContent`
- `error`
- `importedAt`

这样前端点击目录项时，应优先显示本地内容，而不是直接跳飞书。

## 5.3 前端展示原则

飞书目录页要优先做成：

- 目录概览
- 本地留存详情
- 导入状态摘要
- 原链作为辅助按钮

不要再把目录导入结果直接当作原始富文本整页铺出来。

## 5.4 判断这条链是否合格

如果出现下面任意一种情况，说明逻辑还没闭环：

- 刷新页面后内容又空了
- 点击目录项直接跳飞书且网页里没有本地预览
- 每个目录项都显示一样的内容
- 飞书目录项打开是 404
- 页面上只剩一篇“同步长文”，没有结构化条目

---

## 6. 视觉优化原则

后续做网站优化时，不要只做“能显示”。

至少遵守：

1. 页面要有明确层级
   - 头部摘要
   - 结构化清单
   - 详情区
   - 状态区

2. 不要把导入日志当成内容页
   - 同步结果需要产品化呈现
   - 不是把原文生硬输出到编辑器里

3. 原链不是主入口
   - 原链只能做辅助按钮
   - 主入口应是站内本地内容

4. 优先让信息“可读、可筛、可定位”
   - 不是只让它“能打开”

---

## 7. 绝对不要再做的事

以下做法都属于旧方法，后续禁止继续用：

### 7.1 不要把共享盘当源码真相

共享盘、服务器运行目录、`dist/` 都不是源码真相。

### 7.2 不要只改本地工作区不改 Git 工作副本

如果只改：

- `E:\npm-global\wechat-mp-rpa-ui`

但没同步到：

- `D:\git\neirong-yunying\wechat-mp-rpa-ui`

那服务器永远 pull 不到最新代码。

### 7.3 不要直接手改 dist

`dist/` 是构建产物，不是源码。

### 7.4 不要只推前端，忘了后端

只要改到飞书同步逻辑、登录态、解析逻辑、Webhook、媒体代理，就必须同步后端镜像目录：

- `backend/`

### 7.5 不要默认跳飞书原链

目录项点击应该优先走本地留存内容。

原链只能做补充入口。

---

## 8. 每次交付前必须自检

## 前端至少检查

```powershell
cd E:\npm-global\wechat-mp-rpa-ui
npm run build
```

## 后端至少检查

```powershell
node --check D:\www\wechat-mp-rpa\backend\server.mjs
node --check D:\www\wechat-mp-rpa\backend\browser.mjs
```

## Git 至少检查

```powershell
git -C D:\git\neirong-yunying status --short
git -C D:\git\neirong-yunying log -1 --oneline
```

交付时必须能说清楚：

- 改了哪些文件
- 最新提交 hash 是什么
- 服务器要 pull 哪个版本
- 是否需要重启后端

---

## 9. 服务器执行标准命令

## 9.1 前端发布

```powershell
git -C D:\www\shared pull --ff-only origin master
D:\www\wechat-mp-rpa\deploy\frontend\publish-frontend.cmd
```

## 9.2 后端同步

```powershell
git -C D:\www\shared pull --ff-only origin master
powershell -ExecutionPolicy Bypass -File D:\www\shared\backend\sync-backend-to-runtime.ps1
```

## 9.3 后端重启

如果脚本存在：

```powershell
D:\www\wechat-mp-rpa\deploy\backend\restart-private-api.cmd
```

---

## 10. 当前协作建议

后续所有 AI 在开始工作前，先读这 3 份：

1. `AI_COLLAB_PLAYBOOK.md`
2. `AI_WORKFLOW.md`
3. `backend/README.md`

如果三者冲突，以这份手册和当前 Git 目录结构为准。

如果路径结构发生变化，必须同步更新这 3 份文档，不要只改代码不改说明。

---

## 11. 一句话版本

前端在 `wechat-mp-rpa-ui/` 改，后端在本地运行目录改后同步进 `backend/`，一切以 Git 为准，服务器只做 `pull + 发布/同步 + 重启`，飞书目录项必须优先展示本地留存内容，不能再依赖原链现抓。
