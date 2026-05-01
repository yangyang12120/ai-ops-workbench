# 新服务器上线运行手册

**日期**：2026-05-01  
**项目**：内容运营工作台 / wechat-mp-rpa  
**Git 仓库**：`git@github.com:yangyang12120/neirong-yunying.git`  
**当前应上线版本**：`502b21940cac4c2d89bce5c030ec1445420f1edb`

这份文档给新服务器使用，目标是保证线上运行的是 Git 最新版，而不是旧服务器遗留产物。

## 1. 最新功能是否已推送

已确认本地 `HEAD` 与 GitHub `origin/master` 一致：

```powershell
git -C D:\git\neirong-yunying rev-parse HEAD
git -C D:\git\neirong-yunying ls-remote origin master
```

两边都应该是：

```text
502b21940cac4c2d89bce5c030ec1445420f1edb
```

最近已推送功能如下：

| 提交 | 时间 | 功能 |
|---|---|---|
| `6365687` | 2026-04-30 | 新媒体视频/音频批量转 LRC，后端新增 `/api/v1/media/lrc` |
| `1661780` | 2026-04-30 | 工作看板暴露 `LRC 转写` 入口 |
| `80a043a` | 2026-05-01 | 登录页按板块选择，新媒体运营与舆情公关分离 |
| `bb9ecff` | 2026-05-01 | 新媒体轻量工具包：内容日历、短视频脚本模板、发布检查清单 |
| `c3f5778` | 2026-05-01 | LRC 增加 SRT/VTT 导出，素材库增加标签筛选，新增标题模板库 |
| `88c07da` | 2026-05-01 | 舆情公关/运营管理首页新增运营日历 |
| `502b219` | 2026-05-01 | 任务看板新增 `看板 / 日历 / 表格` 三视图 |

如果新服务器网站还是旧版本，优先怀疑：

- 新服务器没有拉到 `502b219`。
- 前端构建目录不是线上 Nginx 指向的目录。
- 后端运行文件不是从 Git 仓库同步过去的新版 `server.mjs`。
- Cloudflare/CDN 或浏览器缓存仍在命中旧静态资源。

## 2. 推荐目录

如果新服务器还没有固定目录，建议沿用旧服务器结构，减少脚本改动：

| 用途 | 推荐路径 |
|---|---|
| Git 工作副本 | `D:\www\shared` |
| 前端源码 | `D:\www\shared\wechat-mp-rpa-ui` |
| 后端源码 | `D:\www\shared\backend` |
| 前端线上 dist | `D:\www\wechat-mp-rpa\frontend\dist` |
| 后端运行目录 | `D:\www\wechat-mp-rpa\backend` |
| 后端环境变量 | `D:\www\wechat-mp-rpa\.env` |
| 前端发布脚本 | `D:\www\wechat-mp-rpa\deploy\frontend\publish-frontend.cmd` |
| 后端重启脚本 | `D:\www\wechat-mp-rpa\deploy\backend\restart-private-api.cmd` |

如果新服务器路径不同，必须同步修改：

- `wechat-mp-rpa-ui\vite.config.js` 里的 `build.outDir`
- `backend\sync-backend-to-runtime.ps1` 的 `RuntimeBackendDir`
- Nginx 静态根目录 `root` 或 `alias`
- 发布脚本里的 `RepoDir`、`AppSubDir`、`NpmExe`、`GitExe`

## 3. 首次部署

### 3.1 拉取 Git

```powershell
git clone git@github.com:yangyang12120/neirong-yunying.git D:\www\shared
git -C D:\www\shared checkout master
git -C D:\www\shared pull --ff-only origin master
```

检查版本：

```powershell
git -C D:\www\shared log -1 --oneline
git -C D:\www\shared rev-parse HEAD
```

必须看到：

```text
502b219 Add task board multi-view modes
502b21940cac4c2d89bce5c030ec1445420f1edb
```

### 3.2 安装前端依赖并构建

如果已有 `publish-frontend.cmd`，优先使用脚本：

```powershell
D:\www\wechat-mp-rpa\deploy\frontend\publish-frontend.cmd
```

