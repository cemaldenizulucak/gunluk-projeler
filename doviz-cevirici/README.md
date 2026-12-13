# Exchange Desk · Currency Converter

Convert between about 30 currencies with live European Central Bank reference rates, keep your favourite pairs one click away and read how a rate moved over the last week, month, quarter or year on a keyboard-friendly chart. Built with **Angular** signals and `rxResource`, entirely in the browser, and it keeps working offline with the last saved rates.

![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![Signals](https://img.shields.io/badge/Angular-signals_+_rxResource-DD0031?logo=angular&logoColor=white)
![RxJS](https://img.shields.io/badge/RxJS-HttpClient-B7178C?logo=reactivex&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-49_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/doviz-cevirici/

![Screenshot](public/screenshot.png)

## Features
- **Live conversion** as you type, in both directions (`1 USD = 34.9705 TRY · 1 TRY = 0.0286 USD`), with each currency's own decimals (JPY has none) and a copy button. The amount field understands `1,234.56`, `1.234,56`, `1 000` and `12,5`, and explains anything it can't read.
- **One request for every pair:** the app loads the EUR-based ECB table once and computes any cross rate from it, so swapping or changing currencies is instant.
- **History chart** (1W / 30D / 3M / 1Y) drawn as a hand-built SVG: green or red by direction, change %, low and high with dates, hover crosshair, and full keyboard reading with ← → Home End plus a screen-reader summary.
- **Saved pairs** with their current rate, one click to load, persisted in localStorage and validated on load.
- **Amount in popular currencies** list; click a row to convert to it.
- **Offline fallback:** after a failed request the last saved rates are used with a clear "Offline: showing saved rates from …" banner and a retry button. Loading skeletons and error states for every request.
- **Shareable links** (`#/USD/TRY/1250`), keyboard shortcuts (`/` amount, `S` swap, `F` save pair), dark/light theme and a mobile layout.

## Tech stack
| Area | Choice |
|---|---|
| Framework | Angular 22, standalone components, zoneless change detection, `@if` / `@for` control flow |
| State | A root `ConverterStore` service with `signal` for inputs, `computed` for rate, result, stats; `effect` for persistence and the URL hash |
| Data | `HttpClient` + RxJS (`timeout`, `catchError`, `tap`) wrapped in `rxResource` for loading / error / reload states |
| API | [Frankfurter](https://frankfurter.dev) (free, no key): `/latest` and open-ended time series `/{start}..` |
| Components | `input()` / `output()` signal APIs, `inject()` |
| Chart | Hand-written SVG geometry (pure functions), no chart library |
| Styling | Tailwind CSS 4 via `@tailwindcss/postcss`, class-based dark mode |
| Tests | Vitest via `ng test`, Angular TestBed, `HttpTestingController` |

## How it works
```
src/app/
├── lib/
│   ├── money.ts        parseAmount, crossRate, formatMoney, formatRate (pure)
│   ├── series.ts       time series → cross-rate points, stats, SVG geometry, dates (pure)
│   └── pairs.ts        favourites (toggle, validate) and #/FROM/TO/amount links (pure)
├── rates.service.ts    HttpClient calls, timeout, friendly errors, offline cache, history cache
├── converter.store.ts  signals + computed + two rxResources (latest rates, history)
├── components/
│   ├── converter-card.ts   amount, currency selects, swap, result, status banners
│   ├── history-chart.ts    range tabs, SVG chart, tooltip, keyboard reading, stats
│   ├── favorites-list.ts   saved pairs
│   ├── quick-table.ts      amount in popular currencies
│   └── currency-select.ts  labelled select with names from Intl.DisplayNames
└── app.ts              layout, theme, shortcuts, hashchange
```
- **Cross rates instead of many requests.** The ECB publishes everything against EUR, so `USD→TRY = rate(TRY) / rate(USD)`. One `/latest` call powers the converter, the saved pairs and the popular-currencies list. History asks only for the non-EUR legs (`symbols=USD,TRY`) and computes the line the same way.
- **`rxResource` for async state.** The store exposes `latest` and `history` resources. `history` re-runs automatically when `from`, `to` or the range signal changes and cancels the previous request; the UI reads `isLoading()`, `status()`, `error()` and calls `reload()` for retry.
- **Offline first-class.** Every successful `/latest` is saved; on a network error the service returns the saved table marked `stale: true` instead of failing, and the UI says so.
- **Business logic is framework-free.** Parsing, rates, statistics and chart geometry are plain TypeScript functions with their own unit tests; components only bind signals.
- **Currency names cost nothing:** `Intl.DisplayNames` gives "Turkish Lira" in the browser, so there is no extra API call.

## Run locally
```bash
npm install
npm start        # http://localhost:4200
npm run build    # production build in dist/
```

## Tests
```bash
npm test
```
49 tests: amount parsing in both decimal styles and invalid input, cross rates and round trips, money and rate formatting, time-series to points, stats, UTC date ranges, chart geometry (including flat and empty lines), favourites validation and hash links, the service against `HttpTestingController` (caching for offline, stale fallback, error mapping, history symbols and cache), and user flows in the real component (default conversion, typing and errors, select and swap with new history request, save/load/remove pairs, offline banner, error with retry, chart stats and keyboard reading, range switch with API error, same-currency state, shared link and shortcuts, popular list, theme).

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
