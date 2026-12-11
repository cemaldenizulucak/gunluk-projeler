# JSON Lens · JSON Formatter & Viewer

Paste, open or drop a JSON file and get the exact line and column of any error, a one-click repair for "almost JSON", beautify/minify, and a searchable tree that stays fast on 10,000+ records thanks to virtual scrolling. Built with **Angular** signals and the **Angular CDK**, entirely in the browser.

![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![Signals](https://img.shields.io/badge/Angular-signals-DD0031?logo=angular&logoColor=white)
![Angular CDK](https://img.shields.io/badge/Angular_CDK-virtual_scroll-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-55_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/json-bicimlendirici/

![Screenshot](public/screenshot.png)

## Features
- **Errors you can act on:** a hand-written parser reports `Line 3, column 7: Expected ':' after property name "b"` with the source lines and a caret, plus hints for common mistakes (trailing commas, single quotes, comments, `True`/`None`, leading zeros). "Go to error" puts the cursor on the exact character.
- **Auto-repair** for JS object literals, JSON5-style config and Python dict output: removes comments and trailing commas, quotes property names, converts single quotes and `True/False/None/NaN`. It only offers the button when the result is valid, and lists every fix it made.
- **Tree view** with expand/collapse, "Expand all", search over keys and values (matches highlighted, hidden matches revealed, Enter / ↑ ↓ to step through), and full keyboard control following the WAI-ARIA tree pattern (arrows, Home/End, PageUp/PageDown, Enter).
- **Copy the path** of any node as JSONPath (`$.menu[0]["vegan option"]`) or as a JavaScript accessor, or copy its value.
- **Beautify / minify** with 2 spaces, 4 spaces or tabs and optional deep key sorting; copy or download the result. `Ctrl+Shift+F` formats, `Ctrl+Shift+M` minifies.
- **Large files:** 10k-record sample, files up to 50 MB, parsing is debounced for big inputs, and only visible rows are rendered.
- Stats (keys, objects, arrays, depth, size vs. minified size), **duplicate key** warning, autosave in localStorage, drag and drop, dark/light theme, mobile layout.

## Tech stack
| Area | Choice |
|---|---|
| Framework | Angular 22, standalone components, zoneless change detection, `@if` / `@for` control flow |
| State | Signals: `signal` for input and settings, `computed` for parse result, rows, search, stats, output; `effect` for autosave |
| Components | `input()` / `output()` signal APIs, `viewChild()`, `OnPush` |
| Large lists | Angular CDK `cdk-virtual-scroll-viewport` with a fixed row height |
| Logic | Framework-free TypeScript in `src/app/lib` (parser, repair, tree flattening, search, formatting) |
| Styling | Tailwind CSS 4, class-based dark mode |
| Tests | Vitest (Angular unit-test builder) + TestBed |

## How it works
```
src/app/
├── app.ts / app.html        page: editor, error panel, tree/formatted tabs, stats
├── components/json-tree.ts  virtual-scrolled tree, ARIA tree keyboard model
├── lib/
│   ├── parse.ts             strict recursive-descent JSON parser with line/column errors
│   ├── repair.ts            single-pass "almost JSON" → JSON fixer
│   ├── tree.ts              flatten(), search(), valueAt(), JSONPath helpers
│   ├── format.ts            beautify, minify, deep key sort, stats
│   └── samples.ts           demo data and a seeded 10k-record generator
└── storage.ts               safe localStorage helpers
```
- **Parse once, derive everything.** The text is a signal; the parse result is a `computed`, and the tree rows, search matches, formatted output and stats are `computed`s on top of it. Nothing is recalculated unless its inputs changed.
- **The tree is a flat list.** `flatten()` walks only expanded nodes and returns one row per visible line (with depth for indentation). A flat list is what virtual scrolling needs, so only the ~30 rows on screen exist in the DOM.
- **Expansion state is a `Set` of paths**, not flags on the data. The parsed JSON stays immutable, and "reveal all search matches" is just adding the matches' ancestor paths to the set.
- **Iterative walks** (explicit stacks) for stats, search and flattening, so very deep documents don't overflow the call stack; the recursive parser catches `RangeError` and reports it as a normal error.
- `__proto__` keys are stored with `Object.defineProperty`, so pasted JSON can't change object prototypes.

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
55 tests: the parser against `JSON.parse` and 20 kinds of broken input with exact messages and positions, duplicate keys and `__proto__`, repair of the broken sample and tricky strings, formatting, stats, tree flattening and search, and user flows in the real component (error panel and caret, go to error, auto-repair, format/minify/sort with saved settings, mouse and keyboard tree navigation, search stepping, copying path/JS/value, duplicate warning, empty state, 10k records rendering fewer than 200 rows, theme).

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
