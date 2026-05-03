# Cloudflare Pages 长期前端发布流程

日期：2026-05-03
目标：前端完全交给 Cloudflare Pages 自动构建发布；服务器只运行后端 API、飞书登录态、文件存储等服务。

## 方案结论

采用：

```text
GitHub master push
  -> Cloudflare Pages 自动构建 wechat-mp-rpa-ui
  -> www.xiaoyingying.top 展示最新前端
  -> Cloudflare Worker 将 /api /files /logs /storage 反代到后端服务器
  -> 服务器只负责 backend/server.mjs 和持久化数据
```

这样以后网页不再依赖服务器手工 `npm run build`，也不会再出现“构建到了 A 目录，但 Nginx 指向 B 目录”的问题。

## 官方依据

Cloudflare Pages 官方支持：

1. GitHub 集成：连接 GitHub 仓库后，每次 push 到分支会自动构建和部署。
2. Vite 项目构建：Build command 使用 `npm run build`，Build output directory 使用 `dist`。
3. 自定义域名：Pages 项目可绑定 `www.xiaoyingying.top`。
4. 环境变量：Pages 可在项目设置中配置 build/runtime 变量。

## 最终架构

```mermaid
flowchart LR
  A["开发/AI 提交代码"] --> B["GitHub master"]
  B --> C["Cloudflare Pages 自动构建"]
  C --> D["www.xiaoyingying.top 静态前端"]
  D --> E["Cloudflare Worker API Proxy"]
  E --> F["api.xiaoyingying.top 或服务器公网后端"]
  F --> G["backend/server.mjs"]
  G --> H["飞书登录态/文件/AI/数据库或本地数据"]
```

## 阶段 1：准备后端 API 域名

建议给后端单独配置：

```text
api.xiaoyingying.top
```

它指向新服务器后端入口，例如：

```text
https://api.xiaoyingying.top
```

后端继续运行：

```text
backend/server.mjs
```

后端监听端口示例：

```text
127.0.0.1:3088
```

服务器 Nginx/IIS 只负责把 `api.xiaoyingying.top` 反代到后端端口。

### 后端必须保留的能力

```text
/api/*
/files/*
/storage/*
/logs/*
飞书二维码/浏览器会话
AI Key .env
上传文件持久化目录
```

注意：Cloudflare Pages 不存储这些动态数据，动态能力全部留在服务器。

## 阶段 2：创建 Cloudflare Pages 项目

在 Cloudflare Dashboard：

```text
Workers & Pages -> Create application -> Pages -> Connect to Git
```

选择 GitHub 仓库：

```text
yangyang12120/neirong-yunying
```

项目设置：

```text
Project name: neirong-yunying
Production branch: master
Root directory: wechat-mp-rpa-ui
Build command: npm run build
Build output directory: dist
Node version: 20
```

如果 Cloudflare Pages 需要环境变量：

```text
Settings -> Variables and Secrets
```

建议先不设置 `VITE_API_BASE_URL`，因为我们用 Worker 保持同域 `/api/*` 代理，减少前端改动。

## 阶段 3：绑定前端域名

Pages 项目部署成功后，先访问：

```text
https://<project-name>.pages.dev
```

确认前端可打开。

然后绑定：

```text
www.xiaoyingying.top
```

Cloudflare Dashboard：

```text
Workers & Pages -> Pages project -> Custom domains -> Set up a domain
```

如果域名已经在 Cloudflare 托管，Cloudflare 会自动创建 DNS 记录。

如果域名不在 Cloudflare 托管，需要在 DNS 服务商添加：

```text
Type: CNAME
Name: www
Target: <project-name>.pages.dev
```

## 阶段 4：配置 Worker API 反代

原因：现有前端大量使用：

```javascript
fetch('/api/...')
fetch('/files/...')
fetch('/storage/...')
fetch('/logs/...')
```

如果前端直接上 Pages，这些路径会打到 Pages 静态站点，导致 API 404。

为了不大规模改前端，使用 Worker 代理这些路径到后端服务器。

Worker 路由：

