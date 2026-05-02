# 服务器运维统一发布规范

日期：2026-05-02  
项目：内容运营工作台 / neirong-yunying  
域名：www.xiaoyingying.top  
Git 仓库：git@github.com:yangyang12120/neirong-yunying.git

这份文档是给服务器端两个运维 AI 共同执行的唯一口径。以后不要再按各自报告里的旧命令、旧目录、旧构建习惯发布。

## 1. 当前结论

服务器网页端跟不上改动的主要原因不是前端代码没做，而是服务器部署链路停在旧版本或构建到了错误目录。

当前 GitHub `origin/master` 最新版本是：

```text
aed036d Restore media ops lightweight tools
```

两份服务器报告都显示线上仍停在：

```text
c52c438 Harden scene selection during app bootstrap
```

这说明服务器至少缺少最新提交 `aed036d`，所以网页端看不到这些功能是正常结果：

- 新媒体 `媒体转写` 的 LRC / SRT / VTT 批量导出。
- `个人库` 的智能标签筛选与文件行标签。
- `发布流水线` 的标题模板库。

## 2. 两个运维报告的差异

| 项目 | deployment-report.md | deploy-report.md | 结论 |
|---|---|---|---|
| Git 目录 | `C:\repo` | `/c/repo` | 本质是同一个目录，不是问题 |
| 前端发布目录 | `C:\nginx-srv\html` | `/c/nginx-srv/html` | 本质是同一个目录，应统一写作 `C:\nginx-srv\html` |
| 前端构建方式 | `npm run build` | 直接调用 `node ./node_modules/vite/bin/vite.js build` | 必须统一，避免 npm/Git Bash 环境差异 |
| 构建输出 | 依赖 `vite.config.js` | 声称本地改过 `outDir` 但未提交 | 高风险，不能依赖未提交本地改动 |
| 后端运行 | `node C:\repo\backend\server.mjs` | 同样是手动 node 进程 | 可以统一为直接从 `C:\repo\backend\server.mjs` 启动 |
| Nginx 管理 | 只列 PID | 说 PM2 管理 nginx | 不影响前端更新，关键是 Nginx root 必须指向 `C:\nginx-srv\html` |
| 当前版本 | `c52c438` | `c52c438` | 明确落后 GitHub 最新 |
| 本地未提交改动 | 未提 | 提到 `vite.config.js` 和 `server.mjs` 有本地未提交改动 | 不正常，必须消除本地-only 改动 |

## 3. 统一原则

1. GitHub `origin/master` 是唯一代码源。
2. 服务器不允许靠聊天记录、旧共享盘、旧 dist、手工复制文件上线。
3. 服务器不允许保留未提交的 `vite.config.js` 或 `server.mjs` 本地补丁。
4. 前端构建必须显式输出到 Nginx 目录：`C:\nginx-srv\html`。
5. 后端必须运行当前 Git 里的：`C:\repo\backend\server.mjs`。
6. 每次发布必须留下四个证据：Git commit、构建产物时间、关键功能文案、API 健康检查。

## 4. 标准发布命令

以下命令用 PowerShell 执行。

### 4.1 拉取最新代码

```powershell
$ErrorActionPreference = "Stop"

git -C C:\repo fetch origin master
git -C C:\repo status -sb
git -C C:\repo pull --ff-only origin master

git -C C:\repo log -1 --oneline
git -C C:\repo rev-parse HEAD
git -C C:\repo rev-parse origin/master
```

当前必须看到：

```text
aed036d Restore media ops lightweight tools
```

如果不是 `aed036d` 或更新版本，不允许继续发布。

### 4.2 检查不能有本地改动

```powershell
git -C C:\repo status --porcelain
```

要求输出为空。

如果有本地改动：

- 不要直接覆盖。
- 不要带着本地改动构建。
- 先说明文件名和原因。
- 需要保留的改动必须提交到 Git。
- 不需要保留的旧本地补丁必须清理后再发布。

### 4.3 构建前端到 Nginx 目录

不要依赖 `vite.config.js` 的本地未提交 `outDir`。统一用命令行指定输出目录：

```powershell
Set-Location C:\repo\wechat-mp-rpa-ui

& "C:\Program Files\nodejs\npm.cmd" install
& "C:\Program Files\nodejs\node.exe" .\node_modules\vite\bin\vite.js build --outDir C:\nginx-srv\html --emptyOutDir
```

构建后检查：

```powershell
Get-ChildItem C:\nginx-srv\html | Select-Object Name,LastWriteTime
Get-ChildItem C:\nginx-srv\html\assets | Sort-Object LastWriteTime -Descending | Select-Object -First 12 Name,LastWriteTime,Length
```

必须看到新的：

- `index.html`
- `login.html`
- `assets\main-*.js`
- `assets\PipelineView-*.js`
- `assets\MediaTranscriber-*.js`
- `assets\FilesView-*.js`

### 4.4 验证前端关键功能已经进入构建包

```powershell
Select-String C:\nginx-srv\html\assets\PipelineView-*.js -Pattern "标题模板库","去做 LRC"
Select-String C:\nginx-srv\html\assets\MediaTranscriber-*.js -Pattern "全部 SRT","全部 VTT","Batch LRC Studio"
Select-String C:\nginx-srv\html\assets\FilesView-*.js -Pattern "全部标签","飞书导入","字幕"
```

如果这些关键字搜不到，说明构建产物不是最新版，不允许说“已发布”。

### 4.5 重启后端

只停止运行 `C:\repo\backend\server.mjs` 的 Node 进程，不要误杀其他 Node 程序。

