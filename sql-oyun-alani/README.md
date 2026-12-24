# Rowlight · SQL Playground

A SQL editor that runs a real SQLite database inside the browser. Query sample data or your own CSV and SQLite files, see how a query will run, and get errors that point at the exact word. Nothing is uploaded.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-WebAssembly-003B57?logo=sqlite&logoColor=white)
![CodeMirror](https://img.shields.io/badge/CodeMirror-6-D30707)
![Vitest](https://img.shields.io/badge/Vitest-108_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/sql-oyun-alani/

![Screenshot](public/screenshot.png)

## Features
- **Two sample databases**: a coffee roastery (customers, orders, reviews) and a year of bike sharing with 20,000 trips and daily weather. Both are generated from a fixed seed, so everyone sees the same numbers.
- **Editor that knows the schema**: completes table and column names, marks the statement that `Ctrl` `Enter` will run, and runs a selection or the whole script.
- **Errors with a position**: SQLite only says `near "coffees": syntax error`. Rowlight underlines the word that is wrong and suggests a fix, for example *Did you mean FROM?*
- **Stop button**: the database runs in a Web Worker, so an endless query never freezes the page. Stopping it brings back the last committed data.
- **Your own files**: CSV import with detected separator, column types and Turkish/European decimal commas; open and download `.sqlite` files.
- **Query plans in plain words**: Explain shows each step and says whether it uses an index or reads the whole table.
- **Result grid**: draws only visible rows, sorts by column, works with the arrow keys, and exports CSV, JSON or a copy for spreadsheets.
- **Practice**: 12 tasks from a simple filter to window functions. Your result is compared with the expected one and the feedback says what differs.
- **Kept on your device**: changed databases, drafts and query history survive a reload. Queries can be shared as a link, and a link never runs by itself.

## Tech stack
| Area | Choice |
|---|---|
| UI | React 19 (`useEffectEvent`, `useImperativeHandle`), TypeScript (strict), Tailwind CSS 4 |
| Database | SQLite compiled to WebAssembly (sql.js) in a Web Worker |
| Editor | CodeMirror 6 |
| State | Zustand (vanilla store, injected through context) |
| Large results | TanStack Virtual |
| Storage | IndexedDB for database files, `localStorage` for settings |
| Build and tests | Vite, Vitest, React Testing Library, user-event |

## How it works
```
src/
├─ engine/              no React
│  ├─ engine.ts         runs statements, reads the schema, takes snapshots
│  ├─ worker.ts         the engine inside a Web Worker
│  ├─ client.ts         promise-based calls to the worker, and cancel
│  ├─ tokenizer.ts      SQL tokens, statement splitting
│  ├─ errors.ts         finds the position of an error, suggests a fix
│  ├─ csv.ts            CSV parser, separator and type detection
│  ├─ plan.ts           EXPLAIN QUERY PLAN rows → explained tree
│  └─ compare.ts        compares a practice answer with the solution
├─ data/                seeded sample data, practice tasks
├─ state/store.ts       everything the UI can do, testable without a browser
├─ lib/                 storage, export formats, share links
└─ components/          editor, grid, plan, dialogs, panels
```
- **A running query cannot be interrupted, so Stop ends the worker.** After every committed change the worker hands a copy of the database file to the page. A new worker opens that copy, and the same copy is what IndexedDB stores.
- **Error positions come from the parser itself.** For each place where the reported word occurs, the text up to that word is prepared. A correct prefix gives "incomplete input"; the first one that repeats the original error is the place.
- **Open transactions are not saved.** Snapshots wait for `COMMIT`, and the toolbar says so.
- **Practice answers run with `PRAGMA query_only`**, so a check can never change the data. Rows are compared without regard to order unless the task asks for one.
- **Tests use the real SQLite.** The UI talks to a `DbClient` interface. The app passes in the worker, the tests pass in the same engine without a worker.

## Run locally
```bash
npm install
npm run dev
```

## Tests
```bash
npm test          # 108 tests: engine, error positions, CSV, tasks, worker client, store, UI flows
npm run build     # type-check + production build
```

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
