from __future__ import annotations

import argparse
import csv
import json
import re
from collections import defaultdict
from datetime import datetime
from pathlib import Path
from typing import Any


DEFAULT_SOURCE = Path.home() / "Desktop" / "\u6210\u4ea4\u660e\u7ec6.CSV"

FIELDS = {
    "seq": "\u5e8f\u53f7",
    "datetime": "\u6210\u4ea4\u65f6\u95f4",
    "contract": "\u5408\u7ea6\u4ee3\u7801",
    "direction": "\u65b9\u5411",
    "open_close": "\u5f00/\u5e73",
    "volume": "\u624b\u6570",
    "price": "\u6210\u4ea4\u5747\u4ef7",
    "realized_pnl": "\u5e73\u4ed3\u76c8\u4e8f",
    "fee": "\u624b\u7eed\u8d39",
}

OUTPUT_FIELDS = [
    "seq",
    "datetime",
    "date",
    "month",
    "contract",
    "symbol",
    "direction",
    "open_close",
    "volume",
    "price",
    "realized_pnl",
    "fee",
    "net_pnl",
    "source_file",
]


def read_text(path: Path) -> str:
    for encoding in ("utf-8-sig", "gb18030", "gbk"):
        try:
            return path.read_text(encoding=encoding)
        except UnicodeDecodeError:
            continue
    return path.read_text(encoding="gb18030", errors="replace")


def to_number(value: Any) -> float:
    try:
        return float(str(value or "").replace(",", "").strip())
    except ValueError:
        return 0.0


def round2(value: float) -> float:
    return round(value + 0, 2)


def parse_trade_time(value: str) -> datetime:
    value = value.strip()
    for fmt in ("%y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M:%S"):
        try:
            return datetime.strptime(value, fmt)
        except ValueError:
            continue
    raise ValueError(f"Unsupported trade datetime: {value}")


def symbol_of(contract: str) -> str:
    match = re.match(r"[A-Za-z]+", contract.strip())
    return match.group(0).upper() if match else contract.strip()


def is_close(open_close: str) -> bool:
    return not open_close.strip().startswith("\u5f00")


def empty_bucket() -> dict[str, float]:
    return {
        "rows": 0,
        "closing_rows": 0,
        "wins": 0,
        "losses": 0,
        "flats": 0,
        "volume": 0.0,
        "gross_pnl": 0.0,
        "fees": 0.0,
        "net_pnl": 0.0,
    }


def add_to_bucket(bucket: dict[str, float], row: dict[str, str]) -> None:
    pnl = to_number(row["realized_pnl"])
    fee = to_number(row["fee"])
    volume = to_number(row["volume"])
    bucket["rows"] += 1
    bucket["volume"] += volume
    bucket["gross_pnl"] += pnl
    bucket["fees"] += fee
    bucket["net_pnl"] += pnl - fee
    if is_close(row["open_close"]):
        bucket["closing_rows"] += 1
        if pnl > 0:
            bucket["wins"] += 1
        elif pnl < 0:
            bucket["losses"] += 1
        else:
            bucket["flats"] += 1


def finalize_bucket(key: str, bucket: dict[str, float]) -> dict[str, Any]:
    decisive = bucket["wins"] + bucket["losses"]
    win_rate = bucket["wins"] / decisive * 100 if decisive else 0
    return {
        "key": key,
        "rows": int(bucket["rows"]),
        "closing_rows": int(bucket["closing_rows"]),
        "wins": int(bucket["wins"]),
        "losses": int(bucket["losses"]),
        "flats": int(bucket["flats"]),
        "volume": round2(bucket["volume"]),
        "gross_pnl": round2(bucket["gross_pnl"]),
        "fees": round2(bucket["fees"]),
        "net_pnl": round2(bucket["net_pnl"]),
        "win_rate": round2(win_rate),
    }


