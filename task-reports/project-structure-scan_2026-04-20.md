# wechat-mp-rpa 项目目录结构扫描报告

**扫描时间**: 2026-04-20 19:03 (Asia/Shanghai)
**项目路径**: D:\www\wechat-mp-rpa\

---

## 项目概述

微信公号 RPA (WeChat MP RPA) 项目，基于 Node.js + Express 的前后端分离架构。

---

## 目录结构

```
wechat-mp-rpa/
├── backend/                    # 后端服务 (Express + Node.js)
│   ├── server.mjs              # 后端入口文件
│   ├── .env                    # 环境变量配置
│   ├── roles.json              # 角色配置
│   ├── package.json            # 后端依赖
│   └── node_modules/          # 后端依赖包
│
├── frontend/                   # 前端应用
│   ├── dist/                   # 生产构建输出
│   │   ├── index.html
│   │   ├── login.html
│   │   └── assets/             # JS/CSS 资源
│   ├── dist_backups/           # 构建版本备份 (15个版本)
│   └── dist_backup_20260420_1110/
│
├── deploy/                     # 部署脚本
│   ├── frontend/               # 前端部署脚本
│   │   ├── publish-frontend.cmd
│   │   └── publish-frontend.ps1
│   └── nginx/                  # Nginx 配置
│       └── www.xiaoyingying.top.conf
│
├── workspace/                  # 工作空间
│   └── private-web.sqlite      # SQLite 数据库
│
├── storage/                    # 存储目录
│   ├── generated/              # AI 生成文件
│   │   ├── ai-results/         # AI 结果输出
│   │   ├── audio-workflows/
│   │   └── ui-state/
│   └── uploads/                # 上传文件
│
├── reports/                    # 报告目录
│   └── codx/                   # CODX 相关报告
│       ├── 2026-04-18-sop-upgrade.md
│       ├── 2026-04-20-cloudflared-remote-runbook.md
│       ├── 2026-04-20-final-deployment-plan.md
│       └── 2026-04-20-live-entry-switch.md
│
├── cache/                      # 缓存目录
├── logs/                       # 日志目录
├── 你的文档报告文件夹/         # 中文命名文件夹
│
├── package.json                # 根项目依赖
├── package-lock.json
└── .gitignore
```

---

## 技术栈

### 后端
- **Runtime**: Node.js (ES Modules)
- **Framework**: Express 5.x
- **Database**: SQLite (better-sqlite3)
- **文档处理**: 
  - exceljs (Excel)
  - mammoth (Word → HTML)
  - pdf-parse (PDF)
- **文件上传**: multer
- **其他**: cors, dotenv, uuid

### 前端
- 打包输出到 `dist/` 目录
- 支持登录页面 + 主应用
- 资源已构建并有多版本备份

---

## 部署信息

- **域名**: www.xiaoyingying.top
- **Web Server**: Nginx
- **部署脚本**: PowerShell + CMD

---

## 统计

| 项目 | 数量 |
|------|------|
| 顶层目录 | 10 |
| 后端依赖包 | ~150 |
| 构建备份版本 | 15 |
| 报告文件 | 4 |
| 主要源文件 | 2 (server.mjs, roles.json) |

---

## 备注

- 项目结构简洁，前后端分离
- 后端为单文件服务架构
- 前端构建有多版本备份，便于回滚
- 包含完整的部署脚本和 Nginx 配置
