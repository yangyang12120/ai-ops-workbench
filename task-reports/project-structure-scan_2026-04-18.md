# 项目结构扫描报告

**路径：** `D:\www\wechat-mp-rpa`
**扫描时间：** 2026-04-18 18:52 (Asia/Shanghai)

---

## 目录结构

```
wechat-mp-rpa/
├── .git/                    # Git 仓库
├── .gitignore
├── package.json             # 依赖声明
├── package-lock.json
│
├── backend/                 # 后端（Express 服务）
│   ├── .env                 # 环境变量
│   ├── roles.json           # 角色配置
│   └── server.mjs            # 入口文件
│
├── frontend/                # 前端
│   └── dist/
│       └── index.html       # 已构建产物
│
├── cache/                   # 缓存目录（空）
├── reports/                 # 报告目录（空）
├── storage/                 # 存储
│   └── private-web.sqlite    # SQLite 数据库
└── workspace/               # 工作空间
    └── codx/                # CODX 子目录（空）
```

---

## 核心依赖（package.json）

| 依赖 | 版本 |
|------|------|
| express | ^5.2.1 |
| better-sqlite3 | ^12.9.0 |
| cors | ^2.8.6 |
| dotenv | ^17.4.2 |
| mammoth | ^1.12.0 |
| pdf-parse | ^2.4.5 |
| uuid | ^13.0.0 |

---

## 观察备注

- **架构：** Node.js 全栈项目（Express 后端 + 前端静态构建产物）
- **数据库：** 使用 `better-sqlite3` + `private-web.sqlite` 本地文件存储
- **文档处理：** 集成了 mammoth（Word → HTML）和 pdf-parse，可处理 Word/PDF
- **前端状态：** 仅含构建产物 `dist/index.html`，源码目录未纳入版本控制
- **空目录：** `cache/`、`reports/`、`workspace/codx/` 目前为空
- **非空文件：** `backend/roles.json`（角色配置），需关注是否含敏感信息

---

_由 QClaw Cron 自动扫描生成_
