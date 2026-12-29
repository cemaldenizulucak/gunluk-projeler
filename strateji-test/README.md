# Barwise · Strategy Backtester

Write trading rules, test them bar by bar on candle data with fees and slippage, and see whether tuned settings still work on prices they were not chosen on.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Zustand](https://img.shields.io/badge/Zustand-5-443E38)
![Zod](https://img.shields.io/badge/Zod-4-3E67B1?logo=zod&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-53_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/strateji-test/

![Screenshot](public/screenshot.png)

## Features
- **Rules without code**: compare prices, moving averages, highest and lowest, Bollinger bands, RSI, MACD, ATR and volume. Long or short, with stop loss and take profit.
- **Honest fills**: a rule is read at the close and its order fills at the next open. Gaps jump over the stop, and if one bar touches both stop and target, the stop counts.
- **Costs**: fees and slippage on every order. Buy and hold, the comparison, pays them too.
- **Tuning with a check**: try up to 400 combinations of two settings. The best one is chosen on the first 70% of the prices, then the app shows how it ranked on the last 30%.
- **Charts**: candles with trades and the lines your rules use, drag and zoom, account curve with drops, full keyboard control.
- **Prices**: a made-up sample, live candles of 8 coins from Binance, or your own CSV file.
- **Share**: a link carries the strategy and the choice of prices. Trades can be saved as CSV. Dark and light theme.

A study tool, not financial advice.

## Tech stack
| Area | Choice |
|---|---|
| UI | React 19 (`useEffectEvent`, `use`), TypeScript (strict), Tailwind CSS 4 |
| Charts | Canvas 2D, no chart library |
| Tuning | Web Worker fed by a generator |
| State | Zustand (vanilla store, injected through context), Zod for links and saved work |
| Data | Binance public market data (no key), CSV |
| Build and tests | Vite, Vitest, React Testing Library, user-event |

## How it works
```
src/
├─ engine/             no React, no DOM
│  ├─ indicators.ts    averages, bands, RSI, MACD, ATR, and a cache
│  ├─ signals.ts       rules to a yes or no for each bar
│  ├─ backtest.ts      one pass over the bars: orders, stops, costs
│  ├─ stats.ts         return, largest drop, Sharpe ratio, profit factor
│  ├─ sweep.ts         tunable settings, 70/30 split, ranking
│  └─ sweep.worker.ts, runner.ts
├─ data/               sample, Binance, CSV, example strategies
├─ state/              store with undo, checked links and saved work
└─ components/         rule editor, charts, heat maps, pages
```
- **No look-ahead, and a test for it.** The suite cuts the prices at random points and checks that every earlier trade and account value stays exactly the same.
- **Prices are columns.** Each field is a `Float64Array`, which keeps the loop fast and cheap to send to a worker.
- **Linked settings.** If SMA 20 is used to open and to close, tuning changes both, so the rules stay in step.
- **One cache per sweep.** Each average is computed once, however many combinations use it.
- **Rounding is not a signal.** Two averages of the same flat price differ in the last digits, so comparisons use a small tolerance.

## Run locally
```bash
npm install
npm run dev
```

## Tests
```bash
npm test          # 53 tests: indicators, fills, costs, tuning, files, UI flows
npm run build     # type-check + production build
```

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
