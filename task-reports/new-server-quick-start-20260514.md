# 新服务器快速配置手册

日期：2026-05-14

目标：新服务器只负责后端 API、文件存储、飞书登录态和 AI 环境变量。前端长期由 GitHub `master` 自动触发 Cloudflare Pages 构建，不再让服务器手动复制前端 `dist`。

## 1. 最终架构

```text
GitHub master
  -> Cloudflare Pages 构建 wechat-mp-rpa-ui
  -> www.xiaoyingying.top 提供前端页面
  -> Cloudflare Worker 转发 /api /files /storage /logs
  -> api.xiaoyingying.top 指向新服务器后端
  -> backend/server.mjs 处理动态能力
```

服务器不要再维护 `www.xiaoyingying.top` 的前端静态目录。公网页面没更新时，先查 Cloudflare Pages deployment，不要先改服务器前端文件。

## 2. 新服务器必须准备

- Windows Server 或 Linux 均可，以下命令以 Windows PowerShell 为主。
- Node.js 20 LTS。
- Git。
- Chrome 或 Edge，用于飞书分享页登录态和浏览器会话。
- 可选：PM2 或 NSSM，用于守护 Node 后端进程。
- 可选：FFmpeg，用于视频转音频、音频转写、LRC/SRT/VTT 等媒体能力。

## 3. 推荐目录

```text
D:\www\shared                     Git 工作副本
D:\www\shared\backend             后端源码
D:\www\shared\wechat-mp-rpa-ui    前端源码，仅用于源码同步，不在服务器构建前端
D:\www\wechat-mp-rpa              后端运行根目录
D:\www\wechat-mp-rpa\backend      后端运行入口目录
D:\www\wechat-mp-rpa\.env         后端环境变量
D:\www\wechat-mp-rpa\workspace    运行数据、上传文件、AI 缓存
D:\www\wechat-mp-rpa\sessions     浏览器登录态
D:\www\wechat-mp-rpa\logs         后端日志
```

如果服务器路径不同，可以用自己的路径，但必须保持“Git 源码目录”和“后端运行目录”分开。

## 4. 拉取 Git 最新代码

```powershell
git clone git@github.com:yangyang12120/neirong-yunying.git D:\www\shared
git -C D:\www\shared checkout master
git -C D:\www\shared pull --ff-only origin master
git -C D:\www\shared log -1 --oneline
```

如果服务器没有 GitHub SSH key，也可以临时用 HTTPS：

```powershell
git clone https://github.com/yangyang12120/neirong-yunying.git D:\www\shared
```

## 5. 安装后端依赖

仓库已经提供后端依赖清单：

```text
D:\www\shared\backend\package.json
```

首次部署：

```powershell
cd D:\www\shared\backend
npm install
```

然后把依赖和后端源码同步到运行目录：

```powershell
New-Item -ItemType Directory -Force -Path D:\www\wechat-mp-rpa | Out-Null
Copy-Item D:\www\shared\backend\package.json D:\www\wechat-mp-rpa\package.json -Force
Copy-Item D:\www\shared\backend\package-lock.json D:\www\wechat-mp-rpa\package-lock.json -Force -ErrorAction SilentlyContinue
cd D:\www\wechat-mp-rpa
npm install --omit=dev
```

如果没有生成 `package-lock.json`，也可以只复制 `package.json` 后执行 `npm install --omit=dev`。

## 6. 同步后端运行文件

推荐使用仓库脚本：

```powershell
powershell -ExecutionPolicy Bypass -File D:\www\shared\backend\sync-backend-to-runtime.ps1 `
  -RuntimeBackendDir D:\www\wechat-mp-rpa\backend
