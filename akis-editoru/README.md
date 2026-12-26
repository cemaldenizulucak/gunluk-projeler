# Millrace · Node Flow Editor

A visual editor for data flows. Connect nodes that load, filter, join and calculate tables, and watch every result update while you edit.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Zustand](https://img.shields.io/badge/Zustand-5-443E38)
![Vitest](https://img.shields.io/badge/Vitest-115_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/akis-editoru/

![Screenshot](public/screenshot.png)

## Features
- **15 node types**: sample data, your own CSV, sliders, filter, formula column, group, sort, join, totals, math, sentences, charts and table views.
- **Typed wires**: tables, numbers and text have their own colour and shape. While you drag, ports that do not fit fade out, and a wrong port says why, for example *This would make a loop*.
- **Fast building**: drop a wire on empty space to get a list of nodes that fit. New wires fill in sensible columns, so there is a result at once.
- **Live results**: drag a slider on a card and the charts follow. Only nodes that depend on the change are calculated again.
- **Clear errors**: a mistake is shown on the node that has it. Nodes after it say what they are waiting for.
- **Automatic layout**: Arrange places nodes in columns with few crossing wires and no overlaps.
- **Editor basics**: undo and redo, multiple selection, copy and paste, minimap, zoom, pinch on touch screens, light and dark theme.
- **Works without a mouse**: Tab through the nodes, move them with the arrow keys, and connect inputs from a list in the settings.
- **Export**: a standalone SVG picture, or JSON that can be opened again. The current flow is saved in the browser. Nothing is uploaded.

The bakery and weather tables are made-up sample data from a fixed seed.

## Tech stack
| Area | Choice |
|---|---|
| UI | React 19 (`useEffectEvent`, `use`, `memo`), TypeScript (strict), Tailwind CSS 4 |
| Canvas | SVG and pointer events, no graph library |
| State | Zustand (vanilla store, injected through context) |
| Export | The same React components, rendered with `react-dom/server` |
| Build and tests | Vite, Vitest, React Testing Library, user-event |

## How it works
```
src/
├─ engine/              no React, no DOM
│  ├─ nodes.ts          every node type: ports, settings, calculation
│  ├─ graph.ts          connection rules, loops, topological order
│  ├─ runner.ts         runs a flow and reuses earlier results
│  ├─ formula.ts        parser and compiler for column formulas
│  └─ csv.ts            CSV parser with separator detection
├─ flow/
│  ├─ geometry.ts       node sizes, port positions, wire curves
│  ├─ layout.ts         layered automatic layout
│  ├─ viewport.ts       pan, zoom, pinch, fit
│  ├─ wiring.ts         what a dragged wire would connect to
│  └─ file.ts           JSON format and validation
├─ state/store.ts       all editing actions, undo history
└─ components/
   ├─ scene/            cards, wires and charts as plain SVG
   └─ …                 canvas gestures, settings, node list
```
- **Calculation is incremental.** Nodes run in topological order. A node runs again only when its settings object or one of its input values is a different object than last time. Since nothing is mutated, comparing references is enough.
- **Sizes are calculated, not measured.** A node's size follows from its type, so wires, layout, selection and export share one set of pure functions that are tested without a browser.
- **The layout is a small Sugiyama layout**: assign columns, reserve lanes for long wires, reorder to reduce crossings, then move nodes towards their neighbours without overlaps. A test runs it on random graphs.
- **One renderer for screen and file.** Cards use only SVG attributes and CSS variables. The export renders them to a string and writes the real colours in.
- **Formulas are parsed, never passed to `eval`.** A Pratt parser builds a tree and compiles it once into a function that runs for each row.

## Run locally
```bash
npm install
npm run dev
```

## Tests
```bash
npm test          # 115 tests: engine, formulas, layout, gestures, store, files, UI flows
npm run build     # type-check + production build
```

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
