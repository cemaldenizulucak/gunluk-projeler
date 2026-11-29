# Crypto Portfolio Tracker

Track your crypto holdings with **live prices**: total value, profit and loss against your buy price, 24-hour change, allocation donut and a 7-day portfolio value chart. Built with **React 19, TypeScript, TanStack Query, Zustand and Recharts**.

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![TanStack Query](https://img.shields.io/badge/TanStack_Query-5-FF4154?logo=reactquery&logoColor=white)](https://tanstack.com/query)
[![Zustand](https://img.shields.io/badge/Zustand-5-443E38)](https://zustand.docs.pmnd.rs)
[![Recharts](https://img.shields.io/badge/Recharts-3-22B5BF)](https://recharts.org)
[![Vitest](https://img.shields.io/badge/tested_with-Vitest-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)
[![CoinGecko API](https://img.shields.io/badge/data-CoinGecko_API-8DC63F)](https://www.coingecko.com/en/api)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/kripto-portfoy/

![Screenshot](public/screenshot.png)

## Features
- **Live prices** from the free CoinGecko API, refreshed every minute and when you come back to the tab; manual refresh button and "last updated" time.
- **Profit and loss** per coin and in total, against your average buy price. Buying a coin you already own merges both buys at a **weighted average cost**.
- **Four display currencies** (USD, EUR, TRY, GBP). A buy entered in one currency is converted with live exchange rates, so P/L stays correct when you switch.
- **Charts:** 7-day portfolio value (area chart built from each coin's hourly sparkline), allocation donut, and a mini trend line per coin.
- **Coin search** with debounce and a keyboard-friendly combobox (`↑` `↓` `Enter`), "use current price" shortcut, input that accepts `1,5` as well as `1.5`.
- **Sortable holdings table**, edit and remove with **undo**, **JSON export / import** (validated), demo portfolio for a quick look.
- Loading skeletons, empty state, friendly error banner for network errors and API rate limits (old prices stay visible).
- Persists in `localStorage`, dark / light theme, responsive down to phone width, charts lazy-loaded in their own chunk.

## Tech stack
| Area | Choice |
|---|---|
| UI | React 19 (function components, hooks, `lazy` + `Suspense`) |
| Language | TypeScript (strict, `noUncheckedIndexedAccess`) |
| Server state | TanStack Query 5: caching, polling (`refetchInterval`), `keepPreviousData`, abortable requests |
| Client state | Zustand 5 with the `persist` middleware (validated on load) |
| Charts | Recharts 3 (area + donut), hand-written SVG sparkline |
| Build | Vite 8 |
| Styling | Tailwind CSS 4 (class-based dark mode, design tokens in `@theme`) |
| Data | CoinGecko public API: `/coins/markets`, `/search`, `/exchange_rates` (no key) |
| Tests | Vitest + React Testing Library + user-event (jsdom), mocked `fetch` |
| CI/CD | GitHub Actions builds, tests and deploys to GitHub Pages |

## How it works
```
src/
  lib/types.ts            Holding, MarketCoin, Totals… (shared types)
  lib/portfolio.ts        pure logic: merge buys, convert currency, rows, totals, 7-day history, sort, parse input
  lib/coingecko.ts        typed API client with friendly errors (429 → "rate limit")
  lib/format.ts           Intl number formatting (money, percent)
  store/usePortfolio.ts   Zustand store: holdings, currency, theme, undo; persisted to localStorage
  hooks/useMarketData.ts  TanStack Query hooks: useMarkets, useRates, useCoinSearch (debounced)
  components/             SummaryCards, HistoryChart, AllocationChart, HoldingsTable, HoldingDialog, Sparkline…
  App.tsx                 layout, dialogs, import/export
```
- **Two kinds of state, two tools.** What the user owns (holdings, currency, theme) is *client state* in a small Zustand store. Prices are *server state*: TanStack Query owns fetching, caching, polling and retries. Nothing from the API is copied into the store.
- **All money math is pure TypeScript.** `buildRows` and `totals` take holdings + market data and return numbers, so they are unit tested without React. The 24h change in money is derived from each coin's percent change (`value / (1 + pct)` is the value a day ago).
- **7-day chart without an extra request.** `/coins/markets?sparkline=true` already returns ~168 hourly prices per coin. The app multiplies each series by the amount and sums them, aligning series from the newest point because their lengths can differ by a few points.
- **Respecting a free API.** One request per minute for all coins (ids are sorted so the cache key is stable), exchange rates every 10 minutes, search debounced by 350 ms, requests cancelled with `AbortSignal` when the query changes.
- **Untrusted input.** Imported files and `localStorage` go through `parseHoldings`: unknown fields dropped, invalid or duplicate rows removed, only `https:` image URLs kept. React escapes all text.

## Run locally
```bash
npm install
npm run dev        # http://localhost:5173/gunluk-projeler/kripto-portfoy/
npm run build      # type-check + production build into dist/
```

## Tests
```bash
npm test           # 41 tests: money math, currency conversion, parsing, API client, and UI flows
```
UI tests run against a fake CoinGecko (`src/test/fixtures.ts`), so they are fast and do not depend on the network.

---
Not financial advice. Price data by [CoinGecko](https://www.coingecko.com).

Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
