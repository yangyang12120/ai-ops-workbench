from __future__ import annotations

from datetime import datetime, timedelta
from typing import Optional

import numpy as np
import pandas as pd
from pandas import DataFrame

from freqtrade.strategy import IStrategy, Trade, merge_informative_pair


class SupportPressureSystemV1(IStrategy):
    """
    First live version of the user's support/resistance trading system.

    Core idea:
    - Use 1h/1d trend context as the direction filter.
    - Use 15m support/resistance breaks or retests for entries.
    - Pause entries in sweep-heavy ranges.
    - Use fixed leverage from the current live configuration.
    """

    INTERFACE_VERSION = 3

    can_short = True
    timeframe = "15m"
    startup_candle_count = 300
    process_only_new_candles = True

    stoploss = -0.012
    trailing_stop = True
    trailing_stop_positive = 0.006
    trailing_stop_positive_offset = 0.012
    trailing_only_offset_is_reached = True

    minimal_roi = {
        "0": 0.030,
        "120": 0.018,
        "360": 0.012
    }

    use_exit_signal = True
    exit_profit_only = False
    ignore_roi_if_entry_signal = False

    continuation_window = 8
    continuation_max_atr = 1.4

    @property
    def protections(self) -> list[dict]:
        return [
            {"method": "CooldownPeriod", "stop_duration_candles": 4},
            {
                "method": "StoplossGuard",
                "lookback_period_candles": 96,
                "trade_limit": 2,
                "stop_duration_candles": 96,
                "only_per_pair": True,
            },
            {
                "method": "MaxDrawdown",
                "lookback_period_candles": 96,
                "trade_limit": 5,
                "stop_duration_candles": 96,
                "max_allowed_drawdown": 0.02,
            },
        ]

    def informative_pairs(self) -> list[tuple[str, str]]:
        if not self.dp:
            return []

        pairs = self.dp.current_whitelist()
        return [(pair, "1h") for pair in pairs] + [(pair, "1d") for pair in pairs]

    @staticmethod
    def _atr(dataframe: DataFrame, period: int = 14) -> pd.Series:
        high_low = dataframe["high"] - dataframe["low"]
        high_close = (dataframe["high"] - dataframe["close"].shift(1)).abs()
        low_close = (dataframe["low"] - dataframe["close"].shift(1)).abs()
        true_range = pd.concat([high_low, high_close, low_close], axis=1).max(axis=1)
        return true_range.rolling(period).mean()

    @staticmethod
    def _add_core_indicators(dataframe: DataFrame) -> DataFrame:
        dataframe["ma60"] = dataframe["close"].rolling(60).mean()
        dataframe["ma20"] = dataframe["close"].rolling(20).mean()
        dataframe["ma60_slope"] = (dataframe["ma60"] - dataframe["ma60"].shift(8)) / dataframe["close"]

        dataframe["atr"] = SupportPressureSystemV1._atr(dataframe)
        dataframe["atr_pct"] = dataframe["atr"] / dataframe["close"]
        dataframe["vol_ma20"] = dataframe["volume"].rolling(20).mean()

        dataframe["support"] = dataframe["low"].rolling(48).min().shift(1)
        dataframe["resistance"] = dataframe["high"].rolling(48).max().shift(1)
        dataframe["minor_support"] = dataframe["low"].rolling(12).min().shift(1)
        dataframe["minor_resistance"] = dataframe["high"].rolling(12).max().shift(1)
        dataframe["break_buffer"] = dataframe["atr"] * 0.18

        candle_range = (dataframe["high"] - dataframe["low"]).replace(0, np.nan)
        dataframe["body_ratio"] = (dataframe["close"] - dataframe["open"]).abs() / candle_range
        dataframe["range_width_pct"] = (dataframe["resistance"] - dataframe["support"]) / dataframe["close"]

        upper_sweep = (dataframe["high"] > dataframe["resistance"]) & (dataframe["close"] < dataframe["resistance"])
        lower_sweep = (dataframe["low"] < dataframe["support"]) & (dataframe["close"] > dataframe["support"])
        dataframe["sweep_count_16"] = (upper_sweep | lower_sweep).rolling(16).sum()

        return dataframe

    def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        dataframe = self._add_core_indicators(dataframe)

        if self.dp:
            pair = metadata["pair"]

            informative_1h = self.dp.get_pair_dataframe(pair=pair, timeframe="1h")
            informative_1h = self._add_core_indicators(informative_1h)
            dataframe = merge_informative_pair(
                dataframe, informative_1h, self.timeframe, "1h", ffill=True
            )

            informative_1d = self.dp.get_pair_dataframe(pair=pair, timeframe="1d")
            informative_1d["ma20"] = informative_1d["close"].rolling(20).mean()
            informative_1d["ma60"] = informative_1d["close"].rolling(60).mean()
            informative_1d["ma20_slope"] = (
                informative_1d["ma20"] - informative_1d["ma20"].shift(3)
            ) / informative_1d["close"]
            dataframe = merge_informative_pair(
                dataframe, informative_1d, self.timeframe, "1d", ffill=True
            )

        fallback_columns = {
            "close_1h": "close",
            "ma60_1h": "ma60",
            "ma60_slope_1h": "ma60_slope",
            "close_1d": "close",
            "ma20_1d": "ma20",
            "ma20_slope_1d": "ma60_slope",
        }
        for target, source in fallback_columns.items():
            if target not in dataframe.columns:
                dataframe[target] = dataframe[source]

        dataframe["volume_ok"] = (
            (dataframe["volume"] > 0)
            & (dataframe["vol_ma20"] > 0)
            & (dataframe["volume"] >= dataframe["vol_ma20"] * 0.55)
        )
        dataframe["not_sweep_zone"] = dataframe["sweep_count_16"].fillna(0) < 3
        dataframe["atr_ok"] = dataframe["atr_pct"].between(0.0002, 0.04)
        dataframe["range_ok"] = dataframe["range_width_pct"].fillna(0) >= dataframe["atr_pct"].fillna(0) * 2.2

        dataframe["hourly_short_ok"] = (
            (dataframe["close_1h"] < dataframe["ma60_1h"])
            & (dataframe["ma60_slope_1h"] < 0)
        )
        dataframe["hourly_long_ok"] = (
            (dataframe["close_1h"] > dataframe["ma60_1h"])
            & (dataframe["ma60_slope_1h"] > 0)
        )

        dataframe["daily_context_ready"] = (
            dataframe["close_1d"].notna()
            & dataframe["ma20_1d"].notna()
        )
        dataframe["daily_short_ok"] = (
            ~dataframe["daily_context_ready"]
            | (dataframe["close_1d"] < dataframe["ma20_1d"])
            | (dataframe["ma20_slope_1d"] < 0)
        )
        dataframe["daily_long_ok"] = (
            ~dataframe["daily_context_ready"]
            | (dataframe["close_1d"] > dataframe["ma20_1d"])
            | (dataframe["ma20_slope_1d"] > 0)
        )

        dataframe["higher_short_ok"] = dataframe["hourly_short_ok"] & dataframe["daily_short_ok"]
        dataframe["higher_long_ok"] = dataframe["hourly_long_ok"] & dataframe["daily_long_ok"]

        return dataframe

    def populate_entry_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        common_filter = (
            dataframe["volume_ok"]
            & dataframe["not_sweep_zone"]
            & dataframe["atr_ok"]
            & dataframe["range_ok"]
        )

        short_break = (
            (dataframe["close"] < dataframe["support"] - dataframe["break_buffer"])
            & (dataframe["close"].shift(1) >= dataframe["support"].shift(1) - dataframe["break_buffer"].shift(1))
        )
        short_retest_failed = (
            (dataframe["close"] < dataframe["support"])
            & (dataframe["high"] >= dataframe["support"] - dataframe["break_buffer"])
            & (dataframe["close"] < dataframe["open"])
            & (dataframe["close"] < dataframe["ma60"])
        )
        short_minor_break = (
            (dataframe["close"] < dataframe["minor_support"] - dataframe["break_buffer"])
            & (
                dataframe["close"].shift(1)
                >= dataframe["minor_support"].shift(1) - dataframe["break_buffer"].shift(1)
            )
            & (dataframe["close"] < dataframe["ma60"])
        )
        short_pressure_reject = (
            (dataframe["high"] >= dataframe["minor_resistance"] - dataframe["break_buffer"])
            & (dataframe["close"] < dataframe["minor_resistance"])
            & (dataframe["close"] < dataframe["ma60"])
            & ((dataframe["close"] < dataframe["open"]) | (dataframe["close"] < dataframe["close"].shift(1)))
        )
        short_continuation = (
            (short_break.rolling(self.continuation_window).max().fillna(0).astype(bool))
            & (dataframe["close"] < dataframe["support"] - dataframe["break_buffer"])
            & (dataframe["close"].shift(1) < dataframe["support"].shift(1))
            & (dataframe["close"] < dataframe["ma60"])
            & (
                (dataframe["support"] - dataframe["close"])
                <= dataframe["atr"] * self.continuation_max_atr
            )
        )

        long_break = (
            (dataframe["close"] > dataframe["resistance"] + dataframe["break_buffer"])
            & (dataframe["close"].shift(1) <= dataframe["resistance"].shift(1) + dataframe["break_buffer"].shift(1))
        )
        long_retest_held = (
            (dataframe["close"] > dataframe["resistance"])
            & (dataframe["low"] <= dataframe["resistance"] + dataframe["break_buffer"])
            & (dataframe["close"] > dataframe["open"])
            & (dataframe["close"] > dataframe["ma60"])
        )
        long_minor_break = (
            (dataframe["close"] > dataframe["minor_resistance"] + dataframe["break_buffer"])
            & (
                dataframe["close"].shift(1)
                <= dataframe["minor_resistance"].shift(1) + dataframe["break_buffer"].shift(1)
            )
            & (dataframe["close"] > dataframe["ma60"])
        )
        long_support_hold = (
            (dataframe["low"] <= dataframe["minor_support"] + dataframe["break_buffer"])
            & (dataframe["close"] > dataframe["minor_support"])
            & (dataframe["close"] > dataframe["ma60"])
            & ((dataframe["close"] > dataframe["open"]) | (dataframe["close"] > dataframe["close"].shift(1)))
        )
        long_continuation = (
            (long_break.rolling(self.continuation_window).max().fillna(0).astype(bool))
            & (dataframe["close"] > dataframe["resistance"] + dataframe["break_buffer"])
            & (dataframe["close"].shift(1) > dataframe["resistance"].shift(1))
            & (dataframe["close"] > dataframe["ma60"])
            & (
                (dataframe["close"] - dataframe["resistance"])
                <= dataframe["atr"] * self.continuation_max_atr
            )
        )

        enter_short_break = common_filter & dataframe["higher_short_ok"] & (
            short_break | short_retest_failed | short_minor_break | short_pressure_reject
        )
        enter_short_continuation = (
            common_filter & dataframe["higher_short_ok"] & short_continuation
        )
        enter_long_break = common_filter & dataframe["higher_long_ok"] & (
            long_break | long_retest_held | long_minor_break | long_support_hold
        )
        enter_long_continuation = (
            common_filter & dataframe["higher_long_ok"] & long_continuation
        )

        dataframe.loc[enter_short_break, ["enter_short", "enter_tag"]] = (
            1,
            "support_break_or_retest_short",
        )
        dataframe.loc[enter_short_continuation, ["enter_short", "enter_tag"]] = (
            1,
            "support_break_continuation_short",
        )
        dataframe.loc[enter_long_break, ["enter_long", "enter_tag"]] = (
            1,
            "resistance_break_or_retest_long",
        )
        dataframe.loc[enter_long_continuation, ["enter_long", "enter_tag"]] = (
            1,
            "resistance_break_continuation_long",
        )

        return dataframe

    def populate_exit_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        short_invalid = (
            (dataframe["close"] > dataframe["minor_resistance"] + dataframe["break_buffer"])
            | (
                (dataframe["close"] > dataframe["ma60"])
                & (dataframe["close"] > dataframe["open"])
                & (dataframe["body_ratio"] > 0.55)
            )
        )
        long_invalid = (
            (dataframe["close"] < dataframe["minor_support"] - dataframe["break_buffer"])
            | (
                (dataframe["close"] < dataframe["ma60"])
                & (dataframe["close"] < dataframe["open"])
                & (dataframe["body_ratio"] > 0.55)
            )
        )

        dataframe.loc[short_invalid, ["exit_short", "exit_tag"]] = (1, "structure_invalid_short")
        dataframe.loc[long_invalid, ["exit_long", "exit_tag"]] = (1, "structure_invalid_long")

        return dataframe

    def custom_exit(
        self,
        pair: str,
        trade: Trade,
        current_time: datetime,
        current_rate: float,
        current_profit: float,
        **kwargs,
    ) -> Optional[str]:
        hold_time = current_time - trade.open_date_utc

        if current_profit >= 0.024:
            return "take_profit_2r_zone"

        if hold_time >= timedelta(hours=10) and current_profit < 0.003:
            return "time_stop_no_follow_through"

        return None

    def confirm_trade_entry(
        self,
        pair: str,
        order_type: str,
        amount: float,
        rate: float,
        time_in_force: str,
        current_time: datetime,
        entry_tag: Optional[str],
        side: str,
        **kwargs,
    ) -> bool:
        if not self.dp:
            return True

        dataframe, _ = self.dp.get_analyzed_dataframe(pair, self.timeframe)
        if dataframe.empty:
            return False

        last = dataframe.iloc[-1]
        if not bool(last.get("not_sweep_zone", False)):
            return False
        if float(last.get("atr_pct", 1.0)) > 0.04:
            return False

        return True

    def leverage(
        self,
        pair: str,
        current_time: datetime,
        current_rate: float,
        proposed_leverage: float,
        max_leverage: float,
        entry_tag: Optional[str],
        side: str,
        **kwargs,
    ) -> float:
        return min(3.0, max_leverage)
