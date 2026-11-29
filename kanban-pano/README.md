# Kanban Board

A fast, accessible Kanban board built with **React 19, TypeScript and Tailwind CSS**: drag and drop (mouse and touch), full keyboard control, search and filters, undo, dark mode and local persistence.

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Vitest](https://img.shields.io/badge/tested_with-Vitest-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)
[![dnd-kit](https://img.shields.io/badge/dnd--kit-drag_%26_drop-111827)](https://dndkit.com)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/kanban-pano/

![Screenshot](public/screenshot.png)

## Features
- **Drag and drop** between columns and inside a column, with a floating drag preview (dnd-kit pointer and touch sensors).
- **Keyboard first:** focus a card and press `←` `→` to move it between columns, `↑` `↓` to reorder, `Enter` to edit, `Delete` to remove; `/` jumps to search.
- **Rich cards:** priority stripe, description, tags, due date with an *overdue* warning.
- **Search and filters** by text, priority and tag, without breaking the real card order.
- **Persistence** in `localStorage`, **JSON export / import** (imported files are validated and repaired).
- **Undo** for delete, import and reset; **dark mode** that follows the system and remembers your choice; **progress bar**.
- Responsive, mobile-friendly layout; native `<dialog>` for an accessible modal.

## Tech stack
| Area | Choice |
|---|---|
| UI | React 19 (function components, hooks, `useReducer`) |
| Language | TypeScript (strict, `noUncheckedIndexedAccess`) |
| Build | Vite 8 |
| Styling | Tailwind CSS 4 (class-based dark mode, design tokens in `@theme`) |
| Drag and drop | @dnd-kit/core + @dnd-kit/sortable |
| Tests | Vitest + React Testing Library + user-event (jsdom) |
| CI/CD | GitHub Actions builds, tests and deploys to GitHub Pages |

## How it works
```
src/
  lib/board.ts          pure, typed domain logic (no React): add, move, filter, parse…
  hooks/useBoard.ts     useReducer state + undo stack + localStorage sync
  hooks/useTheme.ts     dark mode
  components/           ColumnView, CardItem, CardDialog, Toolbar, Toast
  App.tsx               wires state, drag and drop and keyboard together
```
- **Domain logic is framework-free.** Every function in `lib/board.ts` takes a board and returns a *new* board. It is unit tested on its own and makes undo trivial: the hook keeps a stack of previous immutable boards.
- **Drag and drop:** moving into another column happens live in `onDragOver` (so the target column makes room), reordering is applied in `onDragEnd`. The drop index is always computed on the *full* column (`dropIndex`), so hidden cards keep their order while filters are active.
- **Untrusted input:** data from `localStorage` or an imported file goes through `parseBoard`, which validates the shape, drops invalid cards, removes duplicates and puts orphan cards back into the first column. React escapes all text, so there is no XSS through card content.
- **Theme without flash:** a tiny inline script applies the saved theme before React mounts.

## Run locally
```bash
npm install
npm run dev        # http://localhost:5173/gunluk-projeler/kanban-pano/
npm run build      # type-check + production build into dist/
```

## Tests
```bash
npm test           # 23 tests: domain logic + UI flows (add, validate, keyboard move, delete/undo, filter)
```

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