def cumulative_drawdown(daily: list[dict[str, Any]]) -> dict[str, Any]:
    running = 0.0
    peak = 0.0
    peak_date = daily[0]["key"] if daily else ""
    max_dd = 0.0
    dd_start = peak_date
    dd_end = peak_date

    for row in daily:
        running += row["net_pnl"]
        if running > peak:
            peak = running
            peak_date = row["key"]
        drawdown = peak - running
        if drawdown > max_dd:
            max_dd = drawdown
            dd_start = peak_date
            dd_end = row["key"]

    return {"amount": round2(max_dd), "start": dd_start, "end": dd_end}


def fmt_money(value: float) -> str:
    return f"{value:,.2f}"


def build_review(summary: dict[str, Any]) -> dict[str, Any]:
    metrics = summary["metrics"]
    worst_contract = summary["bottom_contracts"][0] if summary["bottom_contracts"] else None
    best_contract = summary["top_contracts"][0] if summary["top_contracts"] else None
    busiest_day = summary["busiest_days"][0] if summary["busiest_days"] else None
    worst_day = summary["worst_days"][0] if summary["worst_days"] else None
    fee_ratio = metrics["fees"] / abs(metrics["gross_pnl"]) * 100 if metrics["gross_pnl"] else 0

    profile = [
        f"样本覆盖 {metrics['start_date']} 至 {metrics['end_date']}，共 {metrics['rows']} 条成交记录，成交手数 {metrics['volume']:.0f} 手。",
        f"历史口径毛盈亏 {fmt_money(metrics['gross_pnl'])}，手续费 {fmt_money(metrics['fees'])}，扣费后净盈亏 {fmt_money(metrics['net_pnl'])}。",
        f"按平仓成交统计，胜率约 {metrics['win_rate']:.2f}%，盈亏比因成交明细未配对完整开平单，只能作为流水层面参考。",
    ]
    if best_contract:
        profile.append(f"贡献最高品种为 {best_contract['key']}，净盈亏 {fmt_money(best_contract['net_pnl'])}。")
    if worst_contract:
        profile.append(f"拖累最高品种为 {worst_contract['key']}，净盈亏 {fmt_money(worst_contract['net_pnl'])}。")

    risks = [
        f"手续费占毛盈亏绝对值约 {fee_ratio:.2f}%，高频试错会明显侵蚀结果。",
    ]
    if busiest_day:
        risks.append(f"最高频交易日为 {busiest_day['key']}，单日 {busiest_day['rows']} 条成交，适合重点复查是否存在上头、追单或多空反复。")
    if worst_day:
        risks.append(f"最大单日净亏损出现在 {worst_day['key']}，净盈亏 {fmt_money(worst_day['net_pnl'])}，应回看当天是否触发了暂停规则。")
    if metrics["max_drawdown"]["amount"] > 0:
        risks.append(
            f"按日净盈亏累计估算，最大回撤约 {fmt_money(metrics['max_drawdown']['amount'])}，区间 {metrics['max_drawdown']['start']} 至 {metrics['max_drawdown']['end']}。"
        )

    actions = [
        "把历史成交中亏损最大的前 10 个交易日逐日补图复盘，优先找出反复试错、止损后反手、无效突破追单三类行为。",
        "把单日成交条数纳入风控：达到 2 次同品种试错失败后暂停，达到日内高频阈值后只允许减仓或空仓等待。",
        "对历史盈利品种和亏损品种分开评估：盈利品种沉淀进攻模板，亏损品种先加过滤条件，不急着扩大交易频率。",
        "后续导入资金快照后，用净值曲线验证规则变更是否真的降低回撤，而不是只改善单笔感觉。",
    ]

    boundary = [
        "这份历史成交明细只有成交时间、方向、开平、价格、平仓盈亏和手续费，没有行情截图、入场理由和完整持仓链路。",
        "因此本页的 AI 复盘是统计归纳和行为审计，不等同于逐笔交易定性；关键亏损日仍需要结合盘面截图补充。",
    ]

    return {
        "title": "历史成交AI复盘",
        "sections": [
            {"title": "历史画像", "items": profile},
            {"title": "主要风险", "items": risks},
            {"title": "沉淀动作", "items": actions},
            {"title": "数据边界", "items": boundary},
        ],
    }


