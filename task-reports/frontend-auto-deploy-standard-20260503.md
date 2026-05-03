# 前端自动发布标准方案

日期：2026-05-03
适用项目：`neirong-yunying / wechat-mp-rpa-ui`
目标：只要代码 push 到 GitHub `master`，网站前端自动更新，服务器不再手工构建前端。

## 当前问题

现在反复出现“Git 已更新、本地 dist 已更新、网页还是旧版本”，根因通常是：

1. 服务器上有多个目录：源码目录、构建输出目录、Nginx 站点目录、旧共享盘目录。
2. 运维 AI 可能在 A 目录构建，但 Nginx 实际指向 B 目录。
3. 手工执行 `git pull / npm run build / copy dist` 容易漏步骤。
4. 浏览器或 CDN 缓存会掩盖真实发布状态。

因此必须把“构建发布”从服务器人工动作中移走。

## 推荐方案 A：GitHub Actions 构建，自动发布 dist 到服务器

这是当前最适合的方案。服务器只负责：

1. 运行后端 API。
2. 用 Nginx/IIS/静态服务托管一个固定前端目录。
3. 提供一个 SSH 账号给 GitHub Actions 上传构建产物。

GitHub 负责：

1. 监听 `master` 分支 push。
2. 在 GitHub runner 上执行 `npm ci` 和 Vite build。
3. 只上传构建后的 `dist` 到服务器固定目录。
4. 发布后自动校验公网 HTML 是否加载最新 hash。

### 服务器只需要准备一次

服务器端固定目录建议：

```text
D:\www\wechat-mp-rpa\frontend\dist
D:\www\wechat-mp-rpa\frontend\dist_backups
D:\deploy-inbox
```

Nginx/IIS 只能指向：

```text
D:\www\wechat-mp-rpa\frontend\dist
```

不要再指向：

```text
D:\www\shared
D:\www\shared\wechat-mp-rpa-ui
D:\www\shared\wechat-mp-rpa-sync
任意旧 dist_backups 目录
```

服务器需要开启 OpenSSH Server，给 GitHub Actions 一个专用部署账号，例如：

```text
deploy
```

这个账号只需要写入：

```text
D:\www\wechat-mp-rpa\frontend
D:\deploy-inbox
```

不需要数据库权限，不需要后端源码权限。

### GitHub Secrets

在 GitHub 仓库：

```text
Settings -> Secrets and variables -> Actions -> New repository secret
```

添加：

```text
DEPLOY_HOST=服务器公网 IP 或域名
DEPLOY_PORT=22
DEPLOY_USER=deploy
DEPLOY_SSH_KEY=deploy 用户私钥
DEPLOY_TARGET_DIR=D:\www\wechat-mp-rpa\frontend\dist
DEPLOY_BACKUP_DIR=D:\www\wechat-mp-rpa\frontend\dist_backups
DEPLOY_INBOX_DIR=D:\deploy-inbox
PUBLIC_SITE_URL=https://www.xiaoyingying.top/
```

注意：`DEPLOY_SSH_KEY` 是 GitHub Actions 用来连服务器的私钥，不是服务器拉 GitHub 的私钥。

## GitHub Actions 工作流建议

文件位置：

```text
.github/workflows/deploy-frontend.yml
```

推荐逻辑：

```yaml
name: Deploy Frontend

on:
  push:
    branches: [master]
    paths:
      - "wechat-mp-rpa-ui/**"
      - ".github/workflows/deploy-frontend.yml"
  workflow_dispatch:

concurrency:
  group: frontend-production
  cancel-in-progress: true

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: "20"
          cache: "npm"
          cache-dependency-path: "wechat-mp-rpa-ui/package-lock.json"

      - name: Install dependencies
        working-directory: wechat-mp-rpa-ui
        run: npm ci

      - name: Build frontend
        working-directory: wechat-mp-rpa-ui
        run: npm run build -- --outDir dist --emptyOutDir

      - name: Pack dist
        run: tar -czf frontend-dist.tgz -C wechat-mp-rpa-ui/dist .

      - name: Upload artifact
        uses: actions/upload-artifact@v4
        with:
          name: frontend-dist
          path: frontend-dist.tgz
          retention-days: 7
```

部署到 Windows 服务器的 SSH/SCP 部分，建议服务器 AI 按实际 SSH 环境补齐。补齐前，至少先启用上面的 build job，让每次 push 都能自动证明“代码能构建”。

## 更推荐的升级方案 B：Cloudflare Pages 托管前端

如果想彻底避免服务器目录问题，最佳方案是：

1. 前端部署到 Cloudflare Pages。
2. 后端 API 仍运行在服务器。
3. 域名：
   - `www.xiaoyingying.top` -> Cloudflare Pages 前端
   - `api.xiaoyingying.top` -> 服务器后端 API

优点：

1. GitHub push 后 Cloudflare 自动构建发布。
2. 服务器完全不碰前端 dist。
3. 自动 CDN、回滚、构建记录都在 Cloudflare。

代价：

1. 后端要允许前端域名跨域访问。
2. 如果登录依赖 cookie，需要配置 `SameSite=None; Secure` 或改 token 鉴权。
3. `/api/*` 需要改成 `https://api.xiaoyingying.top/api/*` 或做 Cloudflare Worker 反代。

如果后续愿意调整 API 域名，这是长期最省心的方案。

## 临时方案 C：服务器 webhook 自动拉取构建

这个方案最容易做，但不推荐作为最终方案。

流程：

1. GitHub push 后请求服务器 webhook。
2. 服务器执行 `git pull && npm ci && npm run build`。
3. 构建完成后刷新站点目录。

缺点：

1. 服务器仍然承担构建。
2. Node/npm 环境坏了网站就不能发布。
3. 目录指错的问题仍可能存在。

只适合短期过渡。

## 验收标准

每次发布后必须验证：

```powershell
$html = Invoke-WebRequest -Uri "https://www.xiaoyingying.top/?t=$(Get-Date -Format yyyyMMddHHmmss)" -UseBasicParsing
$html.Content
```

公网 HTML 里必须出现本次构建产生的入口文件，例如：

```text
assets/main-xxxx.js
```

并且该文件必须能访问：

```powershell
Invoke-WebRequest -Uri "https://www.xiaoyingying.top/assets/main-xxxx.js" -UseBasicParsing
```

如果本地 dist 是 `main-A.js`，公网是 `main-B.js`，说明发布失败或站点目录错误。

## 所有 AI 必须遵守

1. 前端源码只改：

```text
wechat-mp-rpa-ui/src
```

2. 不要手工改公网 dist 里的 JS/CSS。
3. 不要把 `.env`、API Key、SSH Key 提交到 Git。
4. 每次前端功能完成后必须：

```powershell
cd wechat-mp-rpa-ui
npm run build
git add <changed files>
git commit -m "<message>"
git push origin master
```

5. 服务器 AI 不再“猜目录”。只认一个前端站点目录：

```text
D:\www\wechat-mp-rpa\frontend\dist
```

6. 如果网页没变化，第一步不是重写代码，而是检查公网 HTML 的 `assets/main-*.js` hash。

