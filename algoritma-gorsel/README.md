# SortLab · Sorting Algorithm Visualizer

Step through six classic sorting algorithms one operation at a time, with the pseudocode line highlighted and live counters, or race them on the same data to see why Big-O alone does not pick the winner.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Generators](https://img.shields.io/badge/JS-generators-F7DF1E?logo=javascript&logoColor=black)
![Vitest](https://img.shields.io/badge/Vitest-66_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/algoritma-gorsel/

![Screenshot](public/screenshot.png)

## Features
- **Six algorithms**: bubble, selection, insertion, merge, quick (Lomuto) and heap sort, each with pseudocode, best/average/worst complexity, extra space, stability and in-place flags.
- **Step through**: play, pause, step forwards **and backwards**, scrub to any step. The current pseudocode line is highlighted and a caption explains each step ("Compare 69 with 89", "Write 12 to position 3").
- **Race mode**: pick 2–6 algorithms and run them on the same array on one shared clock. Each lane shows progress and counters; a results table ranks them by steps, comparisons, swaps and writes. Try *Nearly sorted*: insertion sort wins and quick sort comes last.
- **Your data**: random, nearly sorted, reversed or few-unique arrays (5–100 items) from a seeded generator, or type your own numbers with clear validation errors.
- **Shareable and remembered**: every setting (mode, algorithm, data, seed, speed) lives in the URL hash and in `localStorage`, so a link reproduces the exact same array.
- **Accessible**: `Space` play/pause, `←`/`→` step (`Shift` ×10), `Home`/`End`, `N` new array; steps are announced to screen readers when you move manually; dark/light theme; reduced-motion aware; works on phones.

## Tech stack
| Area | Choice |
|---|---|
| UI | React 19 with hooks (`useMemo`, custom `usePlayback` hook) |
| Language | TypeScript (strict, `noUncheckedIndexedAccess`) |
| Algorithms | Generator functions (`function*`) that `yield` every compare / swap / write |
| Styling | Tailwind CSS 4, class-based dark mode |
| Build | Vite |
| Tests | Vitest, React Testing Library, user-event |

## How it works
```
src/
  lib/
    types.ts        Step, Frame, AlgorithmInfo types
    algorithms.ts   the six sorts as generators + pseudocode and complexity metadata
    trace.ts        record(): runs a generator and stores one snapshot per step; bar colours
    input.ts        seeded PRNG (mulberry32), array patterns, custom input parsing
    settings.ts     URL hash <-> settings, localStorage
    race.ts         competition ranking (ties share a place)
    describe.ts     human-readable captions
  components/
    SingleView.tsx  bars, transport, counters, pseudocode, algorithm card
    RaceView.tsx    lanes on a shared clock + results table
    Bars.tsx, Transport.tsx, SettingsPanel.tsx
  hooks.ts          usePlayback (interval-driven player), keyboard shortcuts, theme
```
- Each algorithm is a **generator** that sorts its own copy and `yield`s a `Step` (`compare`, `swap`, `write`, `pivot`, `range`, `sorted`) with the pseudocode line it is on. The algorithm code reads like a normal sort; the visualisation is not mixed into it.
- `record()` replays those steps on a second copy and stores a **snapshot per step** (`Uint16Array` values + sorted mask + counters). Playback is then just `frames[index]`, so stepping back and scrubbing cost the same as stepping forward. Tests check that the replayed array ends sorted, which proves every operation was reported.
- The player advances on a fixed ~60 fps interval and moves several steps per tick at high speed, so 1000 steps/s does not mean 1000 React renders per second.
- Race mode records every lane up front and drives them with one index; finished lanes freeze on their last frame.
- All algorithm, trace, input and settings code is framework-free TypeScript and unit tested without a browser.

## Run locally
```bash
npm install
npm run dev
```

## Tests
```bash
npm test         # 66 unit and component tests
npm run build    # type check + production build
```

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