def parse_rows(source: Path) -> list[dict[str, str]]:
    text = read_text(source)
    raw_rows = list(csv.DictReader(text.splitlines()))
    trades: list[dict[str, str]] = []

    for raw in raw_rows:
        trade_time = parse_trade_time(raw[FIELDS["datetime"]])
        realized_pnl = to_number(raw[FIELDS["realized_pnl"]])
        fee = to_number(raw[FIELDS["fee"]])
        contract = raw[FIELDS["contract"]].strip().upper()
        trades.append(
            {
                "seq": raw[FIELDS["seq"]].strip(),
                "datetime": trade_time.strftime("%Y-%m-%d %H:%M:%S"),
                "date": trade_time.date().isoformat(),
                "month": trade_time.strftime("%Y-%m"),
                "contract": contract,
                "symbol": symbol_of(contract),
                "direction": raw[FIELDS["direction"]].strip(),
                "open_close": raw[FIELDS["open_close"]].strip(),
                "volume": str(to_number(raw[FIELDS["volume"]])),
                "price": str(to_number(raw[FIELDS["price"]])),
                "realized_pnl": str(realized_pnl),
                "fee": str(fee),
                "net_pnl": str(round2(realized_pnl - fee)),
                "source_file": source.name,
            }
        )

    return sorted(trades, key=lambda item: item["datetime"])


def aggregate(trades: list[dict[str, str]]) -> dict[str, Any]:
    by_day = defaultdict(empty_bucket)
    by_month = defaultdict(empty_bucket)
    by_contract = defaultdict(empty_bucket)
    by_symbol = defaultdict(empty_bucket)
    positive_pnl = 0.0
    negative_pnl = 0.0

    total = empty_bucket()
    largest_profit: dict[str, Any] | None = None
    largest_loss: dict[str, Any] | None = None

    for row in trades:
        add_to_bucket(total, row)
        add_to_bucket(by_day[row["date"]], row)
        add_to_bucket(by_month[row["month"]], row)
        add_to_bucket(by_contract[row["contract"]], row)
        add_to_bucket(by_symbol[row["symbol"]], row)

        pnl = to_number(row["realized_pnl"])
        if pnl > 0:
            positive_pnl += pnl
        elif pnl < 0:
            negative_pnl += pnl

        if largest_profit is None or pnl > largest_profit["realized_pnl"]:
            largest_profit = {**row, "realized_pnl": pnl}
        if largest_loss is None or pnl < largest_loss["realized_pnl"]:
            largest_loss = {**row, "realized_pnl": pnl}

    daily = [finalize_bucket(key, bucket) for key, bucket in sorted(by_day.items())]
    monthly = [finalize_bucket(key, bucket) for key, bucket in sorted(by_month.items())]
    contracts = [finalize_bucket(key, bucket) for key, bucket in sorted(by_contract.items())]
    symbols = [finalize_bucket(key, bucket) for key, bucket in sorted(by_symbol.items())]
    total_final = finalize_bucket("total", total)
    decisive = total_final["wins"] + total_final["losses"]
    profit_factor = positive_pnl / abs(negative_pnl) if negative_pnl else 0

    metrics = {
        "start_date": trades[0]["date"] if trades else "",
        "end_date": trades[-1]["date"] if trades else "",
        "rows": len(trades),
        "closing_rows": total_final["closing_rows"],
        "wins": total_final["wins"],
        "losses": total_final["losses"],
        "flats": total_final["flats"],
        "volume": total_final["volume"],
        "gross_pnl": total_final["gross_pnl"],
        "fees": total_final["fees"],
        "net_pnl": total_final["net_pnl"],
        "win_rate": round2(total_final["wins"] / decisive * 100 if decisive else 0),
        "profit_factor": round2(profit_factor),
        "average_net_per_record": round2(total_final["net_pnl"] / len(trades) if trades else 0),
        "average_net_per_close": round2(total_final["net_pnl"] / total_final["closing_rows"] if total_final["closing_rows"] else 0),
        "max_drawdown": cumulative_drawdown(daily),
        "largest_profit_fill": largest_profit,
        "largest_loss_fill": largest_loss,
    }

    summary = {
        "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "source_file": str(DEFAULT_SOURCE),
        "metrics": metrics,
        "daily": daily,
        "monthly": monthly,
        "contracts": contracts,
        "symbols": symbols,
        "top_contracts": sorted(contracts, key=lambda item: item["net_pnl"], reverse=True)[:12],
        "bottom_contracts": sorted(contracts, key=lambda item: item["net_pnl"])[:12],
        "best_days": sorted(daily, key=lambda item: item["net_pnl"], reverse=True)[:12],
        "worst_days": sorted(daily, key=lambda item: item["net_pnl"])[:12],
        "busiest_days": sorted(daily, key=lambda item: item["rows"], reverse=True)[:12],
    }
    summary["ai_review"] = build_review(summary)
    return summary


