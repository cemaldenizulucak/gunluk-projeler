# Afterbell · Trading Journal

A trading journal that asks the uncomfortable question: is this an edge, or luck? Import a broker file, see your average R with its uncertainty, and find out which habit costs you the most.

![Angular](https://img.shields.io/badge/Angular-22_signals-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-84_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/islem-gunlugu/ (press *Leave out* next to "after a loss")

![Screenshot](public/screenshot.png)

## Features
- **Edge or luck**: the average result in R comes with a 95% range and a plain verdict. Under 20 trades it refuses to judge.
- **What if**: leave out a tag, symbol, side, weekday or time of day and compare both balance curves, the average and the drawdown.
- **Broker import**: one row per trade, or one row per order. Orders are joined into trades, including scaling in and out, partial exits and flipping from long to short.
- **Files as they come**: detects the delimiter, columns, decimal commas, date order and the sign of fees. Every guess can be changed, and every skipped row says why.
- **Safe to repeat**: importing the same file again adds nothing. A position that was open is closed by the newer file.
- **The usual figures**: win rate, profit factor, deepest drawdown with its recovery date, losing run, R distribution and a calendar by day.
- **Journal**: tags, notes, search, sort, filters, bulk delete, undo and redo, CSV export.
- Keyboard and screen reader support, light and dark theme, phone layout. Everything stays in the browser.

The app opens with invented sample trades. They disappear when you add or import your own.

## Tech stack
| Area | Choice |
|---|---|
| UI | Angular 22: standalone components, signals, `linkedSignal`, zoneless |
| Forms | Typed Reactive Forms with a live preview |
| Language | TypeScript (strict) |
| Charts | Hand-written SVG and CSS, no chart library |
| Styling | Tailwind CSS 4, Archivo (self-hosted) |
| Storage | `localStorage`, validated on load, synced between tabs |
| Tests | Vitest, Angular TestBed, jsdom |

## How it works
```
src/app/
├─ engine/            no Angular, no DOM
│  ├─ trade.ts        the trade, its net result, risk and R, validation
│  ├─ stats.ts        summary, equity curve, drawdown, bootstrap range
│  ├─ breakdown.ts    groups, what-if, most expensive habits
│  ├─ fills.ts        broker orders → round-trip trades
│  ├─ csv.ts          CSV, numbers and dates in the formats people really have
│  ├─ import.ts       column guessing, row errors, duplicates
│  └─ sample.ts       seeded example trades
├─ journal-store.ts   signals: journal, filters, undo; every figure is computed
├─ storage.ts         reads saved data without trusting it
└─ components/        edge panel, charts, breakdown, table, dialogs
```
- **The range is a bootstrap.** The trades are resampled 2,000 times and the middle 95% of the averages is shown. R results are lopsided (losses stop near −1R, wins run), so this fits better than assuming a bell curve. The generator is seeded: the same trades always give the same answer.
- **You cannot leave out trades by how long they lasted.** Losing trades hit their stop quickly, so "skip the short ones" would only mean "skip the losses". The app shows that table but offers rules only on what is known at entry.
- **A stop on the profit side is ignored.** Platforms export the last stop, not the first. Once it was trailed past the entry, it no longer tells what was risked, so the trade is imported without an R.
- **Guesses are `linkedSignal`s.** Your correction stays until something above it changes: choosing another row type guesses the columns again, changing the date order does not.

Limits: the what-if keeps the size of the remaining trades and does not compound. Times are kept as written in the file, without converting time zones. Amounts are in one currency.

## Run locally
```bash
npm install
npm start
```

## Tests
```bash
npm test          # 84 tests: figures, import formats, order matching, UI flows
npm run build     # production build
```
Two parts are checked against a second, simpler calculation: 300 random order histories must add up to the cash that moved, and 200 random drawdowns must match a brute-force search.

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
