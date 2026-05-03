# Cloudflare Pages 长期部署指南

日期：2026-05-03

目标：前端由 Cloudflare Pages 自动构建发布，服务器只负责后端 API、飞书登录态、文件存储和 AI 环境变量。以后所有 AI 和运维人员都按这份流程执行，避免“Git 已更新但公网还是旧页面”的问题。

## 结论

最终架构：

```text
GitHub master
  -> Cloudflare Pages 自动构建 wechat-mp-rpa-ui
  -> www.xiaoyingying.top 承载最新前端
  -> Cloudflare Worker 代理 /api /files /storage /logs
  -> api.xiaoyingying.top 访问服务器后端
  -> backend/server.mjs 处理动态能力
```

服务器不再构建前端，不再复制 dist，不再维护 www 静态目录。

## 官方依据

- Cloudflare Workers 推荐用 Wrangler 配置文件作为 Worker 配置来源；`wrangler.toml` / `wrangler.jsonc` 可以声明入口、环境变量和路由。
- Cloudflare Worker route 的 `*` 后缀会匹配该路径下所有子路径，因此 `www.xiaoyingying.top/api/*` 可覆盖现有前端里的 `/api/...` 请求。
- Cloudflare Pages 支持连接 Git 仓库自动构建，Vite 项目使用 `npm run build`，输出目录为 `dist`。
- Cloudflare Pages 支持给项目绑定自定义域名，例如 `www.xiaoyingying.top`。

参考：

