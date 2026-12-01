# Position Size & Risk Calculator

Size every trade so that a stop-out costs exactly the amount you planned. Enter balance, risk, entry and stop: the app returns position size, reward:risk over up to three take-profit targets, margin, fees and an estimated liquidation price. Built with **Angular** standalone components, signals, typed Reactive Forms and HttpClient.

![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![Signals](https://img.shields.io/badge/Angular-signals-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![RxJS](https://img.shields.io/badge/RxJS-7-B7178C?logo=reactivex&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-30_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/risk-hesaplayici/

![Position Size & Risk Calculator screenshot](public/screenshot.png)

## Features
- **Position size from risk:** risk as % of balance or a fixed amount; the size is rounded *down* to the exchange's quantity step so real risk never exceeds the plan.
- **Fees included:** taker fee on both entry and exit is part of the loss-per-unit, so "loss at stop" equals the risk you chose.
- **Long and short** detected from where the stop is; one click (⇅) mirrors the stop and targets to flip the trade.
- **Up to 3 take-profit targets** with a partial-close split: R multiple and net profit per target, weighted reward:risk for the whole plan.
- **Leverage check:** required margin and an estimated isolated-margin liquidation price, with a warning when the stop sits beyond liquidation.
- **Price map (SVG)** of entry, stop, targets and liquidation, and a "size at other risk levels" table (0.25 % to 5 %).
- **Live price** for any spot pair (`BTC`, `ETHUSDT`…) from Binance's public market-data API, with loading and error states.
- **Saved plans** in `localStorage`: open, delete with undo, export to CSV. The current setup is autosaved.
- Cross-field validation with readable messages, warnings for aggressive risk and R:R below 1, `Ctrl/Cmd + S` to save, light/dark theme, mobile layout.

## Tech stack
| Area | Choice |
|---|---|
| Framework | Angular 22, standalone components, zoneless change detection |
| State | Signals (`signal`, `computed`, `effect`, `input()`, `output()`), `toSignal` |
| Forms | Typed Reactive Forms (`NonNullableFormBuilder`, `FormArray`, group validator) |
| Data | `HttpClient` (`withFetch`) + RxJS (`timeout`, `catchError`, `finalize`) |
| Styling | Tailwind CSS 4 (class-based dark mode) |
| Tests | Vitest via Angular's unit-test builder, `HttpTestingController` |
| CI / hosting | GitHub Actions → GitHub Pages |

## How it works
```
src/app/
├─ lib/
│  ├─ risk.ts          # pure maths: sizing, fees, R multiples, liquidation, validation
│  ├─ history.ts       # saved-plan model, safe JSON parsing, CSV export
│  └─ price.ts         # PriceService (HttpClient) + symbol normalising
├─ components/
│  ├─ trade-form.*     # Reactive Form, targets FormArray, live price button
│  ├─ result-panel.ts  # size, stats, targets table, warnings
│  ├─ price-ladder.ts  # SVG price map
│  ├─ risk-table.ts    # size at other risk levels
│  └─ plan-list.ts     # saved plans
├─ plan-store.ts       # signals + localStorage (plans, draft, theme)
└─ app.ts / app.html   # layout, computed result, toasts, keyboard shortcut
```
- All trading maths lives in `lib/risk.ts` as plain TypeScript functions, so it is unit-tested without Angular.
- The form's group validator calls the same `validateTrade()` the calculator uses: one source of truth for the rules.
- `App` keeps the current draft in a signal; `errors` and `result` are `computed()` from it, so the UI updates on every keystroke without manual subscriptions.
- Size formula: `qty = risk / (|entry − stop| + fee × (entry + stop))`, then rounded down to the quantity step.

## Run locally
```bash
npm install
npm start        # http://localhost:4200
```

## Tests
```bash
npm test         # 30 tests: sizing maths, validation, storage guards, API errors, full user flows
npm run build
```

Educational tool, not financial advice.

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
