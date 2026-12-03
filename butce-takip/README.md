# Centwise · Budget & Expense Tracker

Track income and expenses, set monthly budgets per category and see where the money goes, all saved in the browser. Built with **Angular** standalone components, signals and **Reactive Forms**, with hand-built SVG charts and money stored as integer cents.

![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![Signals](https://img.shields.io/badge/Angular-signals-DD0031?logo=angular&logoColor=white)
![Reactive Forms](https://img.shields.io/badge/Reactive_Forms-validated-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-21_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/butce-takip/

![Screenshot](public/screenshot.png)

## Features
- **Add, edit and delete transactions** with a validated Reactive Form: positive amounts with at most 2 decimals, no future dates, category list that switches with income/expense. Deleting shows an **Undo** toast.
- **Month view**: income, expenses, net and savings rate, each compared with the previous month. Move between months with the arrows, the keyboard (← / →) or by clicking a bar in the chart.
- **Monthly budgets** per category with progress bars that turn amber at 80% and red when you go over ("Over by $5.00").
- **Charts without a library**: spending-by-category donut and a 6-month income vs. expense bar chart, both with accessible labels.
- **Search and filter** by text, type and category; **CSV export** of exactly what is listed (formula-injection safe).
- **Saved on the device** (localStorage): transactions, budgets, currency (USD, EUR, GBP, TRY) and theme. Broken or tampered storage is cleaned on load instead of crashing.
- Empty states, a "Load sample data" button, dark/light theme, mobile layout and keyboard shortcuts (`N` new, `T` theme, `Esc` cancel edit).

## Tech stack
| Area | Choice |
|---|---|
| Framework | Angular 22, standalone components, zoneless change detection |
| State | `signal`, `computed`, `effect` in one injectable store |
| Forms | Reactive Forms with custom validators |
| Styling | Tailwind CSS 4, dark mode via a `.dark` class |
| Charts | Hand-written SVG |
| Tests | Vitest (Angular unit-test builder) + TestBed |

## How it works
```
src/app/
├── lib/ledger.ts        pure TypeScript: money parsing, totals, budgets, series, filters, CSV, storage validation
├── lib/format.ts        currency / percent / date formatting (Intl)
├── store.ts             LedgerStore: signals + computed values + effects that persist to localStorage
├── app.ts / app.html    layout, month navigation, keyboard shortcuts, CSV download
└── components/
    ├── tx-form.ts       Reactive Form for add / edit
    ├── tx-list.ts       filters + transaction list
    ├── budget-list.ts   budget bars and inline budget editor
    ├── donut-chart.ts   spending by category (SVG)
    └── month-bars.ts    6-month income vs. expenses (SVG)
```
- **Integer cents everywhere.** `parseAmount("12.5")` returns `1250`; totals never suffer from floating-point drift and formatting happens only at the edge.
- **One store, derived state.** The ledger, budgets and selected month are signals; totals, chart data, budget bars and the filtered list are `computed`, so a change recalculates only what depends on it.
- **Persistence by effect.** `effect()` writes each signal to localStorage; on load, `parseLedger` / `parseBudgets` validate every row and drop anything invalid.
- **Framework-free logic.** Everything that can be wrong (money, months, budgets, CSV) lives in `lib/ledger.ts` and is unit-tested without Angular.

## Run locally
```bash
npm install
npm start        # http://localhost:4200
npm run build
```

## Tests
```bash
npm test         # 21 tests: ledger logic + full user flows with TestBed
```

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
