# Kanban Board

A fast, accessible Kanban board that runs entirely in the browser: drag and drop, full keyboard control, search and filters, and local persistence. No framework, no build step, no backend.

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/kanban-pano/

![Screenshot](screenshot.png)

## Features
- **Drag and drop** cards between columns and reorder them inside a column (native HTML5 Drag and Drop API, with a drop indicator).
- **Keyboard friendly:** focus a card and press `←` / `→` to move it, `Enter` to edit, `Delete` to remove; `/` jumps to search.
- **Cards with details:** priority (color coded), description, tags, due date with an *overdue* warning.
- **Search and filters** by text, priority and tag, without breaking the real card order.
- **Persistence:** the board is saved to `localStorage`; **export / import** as JSON (imported files are validated and repaired).
- **Undo** for delete, import and reset; **dark mode** that follows your system setting; **progress bar** for completed work.
- Responsive layout for mobile.

## Tech stack
HTML5, modern CSS (custom properties, grid), vanilla JavaScript (ES modules), Node's built-in test runner.

## How it works
- `src/board.js` is the **pure data layer**: every operation (`addCard`, `moveCard`, `filterCards`, …) takes a board and returns a **new** board. No DOM, no storage, so it is fully unit tested.
- `src/app.js` is the **UI layer**: it keeps one `board` state, calls `commit(next)` after each change, which saves to `localStorage` and re-renders.
- Undo is just a stack of previous immutable board states.
- Data from `localStorage` or an imported file is treated as untrusted: `parseBoard` validates the shape, drops invalid cards, removes duplicates and puts orphan cards back into the first column. All user text is HTML-escaped before rendering.
- When filters are active, the drop position is calculated on visible cards and mapped back to the full column, so hidden cards keep their order.

## Run locally
ES modules need a local server (opening the file directly will not work):
```bash
npx serve .        # or: python -m http.server
```

## Tests
```bash
npm test           # 13 unit tests for the board logic (node --test)
```

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
