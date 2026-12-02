# 双场景 AI 运营协同工作台（Public Sanitized Showcase）

> 本仓库为开源脱敏展示版，完整保留了项目自 **2026-04** 起持续迭代的 **240+ 次真实提交时间线**，并在全量历史中彻底清除了服务器 IP、密钥令牌、个人实盘交易数据与构建产物。

---

## 一、项目解决什么问题

围绕日常高频的「新媒体内容生产」与「舆情公关协同运营」两类业务场景，通过 AI 编程工具（Claude Code / Codex）独立设计、开发、部署并持续迭代的一套全栈 Web 工作台：

- **新媒体运营工作台（`investment` 场景）**
  - 工作看板、公众号检索与文章抓取、选题策划台、AI 成文与封面生图流水线
  - 音视频转写、Markdown 一键公众号富文本排版（13 类结构块启发式识别）
  - AI 通道后端隔离（文本主通道、备用通道、图片通道独立配置，前端不可覆盖）
- **舆情公关运营工作台（`operation` 场景）**
  - 任务看板、客户与产品报价管理、周排班矩阵与规则预警（含启发式 AI 调班修复建议）
  - 文档库、SOP 流程引擎、档案库 AI 摘要持久化、飞书文档同步框架
- **辅助子项目：交易复盘工具链（`projects/fupan-trading-review/`）**
  - Python 多编码 CSV 清洗与统计看板脚本（`tools/import_historical_trades.py`、`tools/build_dashboard.py`）与 Docker Compose 静态服务编排（个人实盘数据与截图已从历史中彻底移除）

---

## 二、技术架构

```text
Browser (Vue 3 + Vite + Pinia + Tailwind)
   │  Cloudflare Pages（GitHub 自动构建）
   ▼
Cloudflare Worker (cloudflare/api-proxy-worker.js)
   │  API 统一反代 + 源站故障回退
   ▼
Node.js / Express Backend (backend/server.mjs)
   ├── 多场景状态管理与鉴权（Cookie Session + ASCII Header 安全校验）
   ├── 独立大模型 API 通道（文本 / 备用 / 封面生图 / SSE 流式输出）
   ├── 飞书开放平台文档同步模块（Token 缓存与 401 自动刷新）
   └── 可选扩展：Temporal + PostgreSQL 工作流拆分与人工确认闸门
```

---

## 三、AI 协作工程规范与真实排错记录

相比“把需求整包丢给 AI”，本项目在持续迭代中沉淀了一套可复用的 **AI 工程协作与验证规范**：

- **持久化上下文防漂移**：通过 [`PROJECT_CONTEXT.md`](./PROJECT_CONTEXT.md) 与 [`docs/plans/`](./docs/plans/) 替代超长对话历史，避免上下文压缩导致的逻辑遗忘。
- **高频经验沉淀为 Skill**：通过 [`skills/`](./skills/) 将 UI 规范、代理排错、部署校验等重复模式固化，新任务开工先读对应 Skill。
- **提交前强制验证闸门**：
  ```powershell
  # 前端构建检查
  cd wechat-mp-rpa-ui && npm run build

  # 后端语法检查
  node --check backend/server.mjs

  # Git 状态核对
  git status -sb
  ```
- **真实生产排错与复盘文档（[`task-reports/`](./task-reports/)）**：
  - [公网白屏与静态资源 CORS / 强缓存分层排查](./task-reports/public-white-screen-cors-fix-20260430.md)
  - [Cloudflare Worker API 代理源站与登录循环排查（规避 1003 错误）](./task-reports/cloudflare-worker-api-proxy-fix-20260519.md)
  - [文件页交互反馈升级与异常 Token 触发 `ByteString` 请求头防护](./task-reports/2026-05-21-files-view-selection-feedback.md)
  - [排班规则预警与启发式 AI 修复建议](./task-reports/2026-05-24-schedule-ai-repair-pill.md)

---

## 四、本地快速启动（脱敏配置）

### 1. 配置后端环境变量
```bash
cp backend/.env.example backend/.env
# 在 backend/.env 中填入你自己的本地测试密码和 OpenAI 兼容 API Key
```

### 2. 启动后端服务
```bash
cd backend
npm install
node --check server.mjs
node server.mjs
```

### 3. 启动前端开发 / 构建
```bash
cd wechat-mp-rpa-ui
npm install
npm run dev    # 本地开发
npm run build  # 生产构建验证
```

---

## 五、安全与脱敏说明

- 所有运行凭据（后台口令、大模型 API Key、飞书 App 凭据、Cloudflare 令牌等）均仅通过环境变量读取，**严禁写入代码或提交至 Git**。
- 仓库历史在公开前已执行全量对象扫描与脱敏，确认不包含真实公网 IP、个人密钥或个人实盘交易数据。