```powershell
New-Item -ItemType Directory -Force -Path C:\repo\logs | Out-Null

$backendProcesses = Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -like "*C:\repo\backend\server.mjs*" }

foreach ($proc in $backendProcesses) {
  Stop-Process -Id $proc.ProcessId -Force
}

Start-Sleep -Seconds 1

Start-Process `
  -FilePath "C:\Program Files\nodejs\node.exe" `
  -ArgumentList "C:\repo\backend\server.mjs" `
  -WorkingDirectory "C:\repo\backend" `
  -WindowStyle Hidden `
  -RedirectStandardOutput "C:\repo\logs\backend.out.log" `
  -RedirectStandardError "C:\repo\logs\backend.err.log"
```

### 4.6 验证后端

```powershell
Invoke-WebRequest http://127.0.0.1:3088/api/state -UseBasicParsing
Invoke-WebRequest https://www.xiaoyingying.top/api/state -UseBasicParsing
```

如果本机 `127.0.0.1:3088` 正常但公网失败，问题在 Nginx `/api/` 反代或 Cloudflare，不在代码。

## 5. Nginx 必须确认的配置

Nginx 静态根目录必须是：

```nginx
root C:/nginx-srv/html;
```

建议配置：

```nginx
location / {
    try_files $uri $uri/ /index.html;
}

location = /login.html {
    try_files /login.html =404;
    add_header Cache-Control "no-cache, no-store, must-revalidate" always;
}

location = /index.html {
    try_files /index.html =404;
    add_header Cache-Control "no-cache, no-store, must-revalidate" always;
}

location /assets/ {
    root C:/nginx-srv/html;
    expires 1y;
    add_header Cache-Control "public, immutable" always;
    add_header Access-Control-Allow-Origin "*" always;
    add_header Cross-Origin-Resource-Policy "cross-origin" always;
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

如果 Cloudflare 缓存了旧 `index.html` 或 `login.html`，即使服务器构建成功，浏览器也可能继续加载旧 JS。发布后应清 Cloudflare 缓存，至少清：

- `https://www.xiaoyingying.top/`
- `https://www.xiaoyingying.top/index.html`
- `https://www.xiaoyingying.top/login.html`
- `https://www.xiaoyingying.top/assets/*`

## 6. 当前版本应有的功能验收

选择新媒体运营登录后，必须看到：

- 左侧有 `工作看板`、`发布流水线`、`媒体转写`、`封面引擎`、`个人库`。
- `媒体转写` 页面标题是 `视频 / 音频转 LRC`。
- `媒体转写` 支持多文件队列。
- 转写完成后有单个 `LRC / SRT / VTT` 按钮。
- 页面有批量导出 `全部 LRC / 全部 SRT / 全部 VTT`。
- `发布流水线` 有 `标题模板库`。
- `个人库` 有 `全部标签`，并能看到 `图片 / 视频 / 音频 / 字幕 / 文档 / 表格 / 飞书导入 / 封面 / 素材` 等标签。

选择舆情公关登录后，必须看到：

- 左侧不再显示新媒体/舆情大板块切换器。
- 左侧有 `工作看板`、`运营日历`、`任务看板`、`产品管理`、`客户管理`、`舆情监测`、`运营工作`、`在线文档`、`SOP 引擎`、`培训文档库`。
- `运营日历` 能打开。
- `任务看板` 有 `看板 / 日历 / 表格` 三种视图。

## 7. 两个运维 AI 的分工规则

### AI A：发布执行

只负责执行：

1. 拉取 Git。
2. 确认无本地改动。
3. 构建前端到 `C:\nginx-srv\html`。
4. 重启后端。
5. 输出构建产物和进程状态。

AI A 不允许修改源码，不允许改 `vite.config.js`，不允许手工复制旧 dist。

### AI B：验收复核

只负责复核：

1. `git log -1 --oneline` 是否为最新。
2. `C:\nginx-srv\html` 是否为刚构建产物。
3. JS 包里是否能搜到关键功能文案。
4. `/api/state` 是否正常。
5. 浏览器页面是否真的能看到功能。

AI B 不允许在未同步 Git 的情况下直接改服务器文件。

## 8. 不允许再出现的做法

- 不允许服务器停在 `c52c438` 却说“已发布最新功能”。
- 不允许靠未提交的 `vite.config.js` 改 `outDir`。
- 不允许一个 AI 用 `D:\www\...`，另一个 AI 用 `C:\nginx-srv\html`，但没有说明 Nginx 到底指向哪里。
- 不允许构建完成后不检查 JS 包关键字。
- 不允许只重启后端，不发布前端，然后说 UI 应该更新。
- 不允许只发布前端，不确认 Cloudflare 缓存，然后说浏览器应该更新。

## 9. 给用户回报时必须包含

每次发布完成，运维 AI 必须回报以下内容：

```text
Git HEAD: <commit>
Frontend output: C:\nginx-srv\html
Index/Login time: <LastWriteTime>
Main assets: <main-*.js>, <PipelineView-*.js>, <MediaTranscriber-*.js>, <FilesView-*.js>
Keyword check:
  标题模板库: pass/fail
  全部 SRT / 全部 VTT: pass/fail
  全部标签 / 飞书导入 / 字幕: pass/fail
Backend API: http://127.0.0.1:3088/api/state pass/fail
Public API: https://www.xiaoyingying.top/api/state pass/fail
Cloudflare cache: purged/not purged
```

只有这些都通过，才算网站真正上线。
