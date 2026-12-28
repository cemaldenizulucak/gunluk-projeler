# Counterpart · Diff Viewer

Compare two texts or files, see which words changed and which blocks only moved, and build the merged version change by change.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![TanStack Virtual](https://img.shields.io/badge/TanStack-Virtual-FF4154)
![Zustand](https://img.shields.io/badge/Zustand-5-443E38)
![Vitest](https://img.shields.io/badge/Vitest-39_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/metin-karsilastir/

![Screenshot](public/screenshot.png)

## Features
- **Line and word level**: changed lines are matched with their new version, and only the words that differ are marked.
- **Moved blocks**: a block that was cut and pasted elsewhere is shown as moved, with a link to its other end, even if its indentation changed.
- **Merge change by change**: keep old, new or both, with undo and redo. If your choices would lose or double a moved block, the app says so and offers the fix.
- **Large files**: the comparison runs in a Web Worker and only visible lines are rendered. The 50,000 line sample opens at once.
- **Two layouts**: side by side or one column, long lines wrap, unchanged parts fold away, and a strip shows where the changes are.
- **Keyboard**: J and K move between changes, 1, 2 and 3 choose.
- **Output**: copy or save the result, or save a `.patch` that `git apply` accepts.
- **Files as they are**: keeps Windows line endings, reads UTF-16 and Windows-1254, refuses binary files. Drop one or two files anywhere on the window.
- **Private**: nothing is uploaded. Work is kept in the browser, up to 2 million characters.

## Tech stack
| Area | Choice |
|---|---|
| UI | React 19 (`useEffectEvent`, `use`, `memo`), TypeScript (strict), Tailwind CSS 4 |
| Comparison | Own implementation of Myers' algorithm, Web Worker |
| Long lists | TanStack Virtual with measured row heights |
| State | Zustand (vanilla store, injected through context) |
| Build and tests | Vite, Vitest, React Testing Library, user-event |

## How it works
```
src/
├─ engine/             no React, no DOM
│  ├─ myers.ts         the algorithm, on lists of integers
│  ├─ diff.ts          lines to changes: placement, moved blocks, line pairs
│  ├─ inline.ts        changed words within a pair of lines
│  ├─ rows.ts          changes to screen rows, folding
│  ├─ merge.ts         choices to result, check of moved blocks
│  ├─ patch.ts         unified diff output
│  ├─ text.ts          line endings, encodings
│  └─ diff.worker.ts, runner.ts
├─ state/              store, undo history, saving
└─ components/         pages, rows, overview strip
```
- **One algorithm, two levels.** Lines and words are first replaced by integers, so the same function compares files and single lines. It uses the linear-space form of Myers' algorithm, which finds a shortest edit without storing the whole search.
- **Bounded time.** Lines that exist on one side only are removed before the search, which keeps the result exact. If two texts are still too different, the search is cut short, as Git does, and the app says that the result may not be the shortest.
- **Readable placement.** An added function can often start one line earlier or later with the same result. All positions are scored by indentation and empty lines, and the best one is used.
- **Line pairs** come from a small dynamic program that maximises the number of shared words while keeping the order.
- **Outdated work is ended.** A worker can't be interrupted, so when the text changes during a comparison, its worker is terminated and a new one starts.

## Run locally
```bash
npm install
npm run dev
```

## Tests
```bash
npm test          # 39 tests: algorithm, merge, patch, files, UI flows
npm run build     # type-check + production build
```
The algorithm is checked against a textbook longest-common-subsequence table on 1,500 random inputs.

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
