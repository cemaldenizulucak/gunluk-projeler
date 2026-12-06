# Heatfield · Crypto Market Heatmap

A live heatmap of the top 100 cryptocurrencies: each tile is sized by 24h volume or market cap and coloured by its 1h, 24h or 7d price change.

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![D3](https://img.shields.io/badge/D3-treemap-F9A03C?logo=d3dotjs&logoColor=white)](https://d3js.org/d3-hierarchy/treemap)
[![TanStack Query](https://img.shields.io/badge/TanStack_Query-5-FF4154?logo=reactquery&logoColor=white)](https://tanstack.com/query)
[![Vitest](https://img.shields.io/badge/tested_with-Vitest-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/piyasa-isi-haritasi/

![Screenshot (sample data)](public/screenshot.png)

## Features
- **Squarified treemap** of the top 25 / 50 / 100 coins. Size by **24h volume** or **market cap**; colour by **1h, 24h or 7d** change on a diverging red–grey–green scale (the scale widens for longer periods: ±2%, ±8%, ±20%).
- **Live data** from the free CoinGecko API, refreshed every minute with TanStack Query. The last good answer is cached in `localStorage`, so the map appears instantly on the next visit and still works when the API is rate limited or offline (with a "could not refresh" notice).
- **Market summary:** cap-weighted market move, breadth bar (coins up / down / flat), top gainer and loser, total market cap and volume.
- **Coin details** panel: price, 1h/24h/7d changes, market cap, volume and volume-to-cap ratio.
- **Find a coin:** type a symbol or name (`/` focuses the box); other tiles fade out, Enter opens the first match.
- **Keyboard first:** the map uses a roving tabindex. Arrow keys move to the nearest tile in that direction (the treemap is not a grid, so this is a small geometry function), Home/End jump to the biggest/smallest tile, Enter opens details, Escape closes them.
- USD / EUR / TRY, hide-stablecoins filter, dark / light theme; every choice is remembered.
- Loading, error-with-retry, stale-data and no-match states; responsive layout from phone to wide screen.

## Tech stack
| Area | Choice |
|---|---|
| UI | React 19 (function components, hooks, `useMemo`, roving tabindex) |
| Language | TypeScript (strict, `noUncheckedIndexedAccess`) |
| Layout maths | `d3-hierarchy` (squarified treemap), `d3-scale` + `d3-interpolate` (Lab colour scale) |
| Data | TanStack Query 5 (polling, `initialData` from cache, retry) |
| Styling | Tailwind CSS 4, class-based dark mode |
| Build | Vite 8 |
| Tests | Vitest, React Testing Library, user-event; Playwright smoke run on the built site |

## How it works
```
src/
├─ lib/
│  ├─ coingecko.ts   fetch + validation, friendly errors, localStorage snapshot
│  ├─ market.ts      pure logic: filter, treemap layout, colour scale, summary, arrow-key neighbour
│  └─ format.ts      prices, compact numbers, percentages, "x min ago"
├─ hooks/            useMarkets (TanStack Query), useSettings, useElementSize (ResizeObserver), useTheme
├─ components/       Heatmap, SummaryBar, CoinPanel, Legend, Segmented
└─ App.tsx           wires settings → data → layout → view
```
- **D3 does the maths, React does the DOM.** `d3-hierarchy` only computes rectangles; React renders each tile as a real `<button>`, so focus, screen-reader labels and click handling come for free instead of being bolted onto SVG.
- **The layout follows the container.** A `ResizeObserver` measures the map box and the treemap is recomputed (memoised) only when the size, coins or metric change.
- **All decisions are pure functions** in `lib/` (layout, colours, breadth, keyboard neighbour), which is why most tests run without rendering anything.
- **Stale-while-revalidate:** the cached snapshot is passed as `initialData` with its real timestamp, so TanStack Query shows it at once and refetches in the background.

## Run locally
```bash
npm install
npm run dev
```

## Tests
```bash
npm test          # 38 unit and component tests
npm run build     # type check + production build
```

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
