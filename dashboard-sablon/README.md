# Analytics Admin Dashboard

A sales analytics dashboard for a sample SaaS store: KPI cards that compare each period with the one before it, hand-built SVG charts, and a searchable, sortable orders table with CSV export. Built with **Angular** standalone components, signals and `computed` state, with no chart library.

![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![Signals](https://img.shields.io/badge/Angular-signals-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![SVG](https://img.shields.io/badge/Charts-hand--built_SVG-FFB13B?logo=svg&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-25_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/dashboard-sablon/

![Screenshot](public/screenshot.png)

## Features
- **KPI cards**: revenue, orders, average order value and refund rate, each with % change against the previous period of the same length (refund rate going up is shown in red).
- **Filters**: period (7 days, 30 days, 90 days, 12 months), region and channel. Every number, chart and table row updates at once, and the filters are saved on the device.
- **Charts without a library**: a revenue line chart with the previous period as a dashed line, a hover/keyboard tooltip and a nice-rounded axis; a donut for regions; bar lists for channels and products.
- **Orders table**: search by order, customer or product; status filter; sort by any column (`aria-sort`); pagination; an empty state; CSV export of exactly what is filtered.
- **Dark / light theme** that follows the system and is remembered, with no flash on load.
- **Accessible**: keyboard shortcuts (`1`–`4` period, `T` theme), skip link, labelled controls, chart readable with ← → Home End.
- **Mobile-ready**: responsive grid; less important table columns hide on small screens.

## Tech stack
| Area | Choice |
|---|---|
| Framework | Angular 22: standalone components, zoneless change detection, `OnPush` |
| State | Signals: `signal`, `computed`, `linkedSignal`, `effect`, `input()` |
| Language | TypeScript (strict, strict templates) |
| Styling | Tailwind CSS 4 with a class-based dark variant |
| Charts | Hand-written SVG components |
| Data | Seeded generator (2 years, ~6,700 orders), so the demo is the same on every visit |
| Tests | Vitest + jsdom, Angular TestBed |

## How it works
```
src/app/
  lib/
    data.ts            seeded PRNG (mulberry32) and order generator
    metrics.ts         pure functions: periods, KPIs, % change, series, grouping, search, sort, paging, CSV
    format.ts          Intl number and date formatting
  dashboard-store.ts   injectable store: filter signals → computed KPIs/series, saved to localStorage
  components/
    kpi-card.ts        value, delta badge and sparkline
    line-chart.ts      SVG line/area chart with tooltip and keyboard navigation
    donut-chart.ts     SVG donut (stroke-dasharray on a circle with circumference 100)
    bar-list.ts        horizontal bar list
    orders-table.ts    search, status filter, sorting, pagination, CSV export
  app.ts / app.html    layout, filters, keyboard shortcuts
```
- All business logic lives in framework-free functions in `lib/`, so it is unit-tested without Angular.
- The store holds three writable signals (period, region, channel). Everything else is `computed`, so a filter change recalculates only what depends on it.
- The previous period is always the same number of days directly before the current one, which makes the % change fair.
- In the table, `linkedSignal` resets the page to 1 whenever the data, search, status or sort changes.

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
25 tests: data generation, period maths, KPIs, grouping and bucketing, search/sort/paging, CSV escaping, saved-filter validation, and component flows (filters, reset, empty state, sorting, pagination, chart keyboard access, theme, restoring saved filters).

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
