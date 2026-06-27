# Crypto Live Runbook - 2026-06-27

## Decision

Use Freqtrade with Binance USDT-M futures as the first live execution container.

This skips backtesting by user choice and starts with a constrained live experiment:

- 1x leverage
- isolated margin
- one open trade max
- 20 USDT stake
- mainstream pairs only
- hard stoploss and exchange-side stoploss

## Live Hypothesis

The user's discretionary system can be executed mechanically if the bot only trades:

1. With higher timeframe trend.
2. At support/resistance break or failed retest.
3. Away from repeated sweep zones.
4. With fixed invalidation and no revenge reversal.

## Main Risk

The historical review shows the weakest behavior is not direction reading. The weakest behavior is behavior after invalidation:

- reversing too fast after stoploss;
- repeated attempts inside sweep zones;
- adding trades when emotional;
- not pausing after two failed attempts;
- platform/order failure risk.

The live bot therefore prioritizes trade frequency control over opportunity capture.

## Operating Rules

1. Do not raise stake until at least 20 live trades have been reviewed.
2. Do not raise leverage until the strategy has survived a losing week without manual override.
3. If a pair triggers two stoplosses in one day, stop trading that pair for the day.
4. If total account loss reaches 2% from the current live-test start, stop and review.
5. If exchange/order behavior is abnormal, stop the container and handle positions on Binance directly.

## Review Questions

For each trade:

- Did the 1h/1d trend allow the direction?
- Was the entry a real support/resistance event or a chase?
- Was it inside a sweep-heavy zone?
- Did the exit follow invalidation?
- Did the bot avoid the manual mistake pattern?