def write_csv(path: Path, rows: list[dict[str, str]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=OUTPUT_FIELDS, quoting=csv.QUOTE_ALL)
        writer.writeheader()
        writer.writerows(rows)


def write_review(path: Path, summary: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    metrics = summary["metrics"]
    lines = [
        "# 历史成交AI复盘",
        "",
        f"- 数据区间：{metrics['start_date']} 至 {metrics['end_date']}",
        f"- 成交记录：{metrics['rows']} 条",
        f"- 平仓记录：{metrics['closing_rows']} 条",
        f"- 毛盈亏：{fmt_money(metrics['gross_pnl'])}",
        f"- 手续费：{fmt_money(metrics['fees'])}",
        f"- 净盈亏：{fmt_money(metrics['net_pnl'])}",
        f"- 平仓胜率：{metrics['win_rate']:.2f}%",
        "",
    ]
    for section in summary["ai_review"]["sections"]:
        lines.append(f"## {section['title']}")
        lines.append("")
        for item in section["items"]:
            lines.append(f"- {item}")
        lines.append("")

    lines.append("## 亏损优先复查日")
    lines.append("")
    for row in summary["worst_days"][:8]:
        lines.append(f"- {row['key']}：净盈亏 {fmt_money(row['net_pnl'])}，成交 {row['rows']} 条，手续费 {fmt_money(row['fees'])}")
    lines.append("")

    lines.append("## 品种净盈亏")
    lines.append("")
    lines.append("| 品种 | 净盈亏 | 毛盈亏 | 手续费 | 成交条数 |")
    lines.append("| --- | ---: | ---: | ---: | ---: |")
    for row in sorted(summary["contracts"], key=lambda item: item["net_pnl"]):
        lines.append(
            f"| {row['key']} | {fmt_money(row['net_pnl'])} | {fmt_money(row['gross_pnl'])} | {fmt_money(row['fees'])} | {row['rows']} |"
        )
    lines.append("")

    path.write_text("\n".join(lines), encoding="utf-8")
    summary["review_path"] = str(path).replace("\\", "/")


def main() -> None:
    parser = argparse.ArgumentParser(description="Import historical成交明细 CSV into the review knowledge base.")
    parser.add_argument("--source", default=str(DEFAULT_SOURCE), help="source 成交明细 CSV path")
    parser.add_argument("--root", default=str(Path(__file__).resolve().parents[1]), help="project root")
    args = parser.parse_args()

    root = Path(args.root).resolve()
    source = Path(args.source).resolve()
    if not source.exists():
        raise FileNotFoundError(source)

    trades = parse_rows(source)
    summary = aggregate(trades)
    summary["source_file"] = source.name

    write_csv(root / "data" / "historical-trades.csv", trades)
    write_review(root / "historical-reviews" / f"{summary['metrics']['start_date']}_to_{summary['metrics']['end_date']}.md", summary)
    (root / "data" / "historical-summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    print(f"Imported historical trades: {len(trades)}")
    print(
        "Range: "
        f"{summary['metrics']['start_date']} to {summary['metrics']['end_date']}; "
        f"net={summary['metrics']['net_pnl']}; fees={summary['metrics']['fees']}"
    )


if __name__ == "__main__":
    main()
