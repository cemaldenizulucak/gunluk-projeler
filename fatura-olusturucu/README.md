# Invoice Generator

Create professional invoices in the browser: dynamic line items, per-line tax rates, discounts and shipping, a live paper-style preview and a print-ready PDF. Built with **Angular** standalone components, signals and typed Reactive Forms.

![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![Signals](https://img.shields.io/badge/Angular-signals-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![RxJS](https://img.shields.io/badge/RxJS-7-B7178C?logo=reactivex&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-30_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/fatura-olusturucu/

![Invoice Generator screenshot](public/screenshot.png)

## Features
- **Dynamic line items** with a typed `FormArray`: add, duplicate and remove lines; each line has its own quantity, unit price and tax rate.
- **Correct totals:** percent or fixed discount applied before tax and spread across tax rates, tax grouped by rate ("Tax 20% on $2,850.00"), untaxed shipping, cent-accurate rounding.
- **Live preview** that updates as you type, with status badges (draft / sent / paid / overdue) and your own logo.
- **PDF export** through print CSS: only the invoice prints, sized for A4. Pick "Save as PDF" in the print dialog.
- **Saved invoices** in `localStorage`: search, open, copy as a new invoice, delete with undo, outstanding total per currency. Auto-numbering (`INV-2026-0001`, `0002`, …) and the open draft is autosaved.
- **Validation and empty states:** required fields, email format, due date after issue date, oversized logo, storage full.
- Keyboard friendly (`Ctrl/Cmd + S` saves, new lines get focus), light/dark theme, mobile layout with Edit / Preview tabs.

## Tech stack
| Area | Choice |
|---|---|
| Framework | Angular 22, standalone components, zoneless change detection |
| State | Signals (`signal`, `computed`, `effect`, `input()`, `output()`, `viewChild()`) |
| Forms | Typed Reactive Forms (`NonNullableFormBuilder`, `FormArray`, cross-field validator) |
| Styling | Tailwind CSS 4 (PostCSS), print variants, class-based dark mode |
| Tests | Vitest via the Angular unit-test builder, TestBed + jsdom |
| Hosting | GitHub Actions → GitHub Pages |

## How it works
```
src/app/
├── lib/
│   ├── invoice.ts        # domain types + pure calculations (totals, tax, numbering, dates)
│   └── storage.ts        # safe localStorage read/write, validates data read back
├── components/
│   ├── invoice-form.*    # Reactive Form with FormArray line items, logo upload
│   ├── invoice-preview.ts# paper invoice, the only printed element
│   └── invoice-list.ts   # saved invoices, search, outstanding totals
├── invoice-store.ts      # signal-based store (invoices, draft, theme) backed by localStorage
└── app.ts / app.html     # layout, toolbar, keyboard shortcuts, toasts with undo
```
- **Logic is framework-free.** All money maths lives in `lib/invoice.ts` as pure functions, so it is tested without rendering anything.
- **Form → signal → preview.** The form emits its value on every change; the app keeps it in a `signal`, and the preview derives totals with `computed()`. Only what changed re-renders (OnPush + zoneless).
- **Discount before tax.** A fixed discount is spread across lines proportionally, so each tax rate is charged on the discounted amount, which is how real VAT invoices work.
- **Storage is untrusted input.** Data read from `localStorage` is validated field by field; a broken or old record is repaired or dropped instead of crashing the app. A full quota shows an error instead of losing the invoice.
- **PDF without a library.** `print:` utilities hide the editor and an `@page` rule sets A4 margins, so the browser's own "Save as PDF" produces a clean document with selectable text.

## Run locally
```bash
npm install
npm start        # http://localhost:4200
```

## Tests
```bash
npm test         # 30 tests: calculations, storage guards, store, full user flows
npm run build
```

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
