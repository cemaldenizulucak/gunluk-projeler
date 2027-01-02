# Latchwork · Logic Circuit Simulator

Build circuits from logic gates, watch signals travel through them tick by tick, and ask why any signal is on or off.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Zustand](https://img.shields.io/badge/Zustand-5-443E38)
![Zod](https://img.shields.io/badge/Zod-4-3E67B1?logo=zod&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-49_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/devre-simulatoru/

![Screenshot](public/screenshot.png)

## Features
- **Real gate delays**: every gate needs at least one tick to answer, so short wrong signals become visible instead of being hidden.
- **"Why is Z off at tick 14?"**: click a signal in the timing diagram to get the chain of causes, numbered in the list and on the circuit.
- **Glitch finder**: flips every switch in every situation, lists the lamps that flicker, and shows the moment it happens.
- **Going back in time**: step to earlier changes, or replay them slowly. The whole circuit shows the levels of that tick.
- **Parts**: turn selected gates into a part and use it again. Open a part to see the live levels of that copy. Parts can hold other parts.
- **Memory**: latches and flip-flops work because signals can also be *unknown*. The truth table marks outputs that depend on the past.
- **Truth table** for up to 8 inputs. Click a row to set the switches.
- **Editor**: automatic right-angled wires, undo and redo, copy and paste, pan, zoom, touch, light and dark theme. Everything can also be done with the keyboard.
- **Sharing**: a link that holds the whole circuit, or a JSON file. Work is saved in the browser. There is no server.

Six examples to start from: a selector that glitches and its repaired version, a 4-bit adder, a memory, a counter made of NAND gates, and a ring that never rests.

## Tech stack
| Area | Choice |
|---|---|
| UI | React 19 (`useEffectEvent`, `useDeferredValue`, `memo`), TypeScript (strict), Tailwind CSS 4 |
| Drawing | SVG and pointer events, no diagram or chart library |
| State | Zustand (vanilla store, passed through context) |
| Files and links | Zod, `CompressionStream` |
| Build and tests | Vite, Vitest, React Testing Library, user-event |

## How it works
```
src/
├─ engine/            no React, no DOM
│  ├─ circuit.ts      circuits, pins, wires, parts
│  ├─ levels.ts       off, on, unknown; what each gate answers
│  ├─ netlist.ts      opens all parts into one flat list of gates
│  ├─ simulator.ts    event-driven simulation with full history
│  ├─ analysis.ts     truth table and glitch finder
│  └─ explain.ts      chain of causes, told for the circuit on screen
├─ editor/            geometry, wire routing, edits, "make part"
├─ state/store.ts     every action, undo, looking back in time
├─ lib/               files, links, autosave
├─ data/              ready-made parts and examples
└─ components/        canvas, timeline, panels
```
- **Events, not frames.** Only gates whose input changed are calculated. All changes of a tick are applied before any gate reads them, so the order of the gates cannot change the result.
- **Each change remembers its cause.** When a gate answers, it stores which input change decided it. "Why" is then a walk back through those links.
- **Parts disappear in the simulator.** The netlist is flat, and a pin inside a copy is looked up by its path. That is how the same drawing can show different levels for each copy.
- **Three levels.** `AND(off, unknown)` is off, but `AND(on, unknown)` is unknown. A memory starts unknown until something sets it, as in real hardware.
- **Wires pick the cheapest of a few shapes.** Crossing a node, lying on another signal or adding a bend costs points.

Delays are whole ticks and the same in both directions. Voltage and setup times are not simulated.

## Run locally
```bash
npm install
npm run dev
```

## Tests
```bash
npm test
```
They add every pair of 4-bit numbers, run the NAND-gate counter past 15, compare truth tables before and after making a part, check that routed wires never lie on top of another signal, and refuse damaged files.

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
