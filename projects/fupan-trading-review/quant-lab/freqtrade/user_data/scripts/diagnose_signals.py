from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import ccxt
import pandas as pd


DEFAULT_CONFIG = Path("/freqtrade/user_data/config-live.json")
DEFAULT_STRATEGY_DIR = Path("/freqtrade/user_data/strategies")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Diagnose why SupportPressureSystemV1 is or is not producing entry signals."
    )
    parser.add_argument("--config", default=str(DEFAULT_CONFIG), help="Freqtrade config path.")
    parser.add_argument("--recent-bars", type=int, default=96, help="Recent 15m bars to summarize.")
    parser.add_argument(
        "--since",
        default=None,
        help="Only count real entry signals since this UTC timestamp, for example 2026-06-27T11:07:00Z.",
    )
    parser.add_argument("--pairs", default=None, help="Comma-separated pair override.")
    return parser.parse_args()


def load_pairs(config_path: Path, pairs_override: str | None) -> list[str]:
    if pairs_override:
        return [p.strip() for p in pairs_override.split(",") if p.strip()]

    config = json.loads(config_path.read_text(encoding="utf-8"))
    return list(config["exchange"]["pair_whitelist"])


def fetch_ohlcv(exchange: ccxt.Exchange, pair: str, timeframe: str, limit: int) -> pd.DataFrame:
    rows = exchange.fetch_ohlcv(pair, timeframe=timeframe, limit=limit)
    dataframe = pd.DataFrame(rows, columns=["date", "open", "high", "low", "close", "volume"])
    dataframe["date"] = pd.to_datetime(dataframe["date"], unit="ms", utc=True)
    for column in ["open", "high", "low", "close", "volume"]:
        dataframe[column] = pd.to_numeric(dataframe[column], errors="coerce")
    return dataframe


class DiagnosticDataProvider:
    def __init__(self, pairs: list[str], data: dict[tuple[str, str], pd.DataFrame]) -> None:
        self._pairs = pairs
        self._data = data

    def current_whitelist(self) -> list[str]:
        return self._pairs

    def get_pair_dataframe(self, pair: str, timeframe: str) -> pd.DataFrame:
        return self._data[(pair, timeframe)].copy()


def bool_series(dataframe: pd.DataFrame, column: str) -> pd.Series:
    if column not in dataframe.columns:
        return pd.Series(False, index=dataframe.index)
    return dataframe[column].fillna(False).astype(bool)


def add_entry_components(dataframe: pd.DataFrame) -> pd.DataFrame:
    dataframe["short_break"] = (
        (dataframe["close"] < dataframe["support"] - dataframe["break_buffer"])
        & (
            dataframe["close"].shift(1)
            >= dataframe["support"].shift(1) - dataframe["break_buffer"].shift(1)
        )
    )
    dataframe["short_retest_failed"] = (
        (dataframe["close"] < dataframe["support"])
        & (dataframe["high"] >= dataframe["support"] - dataframe["break_buffer"])
        & (dataframe["close"] < dataframe["open"])
        & (dataframe["close"] < dataframe["ma60"])
    )
    dataframe["short_minor_break"] = (
        (dataframe["close"] < dataframe["minor_support"] - dataframe["break_buffer"])
        & (
            dataframe["close"].shift(1)
            >= dataframe["minor_support"].shift(1) - dataframe["break_buffer"].shift(1)
        )
        & (dataframe["close"] < dataframe["ma60"])
    )
    dataframe["short_pressure_reject"] = (
        (dataframe["high"] >= dataframe["minor_resistance"] - dataframe["break_buffer"])
        & (dataframe["close"] < dataframe["minor_resistance"])
        & (dataframe["close"] < dataframe["ma60"])
        & (
            (dataframe["close"] < dataframe["open"])
            | (dataframe["close"] < dataframe["close"].shift(1))
        )
    )
    dataframe["short_continuation"] = (
        bool_series(dataframe, "short_break").rolling(8).max().fillna(0).astype(bool)
        & (dataframe["close"] < dataframe["support"] - dataframe["break_buffer"])
        & (dataframe["close"].shift(1) < dataframe["support"].shift(1))
        & (dataframe["close"] < dataframe["ma60"])
        & ((dataframe["support"] - dataframe["close"]) <= dataframe["atr"] * 1.4)
    )
    dataframe["long_break"] = (
        (dataframe["close"] > dataframe["resistance"] + dataframe["break_buffer"])
        & (
            dataframe["close"].shift(1)
            <= dataframe["resistance"].shift(1) + dataframe["break_buffer"].shift(1)
        )
    )
    dataframe["long_retest_held"] = (
        (dataframe["close"] > dataframe["resistance"])
        & (dataframe["low"] <= dataframe["resistance"] + dataframe["break_buffer"])
        & (dataframe["close"] > dataframe["open"])
        & (dataframe["close"] > dataframe["ma60"])
    )
    dataframe["long_minor_break"] = (
        (dataframe["close"] > dataframe["minor_resistance"] + dataframe["break_buffer"])
        & (
            dataframe["close"].shift(1)
            <= dataframe["minor_resistance"].shift(1) + dataframe["break_buffer"].shift(1)
        )
        & (dataframe["close"] > dataframe["ma60"])
    )
    dataframe["long_support_hold"] = (
        (dataframe["low"] <= dataframe["minor_support"] + dataframe["break_buffer"])
        & (dataframe["close"] > dataframe["minor_support"])
        & (dataframe["close"] > dataframe["ma60"])
        & (
            (dataframe["close"] > dataframe["open"])
            | (dataframe["close"] > dataframe["close"].shift(1))
        )
    )
    dataframe["long_continuation"] = (
        bool_series(dataframe, "long_break").rolling(8).max().fillna(0).astype(bool)
        & (dataframe["close"] > dataframe["resistance"] + dataframe["break_buffer"])
        & (dataframe["close"].shift(1) > dataframe["resistance"].shift(1))
        & (dataframe["close"] > dataframe["ma60"])
        & ((dataframe["close"] - dataframe["resistance"]) <= dataframe["atr"] * 1.4)
    )
    dataframe["atr_ok"] = dataframe["atr_pct"].between(0.0002, 0.04)

    dataframe["short_setup"] = bool_series(dataframe, "higher_short_ok") & (
        bool_series(dataframe, "short_break")
        | bool_series(dataframe, "short_retest_failed")
        | bool_series(dataframe, "short_minor_break")
        | bool_series(dataframe, "short_pressure_reject")
        | bool_series(dataframe, "short_continuation")
    )
    dataframe["long_setup"] = bool_series(dataframe, "higher_long_ok") & (
        bool_series(dataframe, "long_break")
        | bool_series(dataframe, "long_retest_held")
        | bool_series(dataframe, "long_minor_break")
        | bool_series(dataframe, "long_support_hold")
        | bool_series(dataframe, "long_continuation")
    )
    return dataframe


