# Cellgraph · Mini Spreadsheet

A spreadsheet in the browser with its own formula engine. It recalculates only what an edit can affect, and shows you which cells those were, what each formula reads and what depends on it.

![Angular](https://img.shields.io/badge/Angular-22_signals-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-128_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/hesap-tablosu/ (open the *Loan schedule* example and change the amount)

![Screenshot](public/screenshot.png)

## Features
- **Formulas**: 38 functions (`SUMIF`, `VLOOKUP`, `INDEX`/`MATCH`, `PMT`, `IFERROR`, …), ranges, `$A$1` anchors, text and comparison operators, and errors that say what went wrong.
- **Write formulas with the mouse**: click or drag over cells while typing, with matching colours in the grid, function suggestions and argument hints.
- **See the dependencies**: the side panel lists what a cell reads, what uses it, and the order the last edit was recalculated in. Recalculated cells flash.
- **References that survive editing**: copy and fill shift them, cut and paste makes them follow, inserting or deleting rows and columns adjusts them.
- **Works with other programs**: copy and paste tables to and from Excel or Google Sheets, import and export CSV, with or without formulas.
- **Everything can be undone**, including opening an example or importing a file. Work is saved in the browser.
- **Keyboard and screen reader**: full keyboard control, ARIA grid with row and column positions, light and dark theme, phone layout.

The sheet is 26 columns by 200 rows. Dates are treated as text.

## Tech stack
| Area | Choice |
|---|---|
| UI | Angular 22: standalone components, signals, zoneless, `afterRenderEffect` |
| Language | TypeScript (strict) |
| Engine | Plain TypeScript, no parser or spreadsheet library |
| Styling | Tailwind CSS 4 |
| Storage | `localStorage`, validated on load |
| Tests | Vitest, Angular TestBed, jsdom |

## How it works
```
src/app/
├─ engine/              no Angular, no DOM
│  ├─ tokenizer.ts      text → tokens (also used while typing)
│  ├─ parser.ts         tokens → syntax tree (Pratt parser)
│  ├─ evaluate.ts       syntax tree → value
│  ├─ functions.ts      SUM, IF, VLOOKUP, …
│  ├─ calc-order.ts     calculation order and cycles (Tarjan)
│  ├─ sheet.ts          cells, dependency graph, incremental recalculation
│  ├─ rewrite.ts        reference changes for copy, move, insert, delete
│  └─ assist.ts, format.ts, csv.ts, templates.ts
├─ sheet-store.ts       signals around the engine, selection, undo, clipboard
├─ edit-session.ts      the edit in progress, shared by the cell and the formula bar
└─ components/          grid, formula input, suggestions, inspector
```
- **An edit touches only what depends on it.** The engine walks the dependency graph from the changed cells, then sorts just that part.
- **One algorithm gives both the order and the cycles.** Tarjan's strongly connected components come out with dependencies first, and any group of more than one cell is a circular reference. It does not recurse, so a chain through all 5,200 cells is fine.
- **References are rewritten on tokens, not with search and replace.** `"A1"` inside a string stays as it is, and so do your spacing and capitals.
- **Every change is a patch with a before and an after.** Undo is the same code for typing, pasting, deleting rows and importing files.
- **Only visible rows are in the page.** The grid renders the rows near the viewport.

## Run locally
```bash
npm install
npm start
```

## Tests
```bash
npm test          # 128 tests: formulas, recalculation, reference rewriting, CSV, UI flows
npm run build     # production build
```
One test makes 1,600 random edits, circular references included, and checks after each that the incremental result equals a full recalculation.

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
