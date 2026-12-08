# Pathfinder Lab · Pathfinding Visualizer

Draw walls and heavy cells on a grid, then watch A\*, Dijkstra, breadth-first search and greedy best-first search look for a path, cell by cell.

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Zustand](https://img.shields.io/badge/Zustand-5-443E38)](https://zustand.docs.pmnd.rs)
[![Canvas](https://img.shields.io/badge/HTML5-Canvas-E34F26?logo=html5&logoColor=white)](https://developer.mozilla.org/docs/Web/API/Canvas_API)
[![Vitest](https://img.shields.io/badge/tested_with-Vitest-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/yol-bulma/

![Screenshot](public/screenshot.png)

## Features
- **Four algorithms:** A\* (Manhattan or octile heuristic), Dijkstra, BFS and greedy best-first, each with a one-line explanation of when it is optimal.
- **Draw the board** with mouse, pen or touch: walls, *heavy* cells (cost ×5) and an eraser. Drag the start and goal anywhere. Fast strokes are filled in, so lines have no gaps.
- **Animated search** on a Canvas with play, pause, single step and finish. Explored cells are coloured in the order they were visited, so you can *see* the search shape (A\* aims, Dijkstra spreads).
- **Live mode:** once a search has finished, editing the board or switching algorithm updates the result instantly.
- **Compare all:** runs every algorithm on the same board and shows cells explored, steps, cost and time, marking the cheapest path and the fewest explored cells.
- **Mazes and random boards:** seeded maze generator (randomized depth-first search) and random walls + heavy cells.
- **Share a board** as a link (`#grid=…`, run-length encoded) and keep your last board, settings and theme in `localStorage`.
- **Diagonal moves** on/off (no corner cutting through walls), three board sizes, three speeds.
- **Keyboard first:** arrow keys move a cursor on the board, <kbd>Space</kbd> draws, <kbd>S</kbd>/<kbd>G</kbd> place start/goal; <kbd>R</kbd> run, <kbd>P</kbd> pause, <kbd>C</kbd> clear, <kbd>1</kbd>-<kbd>3</kbd> tools. The cursor cell is read out to screen readers.
- Clear states for "ready", "searching", "path found" and "no path", plus dark/light theme and a mobile layout.

## Tech stack
| Area | Choice |
|---|---|
| UI | React 19, TypeScript (strict) |
| State | Zustand (one store, selectors per component) |
| Rendering | HTML5 Canvas 2D, scaled for high-DPI screens |
| Styling | Tailwind CSS 4 |
| Build | Vite 8 |
| Tests | Vitest, React Testing Library, user-event, jsdom |

## How it works
```
src/
├─ lib/
│  ├─ grid.ts          board model (Uint8Array cells), neighbours, step costs
│  ├─ heap.ts          binary min-heap (priority queue)
│  ├─ algorithms.ts    BFS + one best-first loop for Dijkstra / A* / greedy, compareAll
│  ├─ maze.ts          seeded PRNG, maze generator, random fill
│  ├─ share.ts         run-length board codes for links and storage
│  ├─ draw.ts          paints one animation frame on the canvas
│  └─ store.ts         Zustand store: board, settings, run status, persistence
├─ hooks/useAnimation.ts   requestAnimationFrame loop
└─ components/         GridCanvas, ControlPanel, StatsBar, CompareTable, Legend
```
- **Search is computed once, then replayed.** Running an algorithm returns the full list of visited cells and the path; the animation only moves a frame counter. This keeps the algorithms pure and testable, and makes pause, step and finish trivial.
- **One loop, three algorithms.** Dijkstra, A\* and greedy share the same priority-queue loop and differ only in the ranking: `g`, `g + h` or `h`. Ties are broken by `h`, so A\* heads straight for the goal.
- **Admissible heuristics.** Manhattan distance for 4 directions and octile distance for 8, both never larger than the real cost, so A\* stays optimal. A test checks A\* against Dijkstra on 80 random boards.
- **Canvas instead of thousands of DOM nodes.** A 61×35 board is 2,135 cells; redrawing them on a canvas each frame is cheaper than re-rendering that many elements.
- **Board as bytes.** Cells live in a `Uint8Array` and are updated immutably (copy on edit), which keeps Zustand change detection simple and makes run-length share codes short.

## Run locally
```bash
npm install
npm run dev
```

## Tests
```bash
npm test         # 68 unit and component tests
npm run build    # type check + production build
```
Unit tests cover the grid, heap, all four algorithms (including random-board property checks), maze generation, share codes and the store. Component tests drive the app like a user: mouse strokes, keyboard editing, shortcuts, compare table, theme and sharing.

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