def main() -> int:
    args = parse_args()
    config_path = Path(args.config)
    pairs = load_pairs(config_path, args.pairs)

    sys.path.insert(0, str(DEFAULT_STRATEGY_DIR))
    from SupportPressureSystemV1 import SupportPressureSystemV1

    config = json.loads(config_path.read_text(encoding="utf-8"))
    exchange_config = {
        "enableRateLimit": True,
        "options": {
            "defaultType": "future",
            "fetchCurrencies": False,
            "adjustForTimeDifference": True,
            "recvWindow": 10000,
            "fetchMarkets": ["linear"],
        },
        "timeout": 30000,
    }
    exchange_config.update(config.get("exchange", {}).get("ccxt_config", {}))
    exchange = ccxt.binance(exchange_config)
    exchange.load_markets()

    data: dict[tuple[str, str], pd.DataFrame] = {}
    fetch_errors: list[tuple[str, str, str]] = []
    for pair in pairs:
        for timeframe, limit in [("15m", 520), ("1h", 520), ("1d", 220)]:
            try:
                data[(pair, timeframe)] = fetch_ohlcv(exchange, pair, timeframe, limit)
            except Exception as exc:
                fetch_errors.append((pair, timeframe, f"{type(exc).__name__}: {exc}"))

    strategy = SupportPressureSystemV1({})
    strategy.dp = DiagnosticDataProvider(pairs, data)

    since = pd.Timestamp(args.since) if args.since else None
    if since is not None and since.tzinfo is None:
        since = since.tz_localize("UTC")

    columns = [
        "volume_ok",
        "not_sweep_zone",
        "atr_ok",
        "range_ok",
        "hourly_short_ok",
        "hourly_long_ok",
        "daily_context_ready",
        "daily_short_ok",
        "daily_long_ok",
        "higher_short_ok",
        "higher_long_ok",
        "short_break",
        "short_retest_failed",
        "short_minor_break",
        "short_pressure_reject",
        "short_continuation",
        "long_break",
        "long_retest_held",
        "long_minor_break",
        "long_support_hold",
        "long_continuation",
        "short_setup",
        "long_setup",
        "enter_short",
        "enter_long",
    ]

    print(f"pairs={len(pairs)} fetch_errors={len(fetch_errors)} recent_bars={args.recent_bars}")
    for pair, timeframe, error in fetch_errors:
        print(f"FETCH_ERROR {pair} {timeframe}: {error}")

    for pair in pairs:
        if any((pair, timeframe) not in data for timeframe in ["15m", "1h", "1d"]):
            continue

        dataframe = strategy.populate_indicators(data[(pair, "15m")].copy(), {"pair": pair})
        dataframe = add_entry_components(dataframe)
        dataframe = strategy.populate_entry_trend(dataframe, {"pair": pair})
        for column in ["enter_short", "enter_long"]:
            if column not in dataframe.columns:
                dataframe[column] = 0

        recent = dataframe.tail(args.recent_bars)
        counts = {column: int(bool_series(recent, column).sum()) for column in columns}

        signal_window = dataframe[dataframe["date"] >= since] if since is not None else recent
        signal_short = int(bool_series(signal_window, "enter_short").sum())
        signal_long = int(bool_series(signal_window, "enter_long").sum())

        last = dataframe.iloc[-2] if len(dataframe) > 2 else dataframe.iloc[-1]
        blockers = [
            column
            for column in [
                "volume_ok",
                "not_sweep_zone",
                "atr_ok",
                "range_ok",
                "higher_short_ok",
                "higher_long_ok",
                "short_break",
                "short_retest_failed",
                "short_minor_break",
                "short_pressure_reject",
                "short_continuation",
                "long_break",
                "long_retest_held",
                "long_minor_break",
                "long_support_hold",
                "long_continuation",
            ]
            if not bool(last.get(column, False))
        ]

        print()
        print(
            f"{pair} latest_cn={last['date'].tz_convert('Asia/Shanghai')} "
            f"signals_short={signal_short} signals_long={signal_long}"
        )
        print(f"counts={counts}")
        print(f"latest_blockers={','.join(blockers[:8])}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
