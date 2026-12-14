# Inkboard · Whiteboard

A fast, keyboard-friendly whiteboard: sketch with a pen, draw lines, arrows, rectangles and ellipses, erase whole strokes, move and recolour shapes, and undo any step. The board saves itself in the browser and exports to a crisp PNG.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Canvas API](https://img.shields.io/badge/Canvas-2D_API-E34F26?logo=html5&logoColor=white)
![Zod](https://img.shields.io/badge/Zod-validation-3E67B1?logo=zod&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-41_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/cizim-tahtasi/

![Screenshot](public/screenshot.png)

## Features
- **Tools**: pen, line, arrow, rectangle, ellipse, eraser and select. Hold **Shift** for perfect squares and circles, or lines snapped to 45°.
- **Undo / redo for everything** (draw, erase, move, recolour, delete, clear, import), built with the command pattern. An eraser drag that removes 5 shapes is one undo step.
- **Edit after drawing**: click a shape (or pick it in the shape list) to move it by dragging or with the arrow keys, change its colour, stroke width or fill, or delete it.
- **Theme-aware colours**: the default "ink" colour is dark on the light theme and light on the dark theme, so a drawing stays readable when you switch.
- **Save and share**: autosave in `localStorage`, PNG export cropped to the drawing at 2× resolution, and JSON save/open with validation and clear error messages.
- **Accessible**: every tool has a shortcut (`V P L A R O E`), `Ctrl+Z` / `Ctrl+Shift+Z`, and a shape list that works fully with the keyboard and screen readers.
- **Works on touch**: Pointer Events for mouse, pen and finger; the layout stacks on phones.

## Tech stack
| Area | Choice |
|---|---|
| UI | React 19 with hooks, `useReducer` for the history |
| Language | TypeScript (strict, `noUncheckedIndexedAccess`) |
| Drawing | Canvas 2D API, sized in device pixels for sharp lines |
| Styling | Tailwind CSS 4, class-based dark mode |
| Validation | Zod (saved boards and imported files) |
| Build | Vite |
| Tests | Vitest, React Testing Library, user-event |

## How it works
```
src/
  lib/
    shapes.ts     shape types, geometry, hit-testing, RDP stroke simplification
    history.ts    Command objects (add, remove, move, update, clear, import) + undo/redo stacks
    render.ts     draws shapes on a 2D context, arrowheads, theme colours
    storage.ts    Zod schema, autosave and JSON open/save
    download.ts   PNG export (offscreen canvas) and file download
    tools.ts      tool list and keyboard shortcuts
  components/
    BoardCanvas.tsx  pointer handling, live preview, drawing
    Toolbar.tsx      tools, colours, widths, fill, undo/redo
    LayersPanel.tsx  keyboard-friendly list of shapes
  App.tsx          state, shortcuts, file actions
```
- The board is a plain array of shape **objects** (not pixels), so every shape can be hit-tested, moved, recoloured, saved as JSON and re-rendered at any size.
- Every change is a **Command** with `apply` and `revert`. The history keeps `past` and `future` stacks; a new command clears `future`. Removed shapes remember their stacking index, so undo puts them back in the same order.
- While dragging, the in-progress shape lives in a ref and only the canvas is redrawn; the history changes once, on pointer up.
- Freehand strokes are simplified with **Ramer–Douglas–Peucker** before saving, which keeps the shape but drops most of the points.
- All geometry and history code is framework-free TypeScript, so it is unit tested without a browser.

## Run locally
```bash
npm install
npm run dev
```

## Tests
```bash
npm test         # 41 unit and component tests
npm run build    # type check + production build
```

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
