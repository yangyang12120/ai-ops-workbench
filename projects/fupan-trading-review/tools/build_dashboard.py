from __future__ import annotations

import argparse
import csv
import json
import os
import re
import sqlite3
from datetime import datetime
from pathlib import Path
from typing import Any


CONCLUSION_HEADINGS = ("当日结论", "今日结论", "复盘结论", "本周结论", "周复盘结论", "结论", "总结")
DATE_RANGE_RE = re.compile(r"(\d{4}-\d{2}-\d{2}).*?(\d{4}-\d{2}-\d{2})")
FREQTRADE_LOG_PATTERN = re.compile(r"^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2},\d{3}) - ([^-]+) - ([A-Z]+) - (.*)$")


def read_csv(path: Path) -> list[dict[str, str]]:
    if not path.exists():
        return []
    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def read_json(path: Path) -> dict[str, Any]:
    if not path.exists():
        return {}
    return json.loads(path.read_text(encoding="utf-8-sig"))


def numeric(value: object, default: float = 0.0) -> float:
    if value is None:
        return default
    text = str(value).strip().replace(",", "")
    if not text:
        return default
    try:
        return float(text)
    except ValueError:
        return default


def safe_query(db_path: Path, sql: str, params: tuple[object, ...] = ()) -> list[dict[str, Any]]:
    if not db_path.exists():
        return []
    try:
        con = sqlite3.connect(db_path)
        con.row_factory = sqlite3.Row
        rows = [dict(row) for row in con.execute(sql, params)]
        con.close()
        return rows
    except sqlite3.Error:
        return []


def parse_freqtrade_log(log_path: Path, limit: int = 140) -> dict[str, Any]:
    if not log_path.exists():
        return {"state": "UNKNOWN", "last_heartbeat": "", "warnings": [], "errors": [], "events": []}

    lines = log_path.read_text(encoding="utf-8", errors="replace").splitlines()[-limit:]
    warnings: list[dict[str, str]] = []
    errors: list[dict[str, str]] = []
    events: list[dict[str, str]] = []
    last_heartbeat = ""
    state = "UNKNOWN"

    for line in lines:
        match = FREQTRADE_LOG_PATTERN.match(line)
        if not match:
            continue
        timestamp, module, level, message = match.groups()
        item = {
            "time": timestamp,
            "level": level,
            "module": module.strip(),
            "message": message.strip(),
        }
        if "Bot heartbeat" in message:
            last_heartbeat = timestamp
            if "state='RUNNING'" in message:
                state = "RUNNING"
        if "Changing state to:" in message:
            state = message.rsplit(":", 1)[-1].strip()
        if level == "WARNING":
            warnings.append(item)
        elif level == "ERROR":
            errors.append(item)
        if (
            level in {"WARNING", "ERROR"}
            or "Changing state to:" in message
            or "Whitelist with" in message
            or "Updating 0 open orders" in message
        ):
            events.append(item)

    return {
        "state": state,
        "last_heartbeat": last_heartbeat,
        "warnings": warnings[-12:],
        "errors": errors[-8:],
        "events": events[-20:],
    }