如果新服务器还没有发布脚本，用手工版：

```powershell
cd D:\www\shared\wechat-mp-rpa-ui
npm install
npm run build
```

构建后检查：

```powershell
Get-ChildItem D:\www\wechat-mp-rpa\frontend\dist
Get-ChildItem D:\www\wechat-mp-rpa\frontend\dist\assets | Sort-Object LastWriteTime -Descending | Select-Object -First 10 Name,LastWriteTime
```

`dist` 里必须有：

- `index.html`
- `login.html`
- `assets\*.js`
- `assets\*.css`

### 3.3 同步后端运行文件

优先使用仓库里的同步脚本：

```powershell
powershell -ExecutionPolicy Bypass -File D:\www\shared\backend\sync-backend-to-runtime.ps1
```

如果新服务器后端运行目录不是 `D:\www\wechat-mp-rpa\backend`：

```powershell
powershell -ExecutionPolicy Bypass -File D:\www\shared\backend\sync-backend-to-runtime.ps1 -RuntimeBackendDir "你的后端运行目录"
```

手工版：

```powershell
New-Item -ItemType Directory -Force -Path D:\www\wechat-mp-rpa\backend
Copy-Item D:\www\shared\backend\server.mjs D:\www\wechat-mp-rpa\backend\server.mjs -Force
Copy-Item D:\www\shared\backend\browser.mjs D:\www\wechat-mp-rpa\backend\browser.mjs -Force
node --check D:\www\wechat-mp-rpa\backend\server.mjs
```

### 3.4 配置后端环境变量

在运行目录上级创建或更新：

```text
D:\www\wechat-mp-rpa\.env
```

至少包含：

```env
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-5.4
OPENAI_AUDIO_MODEL=whisper-1
OPENAI_API_KEY=填真实密钥
```

如果要支持视频转音频再生成 LRC，需要安装 ffmpeg，并配置：

```env
FFMPEG_PATH=D:\tools\ffmpeg\bin\ffmpeg.exe
```

如果服务器已把 `ffmpeg.exe` 加入系统 `PATH`，`FFMPEG_PATH` 可以不填。

不要把 `.env` 提交到 Git。

### 3.5 重启后端

优先使用旧项目脚本：

```powershell
D:\www\wechat-mp-rpa\deploy\backend\restart-private-api.cmd
```

如果新服务器没有这个脚本，需要确认 Node 进程管理方式。常见方式：

```powershell
pm2 restart wechat-mp-rpa
```

或：

```powershell
pm2 start D:\www\wechat-mp-rpa\backend\server.mjs --name wechat-mp-rpa
```

关键点：后端实际运行入口必须是：

```text
D:\www\wechat-mp-rpa\backend\server.mjs
```

不能继续跑旧目录、旧 `server.mjs`、旧端口。

## 4. Nginx / 静态资源配置

Nginx 静态根必须指向最新构建目录：

```nginx
root D:/www/wechat-mp-rpa/frontend/dist;
```

SPA 回退示例：

