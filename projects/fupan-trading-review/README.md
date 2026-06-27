# 交易复盘知识库

这是商品期货复盘知识库，用来沉淀每日交易记录、规则演化和后续统计。

## 目录

- `daily-reviews/`：每日复盘记录，包含成交整理、问题总结、规则沉淀。
- `weekly-reviews/`：周复盘记录，汇总阶段性问题、规则变化和下周执行清单。
- `rules/`：交易系统规则，重点记录级别、失效、止盈、暂停和过滤条件。
- `templates/`：每日提交和复盘模板。
- `data/`：结构化数据，包含成交明细、成交计划表和规则沉淀表，后续可用于统计。
- `assets/`：每日截图归档。

## 核心结构化表

- `data/trades-*.csv`：实际成交流水。
- `data/trade-plans.csv`：成交计划表，记录计划、执行和复盘结论。
- `data/rule-log.csv`：规则沉淀表，记录规则来源、触发条件、执行动作和案例。
- `data/equity-snapshots.csv`：资金快照表，记录静态权益、动态权益、可用资金、保证金、浮盈和平盈。
- `data/historical-trades.csv`：历史成交明细导入后的 UTF-8 结构表。
- `data/historical-summary.json`：历史成交统计和 AI 复盘摘要，供网页端“历史成交”页签使用。

## 当前系统假设

日线定方向，60 分钟定结构，15 分钟找位置，5 分钟只做触发。系统核心不是预测行情，而是用固定规则过滤差机会、控制亏损、保留有效盈利。

## 复盘边界

本知识库只做交易复盘、行为审计和规则沉淀，不构成投资建议，也不输出具体买卖指令。

## 本地复盘工具

复盘工具入口：

```text
dashboard/index.html
```

刷新看板数据：

```powershell
powershell -ExecutionPolicy Bypass -File E:\fupanjihua\tools\build-dashboard.ps1
```

或使用跨平台脚本：

```bash
python tools/build_dashboard.py --root .
```

导入桌面历史成交明细：

```powershell
python E:\fupanjihua\tools\import_historical_trades.py --root E:\fupanjihua --source C:\Users\Administrator\Desktop\成交明细.CSV
python E:\fupanjihua\tools\build_dashboard.py --root E:\fupanjihua
```

## Docker 运行

当前环境默认使用本机已有的轻量镜像提供静态服务：

```bash
docker compose up --build
```

打开：

```text
http://127.0.0.1:8765/dashboard/index.html
```

如果镜像里有 Python，容器启动时会自动根据 `data/`、`daily-reviews/`、`assets/` 生成 `dashboard/data.js`。当前轻量镜像没有 Python 时，会直接服务已经生成好的 `dashboard/data.js`。

如果容器运行期间新增了复盘文件，且容器镜像带 Python，执行一次：

```bash
docker compose exec review-dashboard python tools/build_dashboard.py --root /app
```

如果要使用标准 Python 镜像自动构建和服务，网络能拉取镜像时可运行：

```bash
docker compose -f docker-compose.python.yml up --build
```

## 周复盘

- `weekly-reviews/2026-06-22_to_2026-06-25.md`：2026-06-22 至 2026-06-25 周复盘，包含鸡蛋计划内止盈与连续试错、PTA 跨日空单盈利平仓、沥青跳空/锁仓/重启交易、玉米试错平手后空仓等待和规则沉淀。
