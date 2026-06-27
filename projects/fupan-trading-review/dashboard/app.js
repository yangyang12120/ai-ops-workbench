(function () {
  const source = window.REVIEW_DATA || {};
  let data = source;
  let lastDataSignature = JSON.stringify({
    generated_at: data.generated_at,
    totals: data.totals,
    quant_state: data.quant_status?.state,
    open_trades: data.quant_status?.open_trades,
  });

  const state = {
    section: "overview",
    date: "all",
    contract: "all",
    tag: "all",
  };

  const deepFallback = {
    title: "交易手法深度复盘",
    thesis: "你现在不是没有交易想法，而是关键位附近的执行边界还不够硬。方向判断经常有依据，但失效、反手、暂停和止盈规则还没有完全固定。",
    verdict: "当前系统还不能判定为稳定盈利系统。历史成交的净亏、盈亏因子和回撤说明：执行成本、反复试错和情绪反手正在吞噬方向判断。下一阶段应保持小仓验证，先把过滤条件和暂停纪律跑稳定。",
    scorecard: {
      total: 54,
      items: [
        { name: "级别一致", score: 16, max: 25, comment: "日线、60分钟、15分钟框架清楚，但容易被5分钟或1分钟反插改变方向。" },
        { name: "失效清晰", score: 12, max: 25, comment: "止损位置经常有，但缺少“哪个周期确认失效”的硬条件。" },
        { name: "止盈执行", score: 14, max: 25, comment: "能看到目标位，但浮盈后保护和分批退出还不稳定。" },
        { name: "暂停纪律", score: 12, max: 25, comment: "同一区域多次失败后仍会继续试，容易演变为情绪交易。" },
      ],
      standard: [
        "80分以上：系统成熟，可以考虑逐步增加样本和仓位。",
        "65-79分：小仓验证，重点修正执行细节。",
        "50-64分：只适合一手训练，先沉淀规则。",
        "50分以下：暂停扩张，优先修复交易流程。",
      ],
    },
    sections: [
      {
        title: "你的核心手法",
        items: [
          "大级别先定方向：大趋势多做支撑多，大趋势空做压力空。",
          "15分钟做入场执行，常用支撑压力、均线、趋势线和突破后的站稳确认。",
          "喜欢在关键位附近做试错，正确时能拿到较顺的结果，但错误时容易连续开仓。",
        ],
      },
      {
        title: "主要优势",
        items: [
          "能围绕同一套逻辑持续复盘，不是随机交易。",
          "对支撑压力和趋势方向有敏感度，能描述自己的开仓依据。",
          "已经开始主动识别情绪冲动、反手错误和周末隔夜风险。",
        ],
      },
      {
        title: "主要问题",
        items: [
          "同一区域失败后暂停不够硬，容易从计划交易变成证明自己。",
          "止损触发后，缺少重新评估冷却期，反手交易容易变成情绪交易。",
          "浮盈保护规则还不稳定，容易让正确单变成保本或小亏。",
          "换品种逻辑需要量化：强弱比较可以做，但不能变成亏损后的补偿行为。",
        ],
      },
      {
        title: "必须增加的过滤条件",
        items: [
          "趋势过滤：日线和60分钟方向一致，才允许做主方向单。",
          "位置过滤：价格必须在明确支撑下方或压力上方稳定至少一根15分钟K线。",
          "失败过滤：同一区域两次失败，今天该区域停止交易。",
          "反手过滤：止损后不能马上反手，必须重新写方向、入场、失效、目标和暂停条件。",
          "波动过滤：区间太大时减仓或放弃，不能用大止损硬扛。",
          "时间过滤：临近收盘、周末、夜盘跳空风险前，必须降低隔夜冲动。",
        ],
      },
      {
        title: "固定四条执行规则",
        items: [
          "级别：每笔单必须写清方向周期、结构周期、入场周期和持仓预期。",
          "失效：必须写成“价格到哪里，哪个周期不能收回，则交易逻辑失效”。",
          "止盈：达到1R后必须推保护；到第一目标位必须减仓或明确继续持有条件。",
          "暂停：同品种同方向连续两次失败，或者同一区域1次止损加1次保本，当天暂停该区域。",
        ],
      },
      {
        title: "下一阶段任务",
        items: [
          "每笔单开仓前只填四项：级别、失效、止盈、暂停。",
          "每天只评估一件事：这笔单是否按计划执行，而不是只看盈亏。",
          "连续收集20个计划样本后，再统计哪类设置最接近稳定盈利。",
        ],
      },
    ],
  };

  const brokenPattern = /�|锟|閿|鈧|浜|鏃|鍛|绛|骞|寮|鍗|涔|鐩|婊|閸|楠|妤|璞|楦|娌|鑷|\?{2,}/;

  function $(id) {
    return document.getElementById(id);
  }

  function arr(value) {
    return Array.isArray(value) ? value : [];
  }

  function num(value, fallback = 0) {
    const n = Number(String(value ?? "").replace(/,/g, ""));
    return Number.isFinite(n) ? n : fallback;
  }

  function avg(values) {
    const usable = values.map((v) => num(v, NaN)).filter((v) => Number.isFinite(v));
    return usable.length ? usable.reduce((a, b) => a + b, 0) / usable.length : 0;
  }

  function sum(values) {
    return values.reduce((total, value) => total + num(value), 0);
  }

  function fmt(value, digits = 2) {
    const n = num(value, NaN);
    if (!Number.isFinite(n)) return "-";
    return n.toLocaleString("zh-CN", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  }

  function fmtInt(value) {
    const n = num(value, NaN);
    if (!Number.isFinite(n)) return "-";
    return n.toLocaleString("zh-CN", { maximumFractionDigits: 0 });
  }

  function clsByValue(value) {
    const n = num(value);
    if (n > 0) return "positive";
    if (n < 0) return "negative";
    return "neutral";
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function looksBroken(value) {
    const text = String(value ?? "");
    return brokenPattern.test(text);
  }

  function cleanText(value, fallback = "-") {
    const text = String(value ?? "").trim();
    if (!text || looksBroken(text)) return fallback;
    return text;
  }

  function contractName(value) {
    const raw = String(value ?? "").trim();
    if (!raw) return "未识别";
    if (/PTA|TA\d/i.test(raw)) return raw.replace(/^TA/i, "PTA");
    if (/鸡蛋|楦/.test(raw)) return raw.replace(/楦.?泲/g, "鸡蛋").replace(/[^0-9A-Za-z\u4e00-\u9fa5]/g, "");
    if (/豆粕|璞/.test(raw)) return raw.replace(/璞.?矔/g, "豆粕").replace(/[^0-9A-Za-z\u4e00-\u9fa5]/g, "");
    if (/沥青|娌/.test(raw)) return raw.replace(/娌.?潚/g, "沥青").replace(/[^0-9A-Za-z\u4e00-\u9fa5]/g, "");
    if (/玉米|鐜/.test(raw)) return raw.replace(/鐜.?背/g, "玉米").replace(/[^0-9A-Za-z\u4e00-\u9fa5]/g, "");
    if (/红枣|AP|CJ/i.test(raw)) return raw;
    return cleanText(raw, raw.replace(/[^0-9A-Za-z]/g, "") || "未识别");
  }

  function directionLabel(value) {
    const raw = String(value ?? "");
    if (/空|卖|鍗/.test(raw)) return "空";
    if (/多|买|涔/.test(raw)) return "多";
    return cleanText(raw, "-");
  }

  function openCloseLabel(value) {
    const raw = String(value ?? "");
    if (/开|寮/.test(raw)) return "开仓";
    if (/平|骞/.test(raw)) return "平仓";
    return cleanText(raw, "-");
  }

  function splitTags(value) {
    return String(value ?? "")
      .split(/[;,，、|]/)
      .map((tag) => cleanText(tag, ""))
      .filter(Boolean);
  }

  function dateOf(item) {
    return cleanText(item.date || item.open_date || item.close_date || item["成交日期"], "");
  }

  function currentTrades() {
    let rows = arr(data.trades);
    if (state.date !== "all") rows = rows.filter((row) => dateOf(row) === state.date);
    if (state.contract !== "all") rows = rows.filter((row) => contractName(row.contract) === state.contract);
    if (state.tag !== "all") rows = rows.filter((row) => splitTags(row.issue_tags).includes(state.tag));
    return rows;
  }

  function currentPlans() {
    let rows = arr(data.plans);
    if (state.date !== "all") rows = rows.filter((row) => row.date === state.date);
    if (state.contract !== "all") rows = rows.filter((row) => contractName(row.contract) === state.contract);
    if (state.tag !== "all") rows = rows.filter((row) => splitTags(row.issue_tags).includes(state.tag));
    return rows;
  }

  function metricCard(label, value, sub, tone = "primary") {
    const color = tone === "red" ? "red" : tone === "green" ? "green" : tone === "amber" ? "yellow" : tone === "cyan" ? "cyan" : "primary";
    return `
      <div class="col-sm-6 col-lg-2">
        <div class="card stat-card">
          <div class="card-body">
            <div class="subheader">${escapeHtml(label)}</div>
            <div class="h2 text-${color}">${escapeHtml(value)}</div>
            <div class="text-secondary small">${escapeHtml(sub || "")}</div>
          </div>
        </div>
      </div>`;
  }

  function table(headers, rows, empty = "暂无数据") {
    if (!rows.length) return `<div class="empty-state">${escapeHtml(empty)}</div>`;
    return `
      <table class="table table-vcenter card-table">
        <thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead>
        <tbody>${rows.join("")}</tbody>
      </table>`;
  }

  function scalePoints(rows, getY, width = 980, height = 240, pad = 26) {
    const values = rows.map(getY).filter((v) => Number.isFinite(v));
    if (!values.length) return null;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max === min ? 1 : max - min;
    return rows.map((row, index) => {
      const x = pad + (rows.length === 1 ? 0 : (index / (rows.length - 1)) * (width - pad * 2));
      const y = height - pad - ((getY(row) - min) / span) * (height - pad * 2);
      return [x, y];
    });
  }

  function pathFromPoints(points) {
    return points.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  }

  function renderLineChart(target, rows, series) {
    if (!rows.length) {
      target.innerHTML = `<div class="chart-empty">暂无资金曲线数据</div>`;
      return;
    }
    const width = 980;
    const height = 250;
    const allValues = rows.flatMap((row) => series.map((item) => num(row[item.key], NaN))).filter(Number.isFinite);
    const min = Math.min(...allValues);
    const max = Math.max(...allValues);
    const grid = [0.25, 0.5, 0.75].map((p) => `<line x1="20" y1="${(height * p).toFixed(1)}" x2="${width - 20}" y2="${(height * p).toFixed(1)}" stroke="#dce2e8" stroke-dasharray="4 5"/>`).join("");
    const paths = series.map((item) => {
      const points = scalePoints(rows, (row) => num(row[item.key], NaN), width, height, 28);
      return points ? `<path d="${pathFromPoints(points)}" fill="none" stroke="${item.color}" stroke-width="3" stroke-linecap="round"/>` : "";
    }).join("");
    const labels = series.map((item) => `<span class="badge" style="background:${item.color};color:#fff">${escapeHtml(item.name)}</span>`).join(" ");
    target.innerHTML = `
      <div class="d-flex justify-content-between align-items-center mb-2">
        <div>${labels}</div>
        <div class="text-secondary small">区间 ${fmt(min)} 至 ${fmt(max)}</div>
      </div>
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="资金曲线">
        ${grid}
        ${paths}
      </svg>`;
  }

  function renderBars(target, items, options = {}) {
    if (!items.length) {
      target.innerHTML = `<div class="chart-empty">${escapeHtml(options.empty || "暂无数据")}</div>`;
      return;
    }
    const width = 980;
    const height = 250;
    const maxAbs = Math.max(...items.map((item) => Math.abs(num(item.value))), 1);
    const gap = 5;
    const barW = Math.max(8, (width - 40 - gap * (items.length - 1)) / items.length);
    const zeroY = height / 2;
    const bars = items.map((item, index) => {
      const value = num(item.value);
      const h = Math.max(2, Math.abs(value) / maxAbs * (height / 2 - 24));
      const x = 20 + index * (barW + gap);
      const y = value >= 0 ? zeroY - h : zeroY;
      const fill = value >= 0 ? "var(--fupan-red)" : "var(--fupan-green)";
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${fill}"><title>${escapeHtml(item.label)} ${fmt(value)}</title></rect>`;
    }).join("");
    target.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(options.label || "柱状图")}">
        <line x1="18" y1="${zeroY}" x2="${width - 18}" y2="${zeroY}" stroke="#cbd5dd"/>
        ${bars}
      </svg>
      <div class="d-flex flex-wrap gap-2 small text-secondary">
        ${items.slice(-8).map((item) => `<span>${escapeHtml(item.label)} <strong class="${clsByValue(item.value)}">${fmt(item.value, 0)}</strong></span>`).join("")}
      </div>`;
  }

  function buildFilters() {
    const dates = [...new Set([...arr(data.trades).map(dateOf), ...arr(data.plans).map((row) => row.date)].filter(Boolean))].sort();
    const contracts = [...new Set([...arr(data.trades).map((row) => contractName(row.contract)), ...arr(data.plans).map((row) => contractName(row.contract))].filter(Boolean))].sort();
    const tags = [...new Set(arr(data.plans).flatMap((row) => splitTags(row.issue_tags)).concat(arr(data.trades).flatMap((row) => splitTags(row.issue_tags))))].sort();
    setOptions($("dateFilter"), [["all", "全部日期"], ...dates.map((date) => [date, date])], state.date);
    setOptions($("contractFilter"), [["all", "全部品种"], ...contracts.map((name) => [name, name])], state.contract);
    setOptions($("tagFilter"), [["all", "全部标签"], ...tags.map((tag) => [tag, tag])], state.tag);
  }

  function setOptions(select, options, value) {
    select.innerHTML = options.map(([val, label]) => `<option value="${escapeHtml(val)}"${val === value ? " selected" : ""}>${escapeHtml(label)}</option>`).join("");
  }

  function renderOverview() {
    const trades = currentTrades();
    const plans = currentPlans();
    const equity = arr(data.equity);
    const latestEquity = equity.at(-1) || {};
    const firstEquity = equity[0] || {};
    const pnl = sum(trades.map((row) => row.realized_pnl));
    const fees = sum(trades.map((row) => row.fee));
    const avgScore = avg(plans.map((row) => row.overall_score));
    const equityChange = num(latestEquity.dynamic_equity) - num(firstEquity.dynamic_equity);
    const quant = data.quant_status || {};

    $("metricGrid").innerHTML = [
      metricCard("动态权益", fmt(latestEquity.dynamic_equity), latestEquity.date || "-", clsByValue(latestEquity.dynamic_equity)),
      metricCard("资金变化", fmt(equityChange), "首条至最新权益", clsByValue(equityChange)),
      metricCard("记录盈亏", fmt(pnl), `手续费 ${fmt(fees)}`, clsByValue(pnl)),
      metricCard("成交记录", fmtInt(trades.length), "当前筛选范围", "cyan"),
      metricCard("综合评分", avgScore ? avgScore.toFixed(1) : "-", "计划表平均分", avgScore >= 65 ? "green" : "amber"),
      metricCard("量化状态", cleanText(quant.state, "UNKNOWN"), `${num(quant.metrics?.pair_count)} 个交易对`, cleanText(quant.state) === "RUNNING" ? "green" : "amber"),
    ].join("");

    renderLineChart($("equityCurve"), equity, [
      { key: "dynamic_equity", name: "动态权益", color: "#206bc4" },
      { key: "available_funds", name: "可用资金", color: "#12b886" },
      { key: "margin", name: "保证金", color: "#f59f00" },
    ]);

    $("equityTable").innerHTML = table(
      ["日期", "动态权益", "可用资金", "保证金", "持仓浮盈", "平仓盈亏", "备注"],
      equity.slice(-8).reverse().map((row) => `
        <tr>
          <td class="nowrap">${escapeHtml(row.date || "-")}</td>
          <td>${fmt(row.dynamic_equity)}</td>
          <td>${fmt(row.available_funds)}</td>
          <td>${fmt(row.margin)}</td>
          <td class="${clsByValue(row.position_pnl)}">${fmt(row.position_pnl)}</td>
          <td class="${clsByValue(row.realized_pnl)}">${fmt(row.realized_pnl)}</td>
          <td>${escapeHtml(cleanText(row.notes, "-"))}</td>
        </tr>`),
    );

    const dailyMap = new Map();
    trades.forEach((row) => dailyMap.set(dateOf(row), (dailyMap.get(dateOf(row)) || 0) + num(row.realized_pnl)));
    renderBars($("dailyPnlChart"), [...dailyMap.entries()].sort().map(([label, value]) => ({ label, value })), { label: "每日盈亏", empty: "暂无每日盈亏" });

    renderScores(plans);
    renderIssueCloud(plans, trades);
    renderContractPerformance(trades);
  }

  function renderScores(plans) {
    const metrics = [
      ["级别", "plan_clarity_score"],
      ["入场", "entry_quality_score"],
      ["风控", "risk_control_score"],
      ["纪律", "execution_discipline_score"],
    ];
    $("scoreBoard").innerHTML = metrics.map(([label, key]) => {
      const value = avg(plans.map((row) => row[key]));
      const width = Math.max(0, Math.min(100, value * 10));
      return `
        <div class="score-row">
          <span class="text-secondary">${label}</span>
          <div class="score-track"><div class="score-fill" style="width:${width}%"></div></div>
          <strong>${value ? value.toFixed(1) : "-"}</strong>
        </div>`;
    }).join("") || `<div class="empty-state">暂无评分数据</div>`;
  }

  function renderIssueCloud(plans, trades) {
    const counts = new Map();
    [...plans, ...trades].flatMap((row) => splitTags(row.issue_tags)).forEach((tag) => counts.set(tag, (counts.get(tag) || 0) + 1));
    const tags = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    $("issueCloud").innerHTML = tags.length
      ? tags.map(([tag, count]) => `<span class="badge bg-blue-lt">${escapeHtml(tag)} ${count}</span>`).join("")
      : `<div class="empty-state">暂无问题标签</div>`;
  }

  function renderContractPerformance(trades) {
    const map = new Map();
    trades.forEach((row) => {
      const name = contractName(row.contract);
      const item = map.get(name) || { name, pnl: 0, count: 0, fees: 0 };
      item.pnl += num(row.realized_pnl);
      item.fees += num(row.fee);
      item.count += 1;
      map.set(name, item);
    });
    const rows = [...map.values()].sort((a, b) => b.pnl - a.pnl);
    $("contractTable").innerHTML = table(
      ["品种", "成交", "平仓盈亏", "手续费"],
      rows.map((row) => `
        <tr>
          <td>${escapeHtml(row.name)}</td>
          <td>${fmtInt(row.count)}</td>
          <td class="${clsByValue(row.pnl)}">${fmt(row.pnl)}</td>
          <td>${fmt(row.fees)}</td>
        </tr>`),
      "暂无品种统计",
    );
  }

  function renderQuant() {
    const quant = data.quant_status || {};
    const metrics = quant.metrics || {};
    const config = quant.config || {};
    const warnings = arr(quant.warnings);
    const errors = arr(quant.errors);
    const events = arr(quant.events);
    const openTradeCount = num(metrics.open_trade_count ?? metrics.open_trades);
    const openOrderCount = num(metrics.open_order_count ?? metrics.open_orders);
    const pairCount = num(metrics.pair_count ?? config.pair_count);

    $("quantStateGrid").innerHTML = [
      metricCard("机器人状态", cleanText(quant.state, "UNKNOWN"), cleanText(quant.last_heartbeat, "无心跳"), cleanText(quant.state) === "RUNNING" ? "green" : "amber"),
      metricCard("每次开仓", `${fmt(config.stake_amount, 0)} USDT`, `杠杆 ${fmt(config.default_leverage || metrics.default_leverage || 3, 0)}x`, "cyan"),
      metricCard("交易周期", cleanText(config.timeframe, "-"), `${fmtInt(pairCount)} 个交易对`, "primary"),
      metricCard("当前持仓", fmtInt(openTradeCount), `订单 ${fmtInt(openOrderCount)}`, openTradeCount ? "amber" : "green"),
      metricCard("最近实盘盈亏", fmt(metrics.closed_profit || 0), "数据库已关闭交易", clsByValue(metrics.closed_profit)),
      metricCard("日志风险", fmtInt(warnings.length + errors.length), `错误 ${errors.length} / 警告 ${warnings.length}`, errors.length ? "red" : warnings.length ? "amber" : "green"),
    ].join("");

    renderQuantTerminal(quant);

    $("pairHeatMap").innerHTML = arr(quant.pair_cards).map((pair) => `
      <div class="col-sm-6 col-xl-3">
        <div class="card pair-card">
          <div class="card-body">
            <div class="d-flex justify-content-between align-items-start">
              <div>
                <div class="fw-bold">${escapeHtml(pair.pair || "-")}</div>
                <div class="text-secondary small">最近记录 ${fmtInt(pair.recent_trades)}</div>
              </div>
              <span class="badge ${pair.status === "持仓中" ? "bg-yellow-lt" : "bg-green-lt"}">${escapeHtml(cleanText(pair.status, "等待"))}</span>
            </div>
            <div class="heat-track"><div class="heat-fill" style="width:${Math.max(4, Math.min(100, num(pair.heat, 0)))}%"></div></div>
            <div class="text-secondary small">${escapeHtml(cleanText(pair.last_seen, "等待行情"))}</div>
          </div>
        </div>
      </div>`).join("") || `<div class="col-12"><div class="empty-state">暂无交易对白名单</div></div>`;

    $("openTradesTable").innerHTML = table(
      ["交易对", "方向", "开仓时间", "开仓价", "金额", "杠杆", "止损"],
      arr(quant.open_trades).map((row) => `
        <tr>
          <td>${escapeHtml(row.pair || "-")}</td>
          <td>${escapeHtml(quantDirection(row))}</td>
          <td>${escapeHtml(cleanText(row.open_date, "-"))}</td>
          <td>${fmt(row.open_rate, 4)}</td>
          <td>${fmt(row.stake_amount)}</td>
          <td>${fmt(row.leverage, 0)}x</td>
          <td>${fmt(row.stop_loss, 4)}</td>
        </tr>`),
      "当前没有实盘持仓",
    );

    $("recentLiveTradesTable").innerHTML = table(
      ["交易对", "方向", "开仓", "平仓", "盈亏", "退出原因"],
      arr(quant.recent_trades).slice(0, 12).map((row) => `
        <tr>
          <td>${escapeHtml(row.pair || "-")}</td>
          <td>${escapeHtml(quantDirection(row))}</td>
          <td>${fmt(row.open_rate, 4)}</td>
          <td>${fmt(row.close_rate, 4)}</td>
          <td class="${clsByValue(row.realized_profit)}">${fmt(row.realized_profit || row.close_profit_abs)}</td>
          <td>${escapeHtml(cleanText(row.exit_reason, "-"))}</td>
        </tr>`),
      "暂无实盘成交",
    );

    renderEventList($("quantEvents"), events, "暂无明显运行事件");
    renderEventList($("quantWarnings"), [...errors, ...warnings], "暂无错误或警告");
  }

  function quantDirection(row) {
    if (row?.direction) return cleanText(row.direction, "-");
    return num(row?.is_short) ? "空" : "多";
  }

  function eventText(item) {
    if (item && typeof item === "object") {
      const time = cleanText(item.time, "");
      const level = cleanText(item.level, "");
      const module = cleanText(item.module, "");
      const message = cleanText(item.message, JSON.stringify(item));
      return [time, level, module, message].filter(Boolean).join(" | ");
    }
    return cleanText(item, String(item ?? ""));
  }

  function orderHealth(quant) {
    const trades = arr(quant.open_trades);
    const orders = arr(quant.open_orders);
    if (!trades.length) return { label: "空仓", tone: "safe", detail: "当前没有实盘持仓，等待下一次信号。" };
    const missing = trades.filter((trade) => !orders.some((order) => order.ft_pair === trade.pair && String(order.ft_order_side || "").includes("stoploss")));
    if (missing.length) {
      return { label: "需检查", tone: "danger", detail: `${missing.map((trade) => trade.pair).join(", ")} 未看到有效止损单。` };
    }
    return { label: "已保护", tone: "safe", detail: `检测到 ${orders.length} 条未完成保护/委托单。` };
  }

  function renderQuantTerminal(quant) {
    const config = quant.config || {};
    const metrics = quant.metrics || {};
    const trades = arr(quant.open_trades);
    const orders = arr(quant.open_orders);
    const recent = arr(quant.recent_trades);
    const health = orderHealth(quant);
    const active = trades[0] || null;
    const last = recent[0] || null;
    const stages = [
      { key: "scan", label: "Scan", active: true },
      { key: "detect", label: "Detect", active: recent.length > 0 || trades.length > 0 },
      { key: "validate", label: "Validate", clean: !arr(quant.errors).length },
      { key: "size", label: "Size", active: num(config.stake_amount) > 0 },
      { key: "fill", label: "Fill", active: trades.length > 0 || recent.some((row) => row.open_date) },
      { key: "protect", label: "Protect", active: health.tone === "safe" && trades.length > 0, danger: health.tone === "danger" },
      { key: "monitor", label: "Monitor", active: cleanText(quant.state) === "RUNNING" },
    ];
    const openRows = trades.length
      ? trades.map((trade) => {
          const entry = num(trade.open_rate);
          const stop = num(trade.stop_loss);
          const riskPct = entry ? Math.abs((entry - stop) / entry) * 100 : 0;
          return `
            <div class="qt-position">
              <div>
                <strong>${escapeHtml(trade.pair || "-")}</strong>
                <span>${escapeHtml(quantDirection(trade))} ${fmt(trade.leverage, 0)}x</span>
              </div>
              <div>
                <span>ENTRY</span><strong>${fmt(trade.open_rate, 4)}</strong>
              </div>
              <div>
                <span>STOP</span><strong>${fmt(trade.stop_loss, 4)}</strong>
              </div>
              <div>
                <span>RISK</span><strong>${fmt(riskPct, 2)}%</strong>
              </div>
              <div>
                <span>TAG</span><strong>${escapeHtml(cleanText(trade.enter_tag, "-"))}</strong>
              </div>
            </div>`;
        }).join("")
      : `<div class="qt-empty">当前空仓，等待 15m 级别信号确认。</div>`;
    $("quantTerminal").innerHTML = `
      <div class="qt-head">
        <div>
          <div class="qt-kicker">LIVE EXECUTION</div>
          <h3>${escapeHtml(cleanText(config.bot_name, "fupan-live"))}</h3>
          <p>${escapeHtml(cleanText(config.exchange, "exchange"))} / ${escapeHtml(cleanText(config.trading_mode, "-"))} / ${escapeHtml(cleanText(config.timeframe, "-"))} / ${fmt(config.stake_amount, 0)} ${escapeHtml(cleanText(config.stake_currency, "USDT"))}</p>
        </div>
        <div class="qt-clock">
          <strong>${escapeHtml(cleanText(quant.state, "UNKNOWN"))}</strong>
          <span>${escapeHtml(cleanText(quant.last_heartbeat || quant.generated_at, "-"))}</span>
        </div>
      </div>
      <div class="qt-grid">
        <div class="qt-panel qt-main">
          <div class="qt-label">POSITION</div>
          ${openRows}
        </div>
        <div class="qt-panel">
          <div class="qt-label">PROTECTION</div>
          <div class="qt-risk ${health.tone === "danger" ? "is-danger" : ""}">
            <strong>${escapeHtml(health.label)}</strong>
            <span>${escapeHtml(health.detail)}</span>
          </div>
          <div class="qt-meta">
            <span>Open orders</span><strong>${fmtInt(orders.length)}</strong>
            <span>Closed PnL</span><strong class="${clsByValue(metrics.closed_profit)}">${fmt(metrics.closed_profit || 0)}</strong>
          </div>
        </div>
        <div class="qt-panel">
          <div class="qt-label">LAST SIGNAL</div>
          <div class="qt-signal">
            <strong>${escapeHtml(last?.pair || "等待")}</strong>
            <span>${escapeHtml(last ? `${quantDirection(last)} / ${cleanText(last.enter_tag, "no-tag")}` : "暂无最近信号")}</span>
            <span>${escapeHtml(cleanText(last?.open_date || "-", "-"))}</span>
          </div>
        </div>
      </div>
      <div class="qt-stages">
        ${stages.map((stage) => `<span class="${stage.danger ? "is-danger" : stage.active || stage.clean ? "is-active" : ""}">${escapeHtml(stage.label)}</span>`).join("")}
      </div>`;
  }

  function renderEventList(target, items, emptyText) {
    target.innerHTML = items.length
      ? `<div class="event-list">${items.slice(-10).reverse().map((item) => `<div class="event-item">${escapeHtml(eventText(item))}</div>`).join("")}</div>`
      : `<div class="empty-state">${escapeHtml(emptyText)}</div>`;
  }

  function renderDeep() {
    const review = data.deep_review && !looksBroken(data.deep_review.title) ? data.deep_review : deepFallback;
    $("deepTitle").textContent = cleanText(review.title, deepFallback.title);
    $("deepThesis").textContent = cleanText(review.thesis, deepFallback.thesis);
    const total = num(review.scorecard?.total || review.total_score || 0);
    $("deepScore").innerHTML = `<div><strong>${total || deepFallback.scorecard.total}</strong><span>系统成熟度评分</span></div>`;

    const cards = [];
    if (review.verdict) {
      cards.push(deepCard("结论", [cleanText(review.verdict, deepFallback.verdict)]));
    }
    arr(review.scorecard?.items).forEach((item) => {
      cards.push(deepCard(`${cleanText(item.name, "评分")} ${fmtInt(item.score)}/${fmtInt(item.max || 25)}`, [cleanText(item.comment, "-")]));
    });
    arr(review.sections || review.method_profile || []).forEach((section) => {
      if (typeof section === "string") {
        cards.push(deepCard("交易手法", [section]));
      } else {
        cards.push(deepCard(cleanText(section.title || section.name, "复盘要点"), arr(section.items || section.points || section.content)));
      }
    });
    [
      ["主要优势", review.strengths],
      ["主要问题", review.weaknesses],
      ["过滤条件", review.filters],
      ["四项规则", review.four_rules],
      ["执行剧本", review.playbook],
      ["案例样本", review.examples],
      ["下一步行动", review.next_actions],
      ["评分标准", review.scorecard?.standard],
    ].forEach(([title, items]) => {
      if (arr(items).length) cards.push(deepCard(title, items));
    });
    if (!cards.length) {
      deepFallback.sections.forEach((section) => cards.push(deepCard(section.title, section.items)));
    }
    $("deepReviewGrid").innerHTML = cards.map((card) => `<div class="col-lg-4 col-md-6">${card}</div>`).join("");
  }

  function deepCard(title, items) {
    const list = arr(items).map((item) => cleanText(item, "")).filter(Boolean);
    return `
      <div class="card deep-card h-100">
        <div class="card-header"><h3 class="card-title">${escapeHtml(title)}</h3></div>
        <div class="card-body">
          ${list.length === 1 ? `<p>${escapeHtml(list[0])}</p>` : `<ul>${list.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`}
        </div>
      </div>`;
  }

  function renderHistory() {
    const history = data.historical_summary || {};
    const metrics = history.metrics || {};
    $("historyMetrics").innerHTML = [
      metricCard("历史净盈亏", fmt(metrics.net_pnl), `${metrics.start_date || "-"} 至 ${metrics.end_date || "-"}`, clsByValue(metrics.net_pnl)),
      metricCard("历史胜率", `${fmt(metrics.win_rate)}%`, `${fmtInt(metrics.wins)} 胜 / ${fmtInt(metrics.losses)} 负`, num(metrics.win_rate) >= 45 ? "green" : "amber"),
      metricCard("盈亏因子", fmt(metrics.profit_factor), "大于1才有正期望基础", num(metrics.profit_factor) >= 1 ? "green" : "red"),
      metricCard("最大回撤", fmt(metrics.max_drawdown?.amount), `${metrics.max_drawdown?.start || "-"} 至 ${metrics.max_drawdown?.end || "-"}`, "red"),
      metricCard("成交条数", fmtInt(metrics.rows), `平仓 ${fmtInt(metrics.closing_rows)}`, "cyan"),
      metricCard("历史手续费", fmt(metrics.fees), "成本控制重点", "amber"),
    ].join("");

    renderBars($("monthlyChart"), arr(history.monthly).map((row) => ({ label: row.key, value: row.net_pnl })), { label: "月度盈亏", empty: "暂无月度统计" });

    const rankRows = [...arr(history.top_contracts).slice(0, 5), ...arr(history.bottom_contracts).slice(0, 5)];
    $("historyContractRank").innerHTML = table(
      ["品种", "平仓", "胜率", "净盈亏"],
      rankRows.map((row) => `
        <tr>
          <td>${escapeHtml(contractName(row.key))}</td>
          <td>${fmtInt(row.closing_rows)}</td>
          <td>${fmt(row.win_rate)}%</td>
          <td class="${clsByValue(row.net_pnl)}">${fmt(row.net_pnl)}</td>
        </tr>`),
      "暂无历史品种统计",
    );

    $("historyRiskDays").innerHTML = table(
      ["日期", "成交", "胜率", "净盈亏"],
      arr(history.worst_days).slice(0, 10).map((row) => `
        <tr>
          <td>${escapeHtml(row.key || "-")}</td>
          <td>${fmtInt(row.rows)}</td>
          <td>${fmt(row.win_rate)}%</td>
          <td class="${clsByValue(row.net_pnl)}">${fmt(row.net_pnl)}</td>
        </tr>`),
      "暂无历史风险日",
    );
  }

  function renderPlans() {
    const rows = currentPlans();
    $("planTable").innerHTML = table(
      ["日期", "品种", "方向", "级别", "入场依据", "失效", "止盈", "暂停", "结果", "盈亏", "评分", "标签"],
      rows.map((row) => `
        <tr>
          <td class="nowrap">${escapeHtml(row.date || "-")}</td>
          <td>${escapeHtml(contractName(row.contract))}</td>
          <td>${escapeHtml(directionLabel(row.direction))}</td>
          <td>${escapeHtml(cleanText(row.planned_level, "-"))}</td>
          <td>${escapeHtml(cleanText(row.entry_trigger || row.setup_type, "-"))}</td>
          <td>${escapeHtml(cleanText(row.invalid_condition, "-"))}</td>
          <td>${escapeHtml(cleanText(row.first_target || row.protect_rule, "-"))}</td>
          <td>${escapeHtml(cleanText(row.pause_rule, "-"))}</td>
          <td>${escapeHtml(cleanText(row.review_result || row.execution_status, "-"))}</td>
          <td class="${clsByValue(row.realized_pnl)}">${fmt(row.realized_pnl)}</td>
          <td>${fmt(row.overall_score, 1)}</td>
          <td>${splitTags(row.issue_tags).map((tag) => `<span class="badge bg-blue-lt me-1">${escapeHtml(tag)}</span>`).join("")}</td>
        </tr>`),
      "暂无交易计划记录",
    );
  }

  function renderRules() {
    const rows = arr(data.rules);
    $("ruleGrid").innerHTML = rows.map((row) => `
      <div class="col-md-6 col-xl-4">
        <div class="card h-100">
          <div class="card-header">
            <div>
              <h3 class="card-title">${escapeHtml(row.rule_id || "")} ${escapeHtml(cleanText(row.rule_name, "规则"))}</h3>
              <div class="card-subtitle">${escapeHtml(cleanText(row.category, "-"))} · ${escapeHtml(cleanText(row.status, "-"))}</div>
            </div>
          </div>
          <div class="card-body">
            <p><strong>触发：</strong>${escapeHtml(cleanText(row.trigger_condition, "-"))}</p>
            <p><strong>动作：</strong>${escapeHtml(cleanText(row.required_action, "-"))}</p>
            <p class="text-secondary"><strong>来源：</strong>${escapeHtml(cleanText(row.source_date, "-"))} ${escapeHtml(cleanText(row.source_case, ""))}</p>
          </div>
        </div>
      </div>`).join("") || `<div class="col-12"><div class="empty-state">暂无规则沉淀</div></div>`;
  }

  function renderReviews() {
    renderTimeline($("reviewList"), arr(data.reviews), "暂无每日复盘");
    renderTimeline($("weeklyList"), arr(data.weekly_reviews), "暂无周复盘");
  }

  function renderTimeline(target, rows, emptyText) {
    if (!rows.length) {
      target.innerHTML = `<div class="empty-state">${escapeHtml(emptyText)}</div>`;
      return;
    }
    target.innerHTML = `<div class="timeline-list">${rows.map((row) => {
      const title = cleanText(row.title, row.id || "复盘记录");
      const summary = cleanText(row.summary || row.conclusion, "打开文件查看完整复盘内容。");
      return `
        <div class="card">
          <div class="card-body">
            <div class="d-flex justify-content-between gap-3">
              <div>
                <h3 class="card-title mb-1">${escapeHtml(title)}</h3>
                <div class="text-secondary small">${escapeHtml(cleanText(row.period_label || row.date, "-"))}</div>
              </div>
              ${row.href ? `<a class="btn btn-outline-primary btn-sm" href="${escapeHtml(row.href)}" target="_blank">打开</a>` : ""}
            </div>
            <p class="mt-3 mb-0">${escapeHtml(summary)}</p>
          </div>
        </div>`;
    }).join("")}</div>`;
  }

  function renderGallery() {
    const rows = arr(data.assets);
    $("assetGallery").innerHTML = rows.map((asset) => {
      const href = cleanText(asset.href || asset.path, "");
      const label = cleanText(asset.label || asset.name, "截图");
      const isImage = /\.(png|jpg|jpeg|webp|gif)$/i.test(href);
      return `
        <div class="col-md-6 col-xl-4">
          <div class="card asset-card h-100">
            ${isImage ? `<img src="${escapeHtml(href)}" alt="${escapeHtml(label)}" loading="lazy">` : ""}
            <div class="card-body">
              <div class="fw-bold">${escapeHtml(label)}</div>
              <div class="text-secondary small">${escapeHtml(cleanText(asset.date || asset.session_id, ""))}</div>
              ${href ? `<a class="btn btn-outline-primary btn-sm mt-3" href="${escapeHtml(href)}" target="_blank">查看原图</a>` : ""}
            </div>
          </div>
        </div>`;
    }).join("") || `<div class="col-12"><div class="empty-state">暂无截图</div></div>`;
  }

  function renderAll() {
    $("generatedAt").textContent = cleanText(data.generated_at, "-");
    renderOverview();
    renderQuant();
    renderDeep();
    renderHistory();
    renderPlans();
    renderRules();
    renderReviews();
    renderGallery();
  }

  function bindEvents() {
    document.querySelectorAll("[data-section]").forEach((button) => {
      button.addEventListener("click", () => {
        const next = button.dataset.section;
        state.section = next;
        document.querySelectorAll("[data-section]").forEach((item) => item.classList.toggle("active", item.dataset.section === next));
        document.querySelectorAll(".dashboard-section").forEach((section) => section.classList.toggle("is-visible", section.id === next));
      });
    });
    $("dateFilter").addEventListener("change", (event) => {
      state.date = event.target.value;
      renderAll();
    });
    $("contractFilter").addEventListener("change", (event) => {
      state.contract = event.target.value;
      renderAll();
    });
    $("tagFilter").addEventListener("change", (event) => {
      state.tag = event.target.value;
      renderAll();
    });
  }

  async function refreshDataIfChanged() {
    try {
      const response = await fetch(`./data.json?ts=${Date.now()}`, { cache: "no-store" });
      if (!response.ok) return;
      const next = await response.json();
      const signature = JSON.stringify({
        generated_at: next.generated_at,
        totals: next.totals,
        quant_state: next.quant_status?.state,
        open_trades: next.quant_status?.open_trades,
        open_orders: next.quant_status?.open_orders,
      });
      if (signature === lastDataSignature) return;
      data = next;
      window.REVIEW_DATA = next;
      lastDataSignature = signature;
      buildFilters();
      renderAll();
    } catch (error) {
      console.warn("Dashboard data refresh failed", error);
    }
  }

  function init() {
    buildFilters();
    bindEvents();
    renderAll();
    setInterval(refreshDataIfChanged, 60000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