- [Cloudflare Workers Wrangler configuration](https://developers.cloudflare.com/workers/wrangler/configuration/)
- [Cloudflare Workers routes](https://developers.cloudflare.com/workers/configuration/routing/routes/)
- [Cloudflare Pages custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/)
- [Vite static deployment on Cloudflare Pages](https://vite.dev/guide/static-deploy.html)

## 一次性部署清单

### 1. 创建 Cloudflare Pages 项目

Cloudflare Dashboard：

```text
Workers & Pages -> Create application -> Pages -> Connect to Git
```

选择仓库：

```text
yangyang12120/neirong-yunying
```

Pages 项目配置：

```text
Project name: neirong-yunying
Production branch: master
Root directory: wechat-mp-rpa-ui
Build command: npm run build
Build output directory: dist
Node version: 20
```

不要在 Pages 里配置 `OPENAI_API_KEY`。前端不应该持有后端密钥。

当前建议不要配置 `VITE_API_BASE_URL`，因为 Worker 会保持同域 `/api/*` 代理，前端无需大改。

### 2. 创建后端 API 域名

Cloudflare DNS 添加：

```text
Type: A
Name: api
Content: <服务器公网 IP>
Proxy status: DNS only
```

如果服务器另有稳定域名，也可以用：

```text
Type: CNAME
Name: api
Target: <服务器域名>
Proxy status: DNS only
```

服务器侧只需要保证：

```text
https://api.xiaoyingying.top/api/state
```

能访问到 `backend/server.mjs`。

### 3. 创建 API 代理 Worker

本仓库已提供 Worker 文件：

```text
cloudflare/api-proxy-worker.js
cloudflare/wrangler.toml
```

Worker 名称：

```text
api-proxy
```

Worker 环境变量：

```text
BACKEND_ORIGIN=https://api.xiaoyingying.top
```

Worker 路由：

```text
www.xiaoyingying.top/api/*
www.xiaoyingying.top/files/*
www.xiaoyingying.top/storage/*
www.xiaoyingying.top/logs/*
```

如果用 Dashboard 创建 Worker，把 `cloudflare/api-proxy-worker.js` 的内容粘贴进去，并手动添加上述变量和路由。

如果用 Wrangler 发布，需要先在本机或服务器配置：

```powershell
$env:CLOUDFLARE_API_TOKEN = "<Cloudflare API Token>"
$env:CLOUDFLARE_ACCOUNT_ID = "<Cloudflare Account ID>"
```

然后执行：

```powershell
cd D:\git\neirong-yunying\cloudflare
npx wrangler deploy
```

注意：`BACKEND_ORIGIN` 不是密钥，允许保存在 `wrangler.toml`。真正的 `OPENAI_API_KEY`、飞书 token 等只能放服务器 `.env` 或 Cloudflare Secret，不要提交到 Git。

### 4. 绑定前端域名

Pages 项目：

```text
Custom domains -> Set up a domain
```

绑定：

```text
www.xiaoyingying.top
```

绑定后，`www.xiaoyingying.top` 的前端必须由 Cloudflare Pages 承载，不再指向服务器旧 dist。

### 5. 服务器职责收缩

服务器只保留这些职责：

```text
backend/server.mjs
.env
uploads/
workspace/
sessions/
logs/
飞书浏览器登录态目录
```

服务器不再负责：

```text
git pull 前端
npm run build 前端
复制 dist
维护 www.xiaoyingying.top 静态目录
```

服务器 Nginx/IIS 只需要服务：

```text
api.xiaoyingying.top
```

## 验收命令

Windows PowerShell：

```powershell
cd D:\git\neirong-yunying
.\scripts\verify-cloudflare-deploy.ps1
```

Linux/macOS 或 Git Bash：

```bash
# 验证前端是否是 Vite 构建产物
curl -s https://www.xiaoyingying.top/ | grep "main-"

# 验证同域 API 代理
curl -s https://www.xiaoyingying.top/api/state

# 验证后端直连
curl -s https://api.xiaoyingying.top/api/state

# 验证文件代理路由
curl -sI https://www.xiaoyingying.top/files/
```

通过标准：

```text
1. www 首页 HTML 中能看到 assets/main-*.js
2. www.xiaoyingying.top/api/state 返回后端 JSON，不是 Pages 404
3. api.xiaoyingying.top/api/state 可直连后端
4. /files/ 请求进入后端，不再由前端静态站点接管
```

## 常见故障排查

### 公网页面没更新

先看 Cloudflare Pages：

```text
Workers & Pages -> neirong-yunying -> Deployments
```

如果没有新 deployment，说明 GitHub 没触发或 Pages 没连对仓库。

如果 deployment 失败，看 build log。

如果 deployment 成功但网页还是旧版，检查：

```text
www.xiaoyingying.top 是否绑定到了 Pages
Cloudflare 是否还有旧 DNS 指向服务器
浏览器和 Cloudflare 缓存是否未清理
```

### API 404

优先检查 Worker 路由：

```text
www.xiaoyingying.top/api/*
```

然后检查 Worker 变量：

```text
BACKEND_ORIGIN=https://api.xiaoyingying.top
```

最后检查后端直连：

```text
https://api.xiaoyingying.top/api/state
```

### 登录、飞书二维码、文件访问异常

这些能力都属于后端，不属于 Pages。检查顺序：

```text
1. backend/server.mjs 是否运行
2. api.xiaoyingying.top 是否能访问
3. Worker 是否把 /api /files /storage /logs 转发到后端
4. 服务器 .env 是否包含 OPENAI_API_KEY、OPENAI_BASE_URL、OPENAI_MODEL、飞书配置
5. 飞书浏览器登录态目录是否还在
```

## 所有 AI 的协作规则

前端只改：

```text
wechat-mp-rpa-ui/src
wechat-mp-rpa-ui/package.json
wechat-mp-rpa-ui/vite.config.js
```

后端只改：

```text
backend
```

Cloudflare 配置只改：

```text
cloudflare
```

上线规则：

```text
1. 前端改完必须 push 到 GitHub master
2. Cloudflare Pages 自动构建发布
3. 不允许再让服务器手动复制前端 dist 作为长期方案
4. 公网没变化时，先查 Pages deployment，不要先改代码
5. API 不通时，先查 Worker 和 api.xiaoyingying.top，不要先改前端
```

## 回滚

前端回滚：

```text
Workers & Pages -> neirong-yunying -> Deployments -> 选择上一个成功版本 -> Rollback
```

Worker 回滚：

```text
Workers & Pages -> api-proxy -> Deployments -> Rollback
```

紧急兜底：

```text
临时把 www.xiaoyingying.top DNS 指回旧服务器静态站点
```

但这只能作为临时兜底，不应恢复成长期发布方式。
