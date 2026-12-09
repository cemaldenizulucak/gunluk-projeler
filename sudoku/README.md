# Sudoku Studio · Sudoku with Solver

A Sudoku app with a seeded puzzle generator, pencil notes, explained hints, mistake marking and a backtracking solver that runs in a Web Worker.

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Web Worker](https://img.shields.io/badge/Web_Worker-off--main--thread-5A29E4)](https://developer.mozilla.org/docs/Web/API/Web_Workers_API)
[![Vitest](https://img.shields.io/badge/tested_with-Vitest-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/sudoku/

![Screenshot](public/screenshot.png)

## Features
- **Puzzle generator with four levels.** Every puzzle has exactly one solution. Easy and medium can be solved with simple logic only; hard and expert are checked to need more than that.
- **Seeded and shareable.** The same seed always gives the same puzzle, so a link like `#hard-482913` opens the exact board for a friend. Hand-entered puzzles share as `#p=53..7....`.
- **Explained hints.** A hint first points out a wrong digit, then looks for a cell where only one digit fits, then a digit that fits in only one place of a row, column or box, and says why in plain words.
- **Mistake and conflict marking.** Duplicates in a row, column or box turn red; digits that disagree with the solution are marked as incorrect and counted.
- **Pencil notes** (manual or "auto notes"), which update themselves when you place a digit.
- **One-click solver.** Backtracking with the "fewest options first" heuristic, run in a Web Worker and reported with time and number of guesses. Undo takes the solution back off.
- **Enter your own puzzle** by typing or pasting 81 characters. The solver tells you if it has no solution, more than one, or duplicate digits, and only lets you play proper puzzles.
- Undo/redo, pause (the board is hidden; the clock also stops when the tab is hidden), timer, per-level stats with best times, saved progress in `localStorage`, dark/light theme, mobile number pad and full keyboard control.

## Tech stack
| Area | Choice |
|---|---|
| UI | React 19 (hooks, `useReducer`, `memo`) |
| Language | TypeScript (strict, `noUncheckedIndexedAccess`) |
| Build | Vite 8 (worker bundled with `new Worker(new URL(...), { type: 'module' })`) |
| Styling | Tailwind CSS 4, class-based dark mode |
| Background work | Web Worker with a promise-based client and a main-thread fallback |
| Tests | Vitest, React Testing Library, user-event, jsdom |
| Hosting | GitHub Pages via GitHub Actions |

## How it works
```
src/
├─ lib/
│  ├─ sudoku.ts         grid model: units, peers, candidate bitmasks, conflicts, parsing
│  ├─ solver.ts         backtracking solver (MRV + bitmasks), solution counting, "singles" solver
│  ├─ generator.ts      seeded full grid → remove clues while the solution stays unique
│  ├─ hints.ts          next logical step with a human explanation
│  ├─ game.ts           useReducer state machine: input, notes, undo/redo, hints, win, stats, save/load
│  ├─ share.ts          #level-seed and #p=… links
│  ├─ tasks.ts          the work a worker does (generate / solve)
│  └─ worker-client.ts  postMessage ↔ Promise bridge, falls back to the main thread
├─ workers/solver.worker.ts
├─ components/          Board, NumberPad, Toolbar, EditPanel, StatsCard
├─ hooks/               useTimer, useTheme
└─ App.tsx              layout, keyboard shortcuts, persistence, URL sync
```
- **The model is a flat array of 81 numbers.** Each cell's possible digits are a 9-bit mask, so "what fits here?" is a few bitwise operations.
- **Solver:** depth-first backtracking that always fills the empty cell with the fewest candidates (MRV). Row, column and box usage are kept in 27 masks and updated in place, so there is no copying while searching. It stops after two solutions when checking uniqueness.
- **Generator:** solves an empty grid with a seeded random digit order (mulberry32) to get a full board, then removes clues in a random order, putting one back whenever the puzzle would stop being unique (or, for easy/medium, stop being solvable by singles).
- **State:** all game rules live in a pure reducer (`game.ts`), which makes undo/redo a stack of snapshots and makes every rule easy to unit-test without React.
- **Off the main thread:** generating and solving go through `worker-client.ts`, which tags each request with an id and resolves the matching promise when the worker answers.

## Run locally
```bash
npm install
npm run dev
```

## Tests
```bash
npm test        # 67 tests: solver, generator, hints, reducer, persistence, share links, UI flows
npm run build   # type-check + production build
```

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