```

脚本会复制：

```text
backend/*.mjs
backend/package.json -> D:\www\wechat-mp-rpa\package.json
```

当前仓库后端包含多个运行模块，不要只复制 `server.mjs`。主要模块包括：

```text
article.mjs
gemini-image.mjs
gemini-web.mjs
openai-article.mjs
topic-templates.mjs
wechat-publisher.mjs
```

更稳的做法：

```powershell
New-Item -ItemType Directory -Force -Path D:\www\wechat-mp-rpa\backend | Out-Null
Copy-Item D:\www\shared\backend\*.mjs D:\www\wechat-mp-rpa\backend\ -Force
node --check D:\www\wechat-mp-rpa\backend\server.mjs
```

## 7. 配置 `.env`

创建：

```text
D:\www\wechat-mp-rpa\.env
```

最小配置：

```env
PORT=3088
CANONICAL_PUBLIC_ORIGIN=https://www.xiaoyingying.top
PUBLIC_BASE_URL=https://www.xiaoyingying.top

UI_USERNAME=admin
UI_PASSWORD=请改成强密码

OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-5.4
OPENAI_AUDIO_MODEL=whisper-1
OPENAI_API_KEY=填真实密钥

FEISHU_WEBHOOK_PUBLIC_BASE_URL=https://www.xiaoyingying.top
FEISHU_WEBHOOK_VERIFICATION_TOKEN=填飞书 Verification Token
FEISHU_WEBHOOK_ENCRYPT_KEY=

FEISHU_SHARE_HEADLESS=true
FEISHU_SHARE_BROWSER_CHANNEL=chrome
FEISHU_SHARE_NAV_TIMEOUT_MS=45000
FEISHU_SHARE_FOLDER_MAX_DEPTH=1
FEISHU_SHARE_FOLDER_MAX_ITEMS=12
```

媒体功能可选配置：

```env
FFMPEG_PATH=D:\tools\ffmpeg\bin\ffmpeg.exe
AUDIO_TRANSCRIBE_TIMEOUT_MS=1200000
```

浏览器路径可选配置：

```env
BROWSER_EXECUTABLE_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe
```

不要把 `.env` 提交到 Git。

## 8. 启动后端

临时启动：

```powershell
cd D:\www\wechat-mp-rpa
node backend\server.mjs
```

PM2 启动：

```powershell
npm install -g pm2
pm2 start D:\www\wechat-mp-rpa\backend\server.mjs --name xiaoyingying-api --cwd D:\www\wechat-mp-rpa
pm2 save
```

重启：

```powershell
pm2 restart xiaoyingying-api
```

验收本机后端：

```powershell
Invoke-WebRequest http://127.0.0.1:3088/api/state -UseBasicParsing
```

## 9. 配置 `api.xiaoyingying.top`

Cloudflare DNS：

```text
Type: A
Name: api
Content: 新服务器公网 IP
Proxy status: DNS only
```

服务器反代示例：

```nginx
server {
    listen 443 ssl;
    server_name api.xiaoyingying.top;

    location / {
        proxy_pass http://127.0.0.1:3088;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

如果使用 IIS、宝塔或其他面板，核心目标一样：`https://api.xiaoyingying.top/*` 反代到 `http://127.0.0.1:3088/*`。

## 10. Cloudflare Pages 与 Worker

Pages 项目保持：

```text
Project: neirong-yunying
Production branch: master
Root directory: wechat-mp-rpa-ui
Build command: npm run build
Build output directory: dist
Node version: 20
Custom domain: www.xiaoyingying.top
```

Worker 使用：

```text
cloudflare/api-proxy-worker.js
```

Worker 变量：

```text
BACKEND_ORIGIN=https://api.xiaoyingying.top
```

说明：不要把 Worker 正式配置成 IP 源站，例如 `http://YOUR_SERVER_IP:3088`。Cloudflare Worker 直连 IP 源站可能触发 `error code: 1003`。正式链路应修好 `api.xiaoyingying.top`，让它稳定反代到 `127.0.0.1:3088`。

Worker 路由：

```text
www.xiaoyingying.top/api/*
www.xiaoyingying.top/files/*
www.xiaoyingying.top/storage/*
www.xiaoyingying.top/logs/*
```

## 11. 完整验收

在任意机器执行：

```powershell
cd D:\www\shared
powershell -ExecutionPolicy Bypass -File .\scripts\verify-cloudflare-deploy.ps1
```

也可以手动验收：

```powershell
Invoke-WebRequest https://www.xiaoyingying.top/ -UseBasicParsing
Invoke-WebRequest https://www.xiaoyingying.top/api/state -UseBasicParsing
Invoke-WebRequest https://api.xiaoyingying.top/api/state -UseBasicParsing
Invoke-WebRequest https://www.xiaoyingying.top/files/ -Method Head -UseBasicParsing
```

通过标准：

- `www.xiaoyingying.top` 返回 Cloudflare Pages 的前端页面。
- `www.xiaoyingying.top/api/state` 返回后端 JSON，不是 Pages 404。
- `api.xiaoyingying.top/api/state` 能直连后端。
- 飞书二维码、文件下载、AI 对话都走新服务器后端。

## 12. 每次更新流程

前端更新：

```text
开发机提交并 push 到 GitHub master
Cloudflare Pages 自动构建
服务器不需要构建前端
```

后端更新：

```powershell
git -C D:\www\shared pull --ff-only origin master
Copy-Item D:\www\shared\backend\*.mjs D:\www\wechat-mp-rpa\backend\ -Force
Copy-Item D:\www\shared\backend\package.json D:\www\wechat-mp-rpa\package.json -Force
cd D:\www\wechat-mp-rpa
npm install --omit=dev
node --check backend\server.mjs
pm2 restart xiaoyingying-api
```

## 13. 常见问题

### 网页还是旧版本

先看 Cloudflare Pages deployment 是否成功。不要先改服务器前端目录。

### `/api/state` 404

检查 Worker 路由是否有 `www.xiaoyingying.top/api/*`，以及 `BACKEND_ORIGIN` 是否是 `https://api.xiaoyingying.top`。

如果 `https://api.xiaoyingying.top/api/state` 返回 DNSPod 备案拦截页或 302 到 `dnspod.qcloud.com/static/webblock.html`，不要先改 Worker。先确认源站 Node 服务是否正常：

```powershell
Invoke-WebRequest http://YOUR_SERVER_IP:3088/api/state -UseBasicParsing
```

如果直连 IP 正常，而 `api.xiaoyingying.top` 异常，说明服务器域名 443/反代/备案拦截未修好。需要服务器侧把 `api.xiaoyingying.top` 配成 HTTPS 反代到 `http://127.0.0.1:3088`，并确保访问 `https://api.xiaoyingying.top/api/state` 返回后端 JSON。

### 登录成功后又跳回登录页

常见根因是 `/api/state` 被 Cloudflare、反代或浏览器缓存成 `loggedIn:false`。现象是 `/api/auth/login` 返回 `ok:true` 并下发 `mp_token`，但紧接着访问 `/api/state` 仍然返回未登录。

检查：

```powershell
$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$body = @{ username='admin'; password='change-me-in-env'; sceneId='operation' } | ConvertTo-Json
Invoke-WebRequest https://www.xiaoyingying.top/api/auth/login -Method Post -ContentType 'application/json' -Body $body -WebSession $session -UseBasicParsing
Invoke-WebRequest https://www.xiaoyingying.top/api/state -WebSession $session -UseBasicParsing
```

如果第二条仍是 `loggedIn:false`，检查响应头是否有 `X-Cache: HIT`、`Cache-Control: max-age` 或 `ETag`。认证状态接口必须是：

```text
Cache-Control: no-store, no-cache, max-age=0, must-revalidate, proxy-revalidate
```

处理：

```powershell
git -C D:\www\shared pull --ff-only origin master
powershell -ExecutionPolicy Bypass -File D:\www\shared\backend\sync-backend-to-runtime.ps1 -RuntimeBackendDir D:\www\wechat-mp-rpa\backend
pm2 restart xiaoyingying-api
```

同时重新部署 Cloudflare Worker，确保 `cloudflare/api-proxy-worker.js` 里的 no-store 逻辑生效。

### `api.xiaoyingying.top` 502

检查新服务器后端是否在 `127.0.0.1:3088` 运行，反代是否指向正确端口。

### 后端启动提示 Cannot find package

在 `D:\www\wechat-mp-rpa` 执行：

```powershell
npm install --omit=dev
```

并确认 `package.json` 来自 `D:\www\shared\backend\package.json`。

### 飞书二维码拉取失败

检查 Chrome/Edge 是否安装、`.env` 的浏览器路径是否正确、`sessions\feishu-share-profile` 是否有写权限，以及 Worker 是否转发 `/api/*`。

### AI 提示密钥缺失

检查 `D:\www\wechat-mp-rpa\.env` 是否被后端进程读取，重启后端，并访问 `/api/state` 看 `openaiConfigured` 是否为 `true`。