def build_quant_status(root: Path) -> dict[str, Any]:
    freqtrade_dir = root / "quant-lab" / "freqtrade"
    config_path = freqtrade_dir / "user_data" / "config-live.json"
    db_path = freqtrade_dir / "user_data" / "tradesv3.live.sqlite"
    log_path = freqtrade_dir / "user_data" / "logs" / "fupan-live.log"

    config = read_json(config_path)
    exchange = config.get("exchange", {}) if isinstance(config, dict) else {}
    pairs = exchange.get("pair_whitelist", []) if isinstance(exchange, dict) else []
    log_state = parse_freqtrade_log(log_path)

    open_trades = safe_query(
        db_path,
        """
        select id, pair, is_short, open_date, open_rate, amount, stake_amount, leverage,
               stop_loss, initial_stop_loss, liquidation_price, enter_tag
        from trades
        where is_open = 1
        order by open_date desc
        """,
    )
    recent_trades = safe_query(
        db_path,
        """
        select id, pair, is_open, is_short, open_date, close_date, open_rate, close_rate,
               close_profit, close_profit_abs, realized_profit, stake_amount, amount,
               leverage, enter_tag, exit_reason
        from trades
        order by id desc
        limit 20
        """,
    )
    open_orders = safe_query(
        db_path,
        """
        select ft_pair, ft_order_side, status, order_type, side, price, average, filled,
               remaining, order_date, order_update_date, ft_order_tag
        from orders
        where ft_is_open = 1
        order by order_date desc
        """,
    )

    closed_trades = [row for row in recent_trades if not row.get("is_open")]
    realized_profit = sum(numeric(row.get("realized_profit")) for row in closed_trades)
    best_trade = max(closed_trades, key=lambda row: numeric(row.get("close_profit_abs")), default={})
    worst_trade = min(closed_trades, key=lambda row: numeric(row.get("close_profit_abs")), default={})

    pair_cards = []
    active_pairs = {row.get("pair") for row in open_trades}
    ordered_recent_pairs = [row.get("pair") for row in recent_trades if row.get("pair")]
    for pair in pairs:
        pair_rows = [row for row in recent_trades if row.get("pair") == pair]
        pair_cards.append(
            {
                "pair": pair,
                "status": "持仓中" if pair in active_pairs else "等待",
                "recent_trades": len(pair_rows),
                "last_seen": next((row.get("open_date") for row in pair_rows), ""),
                "heat": min(100, len(pair_rows) * 18 + (45 if pair in active_pairs else 0)),
            }
        )

    return {
        "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "config": {
            "bot_name": config.get("bot_name", ""),
            "dry_run": config.get("dry_run"),
            "trading_mode": config.get("trading_mode", ""),
            "margin_mode": config.get("margin_mode", ""),
            "timeframe": config.get("timeframe", ""),
            "max_open_trades": config.get("max_open_trades", ""),
            "stake_amount": config.get("stake_amount", ""),
            "stake_currency": config.get("stake_currency", ""),
            "exchange": exchange.get("name", ""),
            "pair_count": len(pairs),
            "pairs": pairs,
        },
        "state": log_state.get("state", "UNKNOWN"),
        "last_heartbeat": log_state.get("last_heartbeat", ""),
        "open_trades": open_trades,
        "open_orders": open_orders,
        "recent_trades": recent_trades,
        "pair_cards": pair_cards,
        "warnings": log_state.get("warnings", []),
        "errors": log_state.get("errors", []),
        "events": log_state.get("events", []),
        "metrics": {
            "open_trades": len(open_trades),
            "open_orders": len(open_orders),
            "recent_trades": len(recent_trades),
            "closed_profit": realized_profit,
            "best_trade": best_trade,
            "worst_trade": worst_trade,
            "unique_recent_pairs": len(set(ordered_recent_pairs)),
        },
    }


def relative_path(base: Path, target: Path) -> str:
    return os.path.relpath(target.resolve(), base.resolve()).replace(os.sep, "/")


def review_summary(path: Path) -> dict[str, str]:
    lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    clean_lines = [line.strip() for line in lines if line.strip()]
    title = next((line.lstrip("# ").strip() for line in clean_lines if line.startswith("#")), path.stem)
    summary = ""

    for index, line in enumerate(clean_lines):
        heading = line.lstrip("# ").strip()
        if any(key in heading for key in CONCLUSION_HEADINGS):
            parts: list[str] = []
            for next_line in clean_lines[index + 1 :]:
                if next_line.startswith("#") and parts:
                    break
                if next_line.startswith("|") or next_line.startswith("```"):
                    continue
                if next_line.startswith("- "):
                    parts.append(next_line[2:].strip())
                elif not next_line.startswith("#"):
                    parts.append(next_line.strip())
                if len(parts) >= 2:
                    break
            summary = " ".join(parts).strip()
            break

    if not summary:
        bullets = [line[2:].strip() for line in clean_lines if line.startswith("- ")]
        summary = " ".join(bullets[:2])

    if not summary:
        summary = next(
            (
                line
                for line in clean_lines
                if not line.startswith("#") and not line.startswith("|") and not line.startswith("`")
            ),
            "",
        )

    return {"title": title, "summary": summary[:220]}


def review_items(root: Path, folder: str, dashboard_dir: Path) -> list[dict[str, object]]:
    review_dir = root / folder
    if not review_dir.exists():
        return []

    items: list[dict[str, object]] = []
    for review_path in sorted(review_dir.glob("*.md")):
        item: dict[str, object] = review_summary(review_path)
        item["path"] = relative_path(dashboard_dir, review_path)
        item["id"] = review_path.stem
        item["modified"] = datetime.fromtimestamp(review_path.stat().st_mtime).strftime("%Y-%m-%d %H:%M:%S")
        range_text = f"{review_path.stem} {item['title']}"
        match = DATE_RANGE_RE.search(range_text)
        if match:
            item["start_date"] = match.group(1)
            item["end_date"] = match.group(2)
            item["period_label"] = f"{match.group(1)} 至 {match.group(2)}"
        items.append(item)
    return items


