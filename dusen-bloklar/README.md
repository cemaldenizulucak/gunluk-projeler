# Strata · Falling Blocks Puzzle

A falling-block puzzle where the ground is not solid: clear a layer and any loose rock above it falls, sometimes completing the next layer by itself. Collect crystals to earn a drill, race a 30-layer sprint, play the daily seed, and watch any of your best runs again as an exact replay.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Canvas](https://img.shields.io/badge/Canvas-2D-E34F26)
![Vitest](https://img.shields.io/badge/Vitest-80_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/dusen-bloklar/ (press *Watch a demo* to see a full run in about 30 seconds)

![Screenshot](public/screenshot.png)

## Features
- **Collapsing ground**: after a clear, everything that is no longer connected to the floor falls as a group. If that fills another layer, the chain multiplier goes up.
- **Its own set of rocks**: 11 shapes from 2 to 5 cells on a 9 × 18 board. Small ones plug gaps; the awkward five-cell rocks only join from level 3.
- **Crystals and the drill**: every third rock carries a crystal. Clear four to earn a drill, which bores out a whole column. The rock you were holding comes back afterwards.
- **Three modes**: Marathon (faster every 8 layers), Sprint (30 layers against the clock) and Daily (one seed per day, the same for everyone).
- **Replays**: your top five runs per mode are stored with a full recording, playable at 1×, 2× or 4×.
- **Challenge links**: share a result with its seed, and a friend plays exactly the same rocks.
- **Keyboard and touch**: arrows or WASD, `X`/`Z` to turn, `Space` to drop, `C` for the drill, `P` to pause; on-screen buttons with hold-to-repeat on phones.
- **Considerate details**: pauses when you switch tabs, a landing guide you can turn off, sediment patterns as well as colours, screen-reader announcements for clears, `prefers-reduced-motion` support, light/dark theme, and synthesised sound effects.

## Tech stack
| Area | Choice |
|---|---|
| UI | React 19 (`useSyncExternalStore`, `useEffectEvent`), TypeScript (strict), Tailwind CSS 4 |
| Build | Vite |
| Game | Pure TypeScript engine, fixed 60 steps per second, seeded random numbers |
| Drawing and sound | Canvas 2D, Web Audio API |
| Storage | `localStorage`, validated on load |
| Tests | Vitest, React Testing Library, user-event, jsdom |

## How it works
```
src/
├─ engine/              no React, no DOM
│  ├─ pieces.ts         shapes, matrix rotation, crystals
│  ├─ board.ts          collisions, full rows, flood fill, settling
│  ├─ game.ts           step(state, inputs): rules, scoring, drill, levels
│  ├─ replay.ts         recording format, validation, headless simulation
│  ├─ controls.ts       press/release → per-frame inputs with auto-repeat
│  └─ session.ts        clock, recording, and the store React subscribes to
├─ hooks/               animation frame loop, keyboard
├─ lib/                 canvas drawing, records, settings, links, sound, demo
└─ components/          board, panels, overlays, touch controls
```
- **One pure function runs the game.** `step(state, inputs)` advances exactly 1/60 s. The random generator's state lives inside the game state, so the same seed and inputs always produce the same run.
- **Replays store inputs, not frames.** A recording is a seed plus timed key presses such as `6RcH`. A 30-second run is well under 1 KB, and the engine recomputes the rest.
- **Falling ground is a flood fill from the floor.** Anything the fill does not reach is unsupported and moves down one row; repeat until nothing moves.
- **React does not render 60 times a second.** The canvas reads the engine state directly. The panels subscribe to a small snapshot that is only replaced when a visible number changes.
- **Speed does not depend on the monitor.** Real time is accumulated and spent in whole frames, so 60 Hz and 144 Hz screens play the same game.

## Run locally
```bash
npm install
npm run dev
```

## Tests
```bash
npm test          # 80 tests: engine rules, determinism, replays, session, storage, UI flows
npm run build     # type-check + production build
```

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
