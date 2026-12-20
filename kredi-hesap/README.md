# Loan & Mortgage Calculator

Monthly payment, a full month-by-month amortization schedule and exactly how much extra or one-time payments save, for any fixed-rate loan.

![Angular](https://img.shields.io/badge/Angular-22_(signals,_zoneless)-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Reactive Forms](https://img.shields.io/badge/Typed_Reactive_Forms-DD0031?logo=angular&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-37_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/kredi-hesap/

![Screenshot](public/screenshot.png)

## Features
- **Instant results** – monthly payment, total interest, total paid, payoff month and a principal/interest split, recalculated on every keystroke.
- **Extra payments** – a recurring monthly extra (from any payment number) plus up to 8 one-time payments; choose *finish sooner* (same payment, fewer months) or *pay less monthly* (same end date, the payment is re-amortized after each extra).
- **Savings at a glance** – interest saved, time saved and the payment drop compared with the same loan without extras.
- **Chart** – hand-built SVG of balance and cumulative interest, with the no-extras loan dashed behind it; hover or focus it and use ←/→ (Shift for single months) with a live-region readout.
- **Amortization schedule** – yearly totals that expand into monthly rows (`aria-expanded`), CSV export.
- **Rate sensitivity** – payment at ±0.5% and ±1% so a variable-rate risk is visible.
- **Scenarios** – save up to 6 named loans, compare them side by side (the cheapest is flagged), load or delete.
- **Validation & resilience** – typed Reactive Forms with field and cross-field errors (`aria-invalid`, `aria-describedby`); results keep showing the last valid loan while a field is being fixed; storage and share links are validated before use.
- Share links (`#p=…&r=…`), autosave, USD/EUR/GBP/TRY, dark/light theme, mobile layout.

## Tech stack
| Area | Choice |
|---|---|
| Framework | Angular 22: standalone components, signals (`signal`, `computed`, `effect`, `input()`, `output()`, `viewChild()`), new control flow, zoneless change detection |
| Forms | Typed Reactive Forms (`NonNullableFormBuilder`, `FormArray`, group validator) |
| Language | TypeScript (strict, strict templates) |
| Styling | Tailwind CSS 4 (class-based dark mode) |
| Charts | Plain SVG, geometry in pure functions |
| Tests | Vitest via the Angular unit-test builder, TestBed |

## How it works
```
src/app/
├── lib/
│   ├── loan.ts        # annuity formula, amortize(), savings, byYear, rate sensitivity, CSV
│   ├── state.ts       # defaults, parseState() validation, share-link encode/decode, scenarios
│   ├── chart.ts       # points, scales, SVG paths, nice axis ticks
│   └── format.ts      # Intl currency formatting, month labels, durations
├── components/
│   ├── loan-form/     # typed Reactive Form → emits only valid LoanState
│   ├── balance-chart/ # SVG chart with pointer + keyboard cursor
│   ├── schedule-table/# yearly/monthly schedule, CSV download
│   └── scenarios/     # save / compare / load
├── storage.ts         # safe localStorage helpers
└── app.ts             # state signal → computed schedules → components
```
- All maths lives in framework-free TypeScript (`lib/`) and is unit-tested against textbook values (e.g. $200,000 at 6% for 30 years = $1,199.10).
- `amortize()` rounds to cents every month like a real statement; the final payment absorbs rounding so the balance ends at exactly 0.
- The form is the only writer: it emits a `LoanState` only when valid, and the app derives everything else with `computed()` signals, so nothing is recalculated twice.
- Anything from `localStorage` or the URL goes through `parseState()`, so a broken link or edited storage can never crash the app.

## Run locally
```bash
npm install
npm start        # http://localhost:4200
```

## Tests
```bash
npm test         # 37 Vitest tests (unit + component)
npm run build
```

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