```nginx
location / {
    try_files $uri $uri/ /index.html;
}

location = /login.html {
    try_files /login.html =404;
}

location /api/ {
    proxy_pass http://127.0.0.1:3088;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

如果其他电脑白屏，重点检查 `/assets/` 的跨域响应头：

```nginx
location /assets/ {
    root D:/www/wechat-mp-rpa/frontend/dist;
    add_header Access-Control-Allow-Origin "*" always;
    add_header Cross-Origin-Resource-Policy "cross-origin" always;
}
```

如果 Cloudflare 注入 `beacon.min.js` 被 CSP 拦截，这通常不是白屏主因。要消除控制台噪音，可以在 CSP 放行：

```text
https://static.cloudflareinsights.com
```

或者关闭 Cloudflare Web Analytics 注入。

## 5. 上线后验收清单

### 5.1 后端接口

```powershell
Invoke-WebRequest http://127.0.0.1:3088/api/state -UseBasicParsing
```

公网检查：

```powershell
Invoke-WebRequest https://www.xiaoyingying.top/api/state -UseBasicParsing
```

如果本机 `127.0.0.1:3088` 正常但公网 502，说明 Nginx 反代没有指到正确后端。

### 5.2 前端资源

打开：

```text
https://www.xiaoyingying.top/login.html
```

必须能看到登录前板块选择：

- 新媒体运营
- 舆情公关

登录后不应该还能在左上角随意切换大板块；系统应锁定登录时选择的板块。

### 5.3 新媒体运营验收

选择 `新媒体运营` 登录后检查：

- 工作看板有 `LRC 转写` 入口。
- 发布流水线里有 `视频/音频转 LRC` 批量队列。
- 单个音频/视频可以生成 LRC。
- 已生成结果可以导出 `LRC / SRT / VTT`。
- 有 `内容日历`、`短视频脚本模板`、`发布检查清单`、`标题模板库`。
- 素材库可以按图片、视频、音频、字幕、文档、表格、飞书导入等标签筛选。

### 5.4 舆情公关 / 运营管理验收

选择 `舆情公关` 登录后检查：

- 首页出现 `运营日历`。
- 运营日历能展示客户跟进、试用到期、运营阻塞、排班缺口、策略复盘等事项。
- 任务看板顶部有 `看板 / 日历 / 表格` 三种视图。
- 表格视图可修改负责人和状态。
- 日历视图能按最近 7 天排布任务。

## 6. 以后每次更新的标准流程

新服务器以后只按 Git 发布，不再靠手工复制旧文件：

```powershell
git -C D:\www\shared pull --ff-only origin master
powershell -ExecutionPolicy Bypass -File D:\www\shared\backend\sync-backend-to-runtime.ps1
D:\www\wechat-mp-rpa\deploy\frontend\publish-frontend.cmd
D:\www\wechat-mp-rpa\deploy\backend\restart-private-api.cmd
```

发布后必须验证：

```powershell
git -C D:\www\shared log -1 --oneline
Invoke-WebRequest http://127.0.0.1:3088/api/state -UseBasicParsing
```

再访问公网：

```text
https://www.xiaoyingying.top/login.html
```

## 7. 常见错误定位

| 现象 | 高概率原因 | 处理 |
|---|---|---|
| 网站还是旧版本 | 新服务器没拉最新 Git 或 Nginx 指向旧 dist | 检查 `git log -1` 和 Nginx `root` |
| 登录页网络错误 | `/api/state` 或 `/api/auth/login` 502 | 查后端是否启动，查 Nginx `/api/` 反代 |
| 其他电脑白屏 | 静态资源 CORS/CSP 或 CDN 缓存 | 按 `/assets/` 头配置修复，清 Cloudflare 缓存 |
| LRC 功能看不到 | 前端没发布到线上 dist | 运行 `publish-frontend.cmd` |
| 视频转 LRC 失败 | ffmpeg 未安装或路径未配置 | 安装 ffmpeg，配置 `FFMPEG_PATH` |
| AI 失败 | `.env` 缺失或模型/密钥不对 | 检查 `OPENAI_BASE_URL`、`OPENAI_MODEL=gpt-5.4`、`OPENAI_API_KEY` |
| 后端功能没更新 | Git 源码更新了，但运行目录仍是旧 `server.mjs` | 执行 `sync-backend-to-runtime.ps1` 后重启 |

## 8. 给其他 AI / 运维的规则

- 前端只改 `wechat-mp-rpa-ui/`。
- 后端只改 `backend/server.mjs` 和 `backend/browser.mjs`。
- 报告和交接文档放 `task-reports/`。
- 所有可上线代码必须先提交并推到 Git。
- 新服务器只从 Git 拉取，不从聊天记录、旧共享盘、旧 dist 手工拼文件。
- 前端发布后要确认线上 `dist/index.html` 和 `dist/login.html` 是最新构建产物。
- 后端发布后要确认运行入口是新同步的 `D:\www\wechat-mp-rpa\backend\server.mjs`。

当前本地工作区有两个无关临时文件删除：

```text
D commit-msg.txt
D wechat-mp-rpa-ui/commit-msg.txt
```

它们不是本次部署内容，不要因为这两个文件阻塞新服务器上线。
