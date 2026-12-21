# Daily Projects

[![Build, test & deploy](https://github.com/cemaldenizulucak/gunluk-projeler/actions/workflows/deploy.yml/badge.svg)](https://github.com/cemaldenizulucak/gunluk-projeler/actions/workflows/deploy.yml)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Angular](https://img.shields.io/badge/Angular-signals-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white)

One small but complete web app, built and shipped every day with the stacks companies hire for: **React + TypeScript** and **Angular**. Every project has tests, a CI pipeline and a live demo on GitHub Pages.

**Gallery:** https://cemaldenizulucak.github.io/gunluk-projeler/

| Date | Project | What it does | Tech | Live demo | Code |
|---|---|---|---|---|---|
| 2026-12-21 | **Music Visualizer** | Drop in your own audio files and see them as a log-spaced spectrum with peak caps, an oscilloscope waveform or a radial view, with real-time beat detection; offline tempo (BPM), peak/RMS loudness and a waveform seek bar; a demo track synthesised in code, playlist with reorder and repeat modes, full keyboard control and persisted settings | React 19, TypeScript, Vite, Tailwind CSS, Web Audio API, Canvas, Zustand, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/muzik-calar/) | [muzik-calar](muzik-calar/) |
| 2026-12-20 | **Loan & Mortgage Calculator** | Monthly payment, total interest and payoff date with a yearly/monthly amortization schedule and CSV export; recurring and one-time extra payments that either finish the loan sooner or lower the payment, with interest and time saved; a keyboard-readable SVG balance chart, rate sensitivity and saved scenarios compared side by side | Angular 22 (signals, zoneless), TypeScript, Typed Reactive Forms, SVG, Tailwind CSS, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/kredi-hesap/) | [kredi-hesap](kredi-hesap/) |
| 2026-12-19 | **Regex Tester** | Live regex testing: highlighted matches, numbered and named groups with spans, flag toggles with Alt shortcuts, replace preview, a plain-English token-by-token explanation, a pattern library and share links; matching runs in a Web Worker with a timeout that stops catastrophic backtracking | Angular 22 (signals, resource(), zoneless), TypeScript, Web Worker, Tailwind CSS, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/regex-test/) | [regex-test](regex-test/) |
| 2026-12-18 | **Color Palette Generator** | Space-bar palette generator working in OKLCH: seven harmony modes, colour locking, editable hex with undo/redo, a WCAG 2.2 contrast matrix with live preview, colour-blindness simulation, shade scales and CSS / Tailwind v4 / SCSS / JSON export with named variables; saved palettes and shareable links | React 19, TypeScript, Vite, Tailwind CSS, OKLCH colour maths, Clipboard API, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/renk-paleti/) | [renk-paleti](renk-paleti/) |
| 2026-12-17 | **Task List Pro** | Keyboard-first, accessible task list: quick-add syntax (`!high @fri #work`) with live preview, smart views with counts, search/priority/tag filters and five sorts, full shortcut set with a g-chord, one-step undo, ARIA live announcements, focus-trapped dialogs and validated JSON backup | Angular 22 (signals, zoneless), NgRx SignalStore + entities, TypeScript, Typed Reactive Forms, Tailwind CSS, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/gorev-listesi-pro/) | [gorev-listesi-pro](gorev-listesi-pro/) |
| 2026-12-16 | **Sorting Algorithm Visualizer** | Step through bubble, selection, insertion, merge, quick and heap sort with the pseudocode line highlighted, live counters and step-back/scrubbing, or race them on the same seeded array with a ranked results table; custom input and shareable links | React 19, TypeScript, Vite, Tailwind CSS, generator functions, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/algoritma-gorsel/) | [algoritma-gorsel](algoritma-gorsel/) |
| 2026-12-15 | **Recipe Box** | Recipes stored in IndexedDB: "what's in my kitchen" ranking with missing ingredients, serving scaler with kitchen fractions, smart ingredient parsing, a shopping list that merges across recipes and units, validated forms, undo and JSON backup | Angular 22 (signals, router, zoneless), TypeScript, Typed Reactive Forms, IndexedDB, Tailwind CSS, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/tarif-defteri/) | [tarif-defteri](tarif-defteri/) |
| 2026-12-14 | **Whiteboard / Drawing App** | Canvas whiteboard: pen, line, arrow, rectangle, ellipse and stroke eraser, Shift to snap, select to move/recolour/nudge with arrow keys, undo/redo for every action via the command pattern, autosave, cropped 2× PNG export and validated JSON open/save | React 19, TypeScript, Vite, Tailwind CSS, Canvas API, Zod, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/cizim-tahtasi/) | [cizim-tahtasi](cizim-tahtasi/) |
| 2026-12-13 | **Currency Converter** | Live ECB rates for about 30 currencies: every cross rate from one request, both-direction rates, saved pairs, a 1W–1Y SVG history chart with low/high/change and keyboard reading, offline fallback to saved rates, shareable links and shortcuts | Angular 22 (signals, rxResource, zoneless), TypeScript, HttpClient + RxJS, Tailwind CSS, Frankfurter API, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/doviz-cevirici/) | [doviz-cevirici](doviz-cevirici/) |
| 2026-12-12 | **Habit Tracker** | Habits with flexible schedules: today checklist with progress ring, fair streaks that skip days off, best streak and 30-day rate, a keyboard-driven 12-month SVG heatmap (all habits or one), undo, archive and Zod-validated JSON backup | React 19, TypeScript, Vite, Tailwind CSS, Zustand (persist), Zod, SVG, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/aliskanlik-takip/) | [aliskanlik-takip](aliskanlik-takip/) |
| 2026-12-11 | **JSON Formatter & Viewer** | Paste or drop JSON: exact line/column errors with hints, one-click repair of comments, trailing commas and single quotes, beautify/minify/sort keys, a searchable keyboard-driven tree with JSONPath copy, virtual scrolling for 10k+ records | Angular 22 (signals, zoneless), TypeScript, Angular CDK, Tailwind CSS, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/json-bicimlendirici/) | [json-bicimlendirici](json-bicimlendirici/) |
| 2026-12-10 | **GitHub Profile Viewer** | Search any GitHub user: profile card, all public repos with search/filter/sort kept in the URL, language donut (click to filter), top-starred repos, repos per year, rate-limit aware caching and clear error states | React 19, TypeScript, Vite, Tailwind CSS, TanStack Query, React Router, Recharts, GitHub REST API, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/github-profil/) | [github-profil](github-profil/) |
| 2026-12-09 | **Sudoku with Solver** | Seeded puzzle generator with 4 levels and unique solutions, pencil notes, explained hints, mistake marking, undo/redo, your own puzzles, shareable links and a backtracking solver in a Web Worker | React 19, TypeScript, Vite, Tailwind CSS, Web Worker, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/sudoku/) | [sudoku](sudoku/) |
| 2026-12-08 | **Pathfinding Visualizer** | Draw walls and heavy cells, then watch A*, Dijkstra, BFS and Greedy search on a Canvas: play/pause/step, live re-run on edit, compare-all table, seeded mazes, shareable board links, full keyboard control | React 19, TypeScript, Vite, Tailwind CSS, Zustand, Canvas, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/yol-bulma/) | [yol-bulma](yol-bulma/) |
| 2026-12-07 | **Mini API Client** | In-browser API client: params synced with the URL, headers, {{variables}}, validation before sending, highlighted JSON with timing and size, cancel/timeout, searchable history, cURL import/export | React 19, TypeScript, Vite, Tailwind CSS, React Hook Form, Zod, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/api-istemci/) | [api-istemci](api-istemci/) |
| 2026-12-06 | **Crypto Market Heatmap** | Live heatmap of the top 100 coins: D3 treemap sized by volume or market cap, coloured by 1h/24h/7d change, market breadth, coin details, arrow-key navigation, offline cache | React 19, TypeScript, Vite, Tailwind CSS, D3, TanStack Query, CoinGecko API, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/piyasa-isi-haritasi/) | [piyasa-isi-haritasi](piyasa-isi-haritasi/) |
| 2026-12-05 | **Resume Builder** | Live resume preview in 3 print-ready templates, typed FormArray editor with reorder and validation, resume strength checklist, JSON import/export and A4 PDF | Angular 22 (signals, zoneless), TypeScript, Typed Reactive Forms, Tailwind CSS, print CSS, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/cv-olusturucu/) | [cv-olusturucu](cv-olusturucu/) |
| 2026-12-04 | **Offline Markdown Notes (PWA)** | Installable notes app that works without internet: live Markdown preview, #tags and ranked search, clickable task lists, undo, .md/JSON import and export | React 19, TypeScript, Vite, Tailwind CSS, Dexie (IndexedDB), react-markdown, PWA (Workbox), Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/markdown-not/) | [markdown-not](markdown-not/) |
| 2026-12-03 | **Budget & Expense Tracker** | Income and expenses with validated forms, monthly category budgets with over-limit alerts, SVG charts, undo, CSV export and 4 currencies | Angular 22 (signals, zoneless), TypeScript, Reactive Forms, Tailwind CSS, SVG, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/butce-takip/) | [butce-takip](butce-takip/) |
| 2026-12-02 | **Analytics Admin Dashboard** | Sales dashboard with KPI cards vs. the previous period, hand-built SVG charts, a searchable and sortable orders table, CSV export and dark mode | Angular 22 (signals, zoneless), TypeScript, Tailwind CSS, SVG, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/dashboard-sablon/) | [dashboard-sablon](dashboard-sablon/) |
| 2026-12-01 | **Position Size & Risk Calculator** | Trade sizing from balance, risk and stop: fees included, up to 3 targets with reward:risk, margin, liquidation check, live prices and saved plans | Angular 22 (signals, zoneless), TypeScript, Reactive Forms, HttpClient + RxJS, Tailwind CSS, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/risk-hesaplayici/) | [risk-hesaplayici](risk-hesaplayici/) |
| 2026-11-30 | **Invoice Generator** | Invoices with dynamic line items, per-rate tax, discounts, live preview, saved invoices and PDF export | Angular 22 (signals, zoneless), TypeScript, Reactive Forms, Tailwind CSS, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/fatura-olusturucu/) | [fatura-olusturucu](fatura-olusturucu/) |
| 2026-11-29 | **Crypto Portfolio Tracker** | Live-price portfolio with profit/loss, 24h change, allocation donut, 7-day value chart and 4 currencies | React 19, TypeScript, Vite, Tailwind CSS, TanStack Query, Zustand, Recharts, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/kripto-portfoy/) | [kripto-portfoy](kripto-portfoy/) |
| 2026-11-29 | **Kanban Board** | Drag-and-drop task board with keyboard support, filters, undo, dark mode and JSON import/export | React 19, TypeScript, Vite, Tailwind CSS, dnd-kit, Vitest | [Demo](https://cemaldenizulucak.github.io/gunluk-projeler/kanban-pano/) | [kanban-pano](kanban-pano/) |

## Stacks
| | React projects | Angular projects |
|---|---|---|
| Language | TypeScript (strict) | TypeScript (strict) |
| Framework | React 19, hooks | Angular (standalone components, signals, new control flow) |
| Build | Vite | Angular CLI (esbuild) |
| Styling | Tailwind CSS | Tailwind CSS |
| State / data | useReducer, Zustand, TanStack Query, Dexie (IndexedDB), React Hook Form + Zod | signals, resource / rxResource, RxJS, HttpClient, Angular CDK, NgRx SignalStore, Web Workers |
| Tests | Vitest + React Testing Library | Vitest (Angular unit-test builder) |

## How each project is made
1. Pick an idea from the backlog (`_ofis/fikirler.json`); each idea says whether it is a React or an Angular project. Never the same category two days in a row.
2. Define a small MVP that still feels like a real product: persistence or live data, loading/empty/error states, mobile layout, keyboard access.
3. Build it as a typed, component-based single-page app. No backend; only free, key-less public APIs.
4. Test the logic and the main user flows. No green tests, no release.
5. Document it: every project has its own README with features, architecture notes and a screenshot.
6. Ship it: GitHub Actions runs `scripts/build-site.sh` (install, test, build every project) and deploys the result to GitHub Pages.

## Run a project locally
```bash
cd <project>
npm install
npm run dev      # React (Vite)   ·   npm start for Angular
npm test
```

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
