# 系统运行状态报告

**生成时间**：2026-04-20 16:29 GMT+8  
**服务器 IP**：192.168.0.26  
**公网入口**：https://www.xiaoyingying.top / https://mp.xiaoyingying.top

---

## 一、进程状态（PM2）

| 进程 | PID | 运行时长 | 重启次数 | 内存 | 状态 |
|---|---|---|---|---|---|
| cloudflared | 11484 | 4h | 0 | 31.9MB | ✅ online |
| nginx | 16696 | 19m | 3 | 8.2MB | ✅ online |
| private-api | 12020 | 7m | 21 | 75.9MB | ✅ online |

### private-api 配置确认

| 项 | 值 |
|---|---|
| script path | `D:\Feishu\QClaw\resources\node\node.exe` |
| script args | `server.mjs` |
| exec cwd | `D:\www\wechat-mp-rpa\backend` |
| 实际入口 | `D:\www\wechat-mp-rpa\backend\server.mjs` ✅ |

---

## 二、Tunnel 状态（Cloudflare）

| 项 | 值 |
|---|---|
| Tunnel 名称 | `wechat` |
| Tunnel ID | `6c3481dc-78d1-4650-8e6a-91659ec822cf` |
| 创建时间 | 2026-04-17 04:52 UTC |
| 当前版本 | **2025.8.1**（⚠️ 已过期，建议升级 2026.3.0） |
| 连接器 ID | `5b0bf0c8-5e47-4ec9-a821-54bbd5f1fe1f` |
| 出口节点 | 1xsjc05, 2xsjc06, 1xsjc08 |
| 出口 IP | YOUR_CLIENT_IP |

### 域名路由

| 域名 | 状态 |
|---|---|
| `www.xiaoyingying.top` | ✅ 已配置路由 → localhost:80 |
| `xiaoyingying.top` | ✅ 已配置路由 → localhost:80 |
| `mp.xiaoyingying.top` | ✅ 已配置路由 → localhost:80 |

---

## 三、烟测结果

| 测试项 | 结果 | 详情 |
|---|---|---|
| 公网首页 `/` | ✅ HTTP 200 | Size: 1101 bytes, text/html |
| index.html 缓存控制 | ✅ `Cache-Control: no-cache, max-age=0, must-revalidate` | 已修复，浏览器不缓存 |
| 公网 `/api/state` | ✅ HTTP 200 | Size: 926 bytes |
| 公网文件上传 | ✅ `{"success":true,"uploadedCount":1}` | win-5.ini 上传成功 |
| 公网文件下载 | ✅ HTTP 200 | win.ini 下载成功，92 bytes |
| mp.xiaoyingying.top | ✅ 正常 | 走同一条 tunnel |

---

## 四、安全状态

### 🔴 严重问题（需立即修复）

#### 1. HTTP 安全响应头全部缺失

| 响应头 | 风险 | 状态 |
|---|---|---|
| `X-Frame-Options` | 点击劫持（iframe 嵌入） | ❌ 缺失 |
| `X-Content-Type-Options` | MIME 嗅探攻击 | ❌ 缺失 |
| `Content-Security-Policy` | XSS 攻击防护 | ❌ 缺失 |
| `Strict-Transport-Security` | 强制 HTTPS | ❌ 缺失 |
| `Referrer-Policy` | URL 泄露控制 | ❌ 缺失 |
| `X-XSS-Protection` | 老浏览器 XSS 过滤 | ❌ 缺失 |

**修复方案**：在 `nginx.conf` 的 `server` 块中添加：

```nginx
add_header X-Frame-Options "SAMEORIGIN" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https://api.openai.com https://generativelanguage.googleapis.com; frame-ancestors 'none'" always;
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
```

#### 2. CORS 完全开放

```js
// backend/server.mjs
app.use(cors({ origin: true, credentials: true }));
```

`origin: true` = 接受任何来源的请求，任何网站可带凭证访问 API。

**修复方案**：改为白名单：
```js
app.use(cors({
  origin: ['https://www.xiaoyingying.top', 'https://xiaoyingying.top', 'https://mp.xiaoyingying.top'],
  credentials: true
}));
```

#### 3. 无 CSRF 保护

- 认证 Cookie：`mp_token`，`HttpOnly; SameSite=Lax`
- `SameSite=Lax` 允许跨站 GET 请求携带 Cookie
- 写操作（`/api/codx/process`、`/api/v1/files/upload`）无 CSRF token 验证

**修复方案**：将 Cookie 改为 `SameSite=Strict`，或在后端为写操作添加 CSRF token 验证。

---

### ⚠️ 中等问题

#### 4. cloudflared 版本过期

当前：2025.8.1 | 最新：2026.3.0  
**修复**：下载新版 cloudflared 替换，PM2 无需重启（PM2 通过进程名引用，替换后下次 `pm2 restart cloudflared` 生效）。

#### 5. API 无效路径返回 HTML

- `/api/debug`、`/.env`、`/admin` 均返回 index.html（200）而非 404 JSON
- 原因：`try_files` 和 Express `app.get(/.*/, ...)` catch-all 兜底返回 HTML

**修复**：移除 Express catch-all 中对未知路径的 HTML 回退，改为返回 404 JSON。

---

### ✅ 良好

- Cookie 有 `HttpOnly` 保护（XSS 无法直接读 token）✅
- 文件上传有 `multer` 大小限制（50MB）✅
- 文件名清理防目录穿越 ✅
- Cloudflare 代理隐藏服务器真实 IP ✅
- Cloudflare WAF 规则待手动配置（限制中国 IP 访问）✅
- 数据目录隔离（my_assets / new_media_ops / public_relations_ops）✅
- PM2 进程管理（重启后自动恢复）✅

---

## 五、待手动完成

1. **Cloudflare WAF 规则**（限制中国 IP 访问）：按 `cloudflare-waf-setup.md` 指南手动在 Cloudflare Dashboard 创建规则
2. **HTTP 安全头**：将上述 nginx 配置追加到 `C:\nginx-srv\conf\nginx.conf` 后执行 `nginx -s reload`
3. **CORS 修复**：修改 `D:\www\wechat-mp-rpa\backend\server.mjs`，重启 PM2
4. **cloudflared 升级**：下载 2026.3.0 替换后 `pm2 restart cloudflared`

---

## 六、架构图

```
用户浏览器
    │
    ▼
Cloudflare Edge（代理/CDN/WAF）
    │
    ├─── www.xiaoyingying.top ──────────────────┐
    ├─── xiaoyingying.top ──────────────────────┤
    └─── mp.xiaoyingying.top ───────────────────┤
                                                │
                                                ▼
                                    cloudflared tunnel
                                    (PID 11484, PM2)
                                    Tunnel ID: 6c3481dc...
                                                │
                                                ▼
                                    nginx (PID 16696, PM2)
                                    端口 80 → 3088
                                    /files/ → D:/data-storage/
                                                │
                                                ▼
                                    private-api (PID 12020, PM2)
                                    D:\www\wechat-mp-rpa\backend\server.mjs
                                    端口 3088
                                    ├── Express 静态: D:\www\wechat-mp-rpa\frontend\dist
                                    ├── 文件存储: D:\data-storage\
                                    └── AI 连接: OpenAI / Gemini Web
```
