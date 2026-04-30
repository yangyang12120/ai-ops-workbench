# 公网白屏修复说明：静态资源 CORS / CSP / 发布一致性

## 现象
其他电脑访问 `https://www.xiaoyingying.top/login.html` 时白屏，控制台出现：

- `CORS Missing Allow Origin`，资源路径多为 `/assets/*.js`、`/assets/*.css`
- `此文档不允许使用模块来源的 URI: http://xiaoyingying.top/assets/...`
- `Content-Security-Policy` 阻止 Cloudflare Insights beacon

## 已确认根因

1. `login.html` 之前引用的是旧构建资源，公网 `dist` 和本机最新构建不一致。
2. `/assets/*` 响应没有 `Access-Control-Allow-Origin`，当用户从 `www`、裸域、http/https 混合入口打开时，Vite 的 `type="module" crossorigin` 会触发严格 CORS 校验，导致模块脚本被浏览器拦截并白屏。
3. `/assets/*` 响应头含 `Cache-Control: public, max-age=2592000, immutable`，说明大概率由 Nginx 直接服务静态资源，而不是 Express 后端；所以只改 `server.mjs` 不能完全解决线上 assets 头。
4. Cloudflare beacon 被 CSP 拦截是噪音项，不是 Vue 白屏主因。但如果要消除控制台警告，需要在 CSP 放行 `https://static.cloudflareinsights.com` 或关闭 Cloudflare Web Analytics 注入。

## 本地已完成

- Git 提交：`541d050 Fix public asset CORS handling`
- 修改文件：`backend/server.mjs`
- 已增加后端兜底：
  - 页面入口规范到 `https://www.xiaoyingying.top`
  - `/assets`、`/uploads`、`/generated` 等静态资源带 CORS 头
  - HTML 设置 `Cache-Control: no-cache, max-age=0, must-revalidate`
- 已重新构建并覆盖公网 dist，当前公网 `login.html` 已引用最新资源：
  - `/assets/login-DG_ZLZOu.js`
  - `/assets/vendor-BqDftKP8.js`
  - `/assets/vue-core-DGA8vvBH.js`

## 服务器必须执行

### 1. 拉 Git 并同步后端

```powershell
git -C D:\www\shared pull --ff-only origin master
powershell -ExecutionPolicy Bypass -File D:\www\shared\backend\sync-backend-to-runtime.ps1
D:\www\wechat-mp-rpa\deploy\backend\restart-private-api.cmd
```

### 2. Nginx 给静态资源加 CORS 头

在服务 `xiaoyingying.top / www.xiaoyingying.top` 的 Nginx server 配置里，给 `/assets/` 静态 location 增加：

```nginx
location /assets/ {
    root D:/www/wechat-mp-rpa/frontend/dist;
    add_header Access-Control-Allow-Origin "*" always;
    add_header Access-Control-Allow-Methods "GET, HEAD, OPTIONS" always;
    add_header Access-Control-Allow-Headers "Origin, Range, Content-Type, Accept" always;
    add_header Cross-Origin-Resource-Policy "cross-origin" always;
    add_header Cache-Control "public, max-age=2592000, immutable" always;
    try_files $uri =404;
}
```

如果原来不是 `root`，而是 `alias`，写法应类似：

```nginx
location /assets/ {
    alias D:/www/wechat-mp-rpa/frontend/dist/assets/;
    add_header Access-Control-Allow-Origin "*" always;
    add_header Access-Control-Allow-Methods "GET, HEAD, OPTIONS" always;
    add_header Access-Control-Allow-Headers "Origin, Range, Content-Type, Accept" always;
    add_header Cross-Origin-Resource-Policy "cross-origin" always;
    add_header Cache-Control "public, max-age=2592000, immutable" always;
    try_files $uri =404;
}
```

### 3. HTML 不要强缓存

给 HTML 页面 location 或 server 默认规则加：

```nginx
location = /login.html {
    root D:/www/wechat-mp-rpa/frontend/dist;
    add_header Cache-Control "no-cache, max-age=0, must-revalidate" always;
    try_files /login.html =404;
}

location = /index.html {
    root D:/www/wechat-mp-rpa/frontend/dist;
    add_header Cache-Control "no-cache, max-age=0, must-revalidate" always;
    try_files /index.html =404;
}
```

### 4. 可选：修 CSP 的 Cloudflare beacon 警告

如果继续使用 Cloudflare Insights，把 CSP 的 `script-src` 改为包含：

```nginx
https://static.cloudflareinsights.com
```

例如：

```nginx
add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https: blob:; font-src 'self' data: https:; connect-src 'self' https://www.xiaoyingying.top https://xiaoyingying.top https://mp.xiaoyingying.top wss://www.xiaoyingying.top wss://mp.xiaoyingying.top; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'; frame-src 'self'; media-src 'self' blob:; worker-src 'self' blob:; upgrade-insecure-requests" always;
```

如果不需要 Cloudflare Insights，关闭 Cloudflare 的 Web Analytics/Beacon 注入更干净。

### 5. 重载 Nginx

```powershell
nginx -t
nginx -s reload
```

如果 Nginx 是 PM2 管理，按服务器现有方式重启/重载 Nginx。

## 验收命令

```powershell
Invoke-WebRequest https://www.xiaoyingying.top/login.html -UseBasicParsing -Headers @{ 'Cache-Control'='no-cache' }
Invoke-WebRequest https://www.xiaoyingying.top/assets/login-DG_ZLZOu.js -Method Head -UseBasicParsing -Headers @{ Origin='https://xiaoyingying.top' }
```

第二条响应头必须看到：

```text
Access-Control-Allow-Origin: *
```

或者：

```text
Access-Control-Allow-Origin: https://xiaoyingying.top
```

看到这个以后，其他电脑白屏问题才算真正闭环。