```text
www.xiaoyingying.top/api/*
www.xiaoyingying.top/files/*
www.xiaoyingying.top/storage/*
www.xiaoyingying.top/logs/*
```

代理目标：

```text
https://api.xiaoyingying.top
```

Worker 代码模板见：

```text
cloudflare/api-proxy-worker.js
```

### Worker 环境变量

```text
BACKEND_ORIGIN=https://api.xiaoyingying.top
```

## 阶段 5：Cookie 与登录

推荐使用 Worker 同域代理后，浏览器仍访问：

```text
https://www.xiaoyingying.top/api/auth/login
```

这样前端与 API 对浏览器来说是同站路径，现有 cookie/session 兼容性最好。

后端如果设置 cookie，建议：

```text
Secure
HttpOnly
SameSite=Lax
Path=/
```

如果未来改成前端直接请求 `api.xiaoyingying.top`，则需要：

```text
SameSite=None; Secure
CORS Allow-Credentials: true
Access-Control-Allow-Origin: https://www.xiaoyingying.top
```

但当前长期方案优先选择 Worker 同域代理，避免跨域。

## 阶段 6：关闭服务器前端发布职责

迁移完成后，服务器不再需要：

```text
git pull 前端
npm run build 前端
复制 dist
维护多个前端 dist 目录
```

服务器只保留：

```text
backend/
.env
workspace/
uploads/
sessions/
logs/
```

Nginx/IIS 不再托管 `www.xiaoyingying.top` 前端静态目录。

服务器只托管：

```text
api.xiaoyingying.top
```

## 阶段 7：验收流程

### 1. 验收 GitHub -> Pages 自动发布

修改任意前端小文案并 push：

```powershell
git push origin master
```

Cloudflare Pages 应自动出现新 deployment。

访问：

```text
https://www.xiaoyingying.top/
```

确认页面变化出现。

### 2. 验收 API 代理

访问：

```text
https://www.xiaoyingying.top/api/state
```

应返回后端 JSON，而不是 Pages 404。

### 3. 验收登录

访问：

```text
https://www.xiaoyingying.top/login.html
```

选择板块登录后，应进入对应板块，不应跳错。

### 4. 验收飞书

在在线文档页面点击飞书绑定：

```text
二维码可返回
登录状态可保存
文档导入仍能调用后端
```

### 5. 验收媒体转写

在新媒体运营板块：

```text
上传音频/视频
逐个排队处理
导出 LRC/SRT/VTT
```

## 回滚方案

Cloudflare Pages 自带历史部署。

回滚路径：

```text
Workers & Pages -> Pages project -> Deployments -> 选择上一个成功版本 -> Rollback
```

不需要登录服务器回滚前端。

如果 API Worker 代理出问题：

1. 临时把 `www.xiaoyingying.top` DNS 指回旧服务器前端。
2. 或在 Cloudflare Worker 中回滚到上一版本。

## 所有 AI 的新协作规则

1. 前端只改仓库：

```text
wechat-mp-rpa-ui/src
```

2. 后端只改：

```text
backend
```

3. 前端上线不再找服务器构建。

4. 只要 push 到 GitHub `master`，Cloudflare Pages 会自动构建发布。

5. 如果公网没变化，先看 Cloudflare Pages deployment，不要先改代码。

6. 如果 API 不通，先看 Worker `/api/*` 代理，不要先改前端。

7. 服务器 AI 的职责从“构建前端”改为：

```text
保证 backend/server.mjs 正常运行
保证 api.xiaoyingying.top 可访问
保证 .env 和持久化数据目录存在
保证飞书浏览器登录态目录不丢
```

## 推荐迁移顺序

```text
1. 保留现有网站不动
2. 创建 Cloudflare Pages 项目
3. 用 pages.dev 地址测试前端静态页面
4. 创建 api.xiaoyingying.top 指向后端
5. 创建 Worker 代理 /api /files /storage /logs
6. 在 pages.dev 或测试子域验证登录/API
7. 绑定 www.xiaoyingying.top 到 Pages
8. 确认公网最新内容自动出现
9. 停止服务器前端构建发布流程
```