def asset_items(root: Path, dashboard_dir: Path) -> list[dict[str, object]]:
    assets_dir = root / "assets"
    if not assets_dir.exists():
        return []

    items: list[dict[str, object]] = []
    allowed_suffixes = {".png", ".jpg", ".jpeg", ".webp"}
    for day_dir in sorted(path for path in assets_dir.iterdir() if path.is_dir()):
        images = []
        for image_path in sorted(day_dir.glob("*")):
            if image_path.is_file() and image_path.suffix.lower() in allowed_suffixes:
                images.append({"name": image_path.name, "path": relative_path(dashboard_dir, image_path)})
        if images:
            items.append({"id": day_dir.name, "date": day_dir.name, "images": images})
    return items


def build(root: Path) -> dict[str, object]:
    data_dir = root / "data"
    dashboard_dir = root / "dashboard"
    dashboard_dir.mkdir(parents=True, exist_ok=True)

    trades: list[dict[str, str]] = []
    for trade_file in sorted(data_dir.glob("trades-*.csv")):
        session_id = trade_file.stem.replace("trades-", "", 1)
        for row in read_csv(trade_file):
            row.setdefault("source_file", trade_file.name)
            row.setdefault("session_id", session_id)
            trades.append(row)

    plans = read_csv(data_dir / "trade-plans.csv")
    rules = read_csv(data_dir / "rule-log.csv")
    equity = read_csv(data_dir / "equity-snapshots.csv")
    historical_trades = read_csv(data_dir / "historical-trades.csv")
    historical_summary = read_json(data_dir / "historical-summary.json")
    deep_review = read_json(data_dir / "deep-review.json")

    return {
        "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "trades": trades,
        "plans": plans,
        "rules": rules,
        "equity_snapshots": equity,
        "equity": equity,
        "historical_trades": historical_trades,
        "historical_summary": historical_summary,
        "deep_review": deep_review,
        "quant_status": build_quant_status(root),
        "reviews": review_items(root, "daily-reviews", dashboard_dir),
        "weekly_reviews": review_items(root, "weekly-reviews", dashboard_dir),
        "deep_reviews": review_items(root, "deep-reviews", dashboard_dir),
        "assets": asset_items(root, dashboard_dir),
        "totals": {
            "trade_rows": len(trades),
            "plans": len(plans),
            "rules": len(rules),
            "historical_rows": len(historical_trades),
            "realized_pnl": sum(numeric(row.get("realized_pnl")) for row in trades),
            "plan_pnl": sum(numeric(row.get("realized_pnl")) for row in plans),
            "fees": sum(numeric(row.get("fee")) for row in trades),
        },
    }


def write_dashboard(root: Path) -> Path:
    dashboard_dir = root / "dashboard"
    dashboard_dir.mkdir(exist_ok=True)
    payload = build(root)
    serialized = json.dumps(payload, ensure_ascii=False, indent=2)
    json_output = dashboard_dir / "data.json"
    js_output = dashboard_dir / "data.js"
    json_output.write_text(serialized + "\n", encoding="utf-8")
    js_output.write_text(
        "window.REVIEW_DATA = " + serialized + ";\n",
        encoding="utf-8",
    )
    return js_output


def main() -> None:
    parser = argparse.ArgumentParser(description="Build dashboard/data.js from the review knowledge base.")
    parser.add_argument("--root", default=str(Path(__file__).resolve().parents[1]), help="Project root")
    args = parser.parse_args()

    root = Path(args.root).resolve()
    output = write_dashboard(root)
    payload = build(root)
    print(f"Wrote {output}")
    print(
        " / ".join(
            [
                f"trades={len(payload['trades'])}",
                f"plans={len(payload['plans'])}",
                f"rules={len(payload['rules'])}",
                f"reviews={len(payload['reviews'])}",
                f"weekly={len(payload['weekly_reviews'])}",
                f"deep={len(payload['deep_reviews'])}",
                f"assets={len(payload['assets'])}",
            ]
        )
    )


if __name__ == "__main__":
    main()
