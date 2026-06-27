# Fupan Freqtrade Live Lab

This folder is the first live-trading version of your support/resistance system on Binance USDT-M futures.

It is designed to run small and slow first:

- Exchange: Binance futures
- Pairs: `ETH/USDT:USDT`, `CL/USDT:USDT`, `XAU/USDT:USDT`
- Timeframe: 15m entries, 1h and 1d trend filters
- Risk: 3x leverage, isolated margin, one open trade max
- Stake: 20 USDT per trade
- Hard stop: 1.2%
- Safety: stoploss on exchange, cooldown, stoploss guard, max drawdown guard

## Strategy Translation

Your manual system is translated as:

1. Higher timeframe decides direction.
   - Short only when 1h is below MA60 and sloping down, with 1d not fighting the direction.
   - Long only when 1h is above MA60 and sloping up, with 1d supporting or turning up.

2. Entry is around support/resistance.
   - Short after support break or failed retest below support.
   - Long after resistance break or retest holding above resistance.

3. No trade in sweep-heavy zones.
   - If recent candles repeatedly pierce support/resistance and close back inside, the strategy pauses.

4. Exit when structure fails.
   - Short exits if price recovers above minor resistance or pushes above MA60 with a strong candle.
   - Long exits if price loses minor support or falls below MA60 with a strong candle.

## First Live Setup

Create a Binance API key on a separate account or subaccount.

Required safety settings:

- Enable futures trading only if needed.
- Do not enable withdrawals.
- Use IP whitelist if your network is stable enough.
- Start with small funds only.

Then create the local secret file:

```powershell
Copy-Item .env.example .env
notepad .env
```

Fill:

```text
FREQTRADE__EXCHANGE__KEY=your_api_key
FREQTRADE__EXCHANGE__SECRET=your_api_secret
```

Do not send this file to anyone.

## Start Live

```powershell
cd E:\fupanjihua\quant-lab\freqtrade
docker compose -f docker-compose.live.yml pull
docker compose -f docker-compose.live.yml up -d
```

Watch logs:

```powershell
docker logs -f fupan-freqtrade-live
```

## Emergency Stop

```powershell
cd E:\fupanjihua\quant-lab\freqtrade
docker compose -f docker-compose.live.yml down
```

If you need to force close an exchange position, use the Binance app/web UI directly.

## Files

- `docker-compose.live.yml` - live service
- `user_data/config-live.json` - live trading config
- `user_data/strategies/SupportPressureSystemV1.py` - strategy
- `.env.example` - local secret template

## Next Optimization Loop

Record every live trade back into the review dashboard:

- Pair
- Direction
- Entry reason
- Failed/invalidation point
- Planned stop
- Actual exit
- Whether it followed the system
- Whether emotion or platform issue appeared

The first goal is not high return. The first goal is to prove whether the rule can execute without revenge trades, repeated sweep entries, and weekend/overnight risk mistakes.
