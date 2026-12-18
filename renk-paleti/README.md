# PaletteLab · Color Palette Generator

Generate harmonious colour palettes in a perceptual colour space, lock the colours you like, check every pair against WCAG contrast rules, preview how people with colour blindness see them and export ready-to-paste CSS.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![OKLCH](https://img.shields.io/badge/colour_space-OKLCH-8B5CF6)
![WCAG](https://img.shields.io/badge/WCAG-2.2_contrast-0F766E)
![Vitest](https://img.shields.io/badge/Vitest-61_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/renk-paleti/

![Screenshot](public/screenshot.png)

## Features
- **Generate with Space**: seven modes (auto, analogous, complementary, triadic, split complementary, monochrome, random). Colours are created in **OKLCH**, so lightness steps look even, then gamut-mapped into sRGB.
- **Lock what you like**: locked colours never change, and the first locked colour becomes the base hue, so new colours harmonise with it. `1`–`8` lock from the keyboard.
- **Edit directly**: click any hex to type a new one (3 or 6 digits, invalid input is flagged and never applied), reorder, add up to 8 or remove down to 2 colours. Every edit can be undone and redone (`Ctrl+Z`, `Ctrl+Shift+Z`).
- **WCAG 2.2 contrast checker**: a matrix of every text/background pair (plus white and black) with ratio and AAA / AA / AA Large / Fail badges, a live text preview and a "hide failing pairs" filter. Ratios are rounded *down* so a failing 4.499 never shows as 4.50.
- **Colour blindness preview**: simulate protanopia, deuteranopia, tritanopia and achromatopsia (Machado et al. 2009 matrices) without touching the real values.
- **Export**: CSS custom properties, a Tailwind v4 `@theme` block in `oklch()`, SCSS, JSON (hex, rgb, oklch) or a plain list, with human names (`--color-teal`). Copy uses the Clipboard API and falls back to selecting the code if the browser blocks it.
- **Details for one colour**: HEX / RGB / OKLCH with copy buttons, contrast on white and black, and a 9-step shade scale you can click to use.
- **Keeps your work**: saved palettes and the current palette live in `localStorage` (validated on load, corrupt data falls back safely), and the URL hash (`#264653-2a9d8f-…`) makes every palette a shareable link.
- **Accessible and responsive**: labelled controls, `aria-pressed` toggles, a polite live region for status messages, dark/light theme, vertical swatches on phones.

## Tech stack
| Area | Choice |
|---|---|
| UI | React 19 with hooks (`useReducer`, custom hooks for shortcuts, theme and toasts) |
| Language | TypeScript (strict, `noUncheckedIndexedAccess`) |
| Colour maths | Hand-written: sRGB ↔ linear ↔ OKLab ↔ OKLCH, gamut mapping, WCAG luminance, CVD simulation |
| Styling | Tailwind CSS 4, class-based dark mode |
| Browser APIs | Clipboard API, `localStorage`, `history.replaceState` |
| Build | Vite |
| Tests | Vitest, React Testing Library, user-event |

## How it works
```
src/
  lib/
    color.ts      hex parsing, OKLab/OKLCH conversion, gamut mapping, WCAG contrast
    generate.ts   seeded PRNG, harmony rules, palette generation, shade scale
    palette.ts    pure reducer with undo/redo history (50 steps)
    cvd.ts        colour vision deficiency simulation
    names.ts      nearest colour name in OKLab, CSS-safe unique slugs
    export.ts     CSS / Tailwind / SCSS / JSON / list output
    storage.ts    validated localStorage and URL hash encoding
  components/     Swatch, ContrastGrid, DetailPanel, ExportPanel, SavedPanel, Icons
  hooks.ts        useTheme, useToast, useShortcuts, copyText
  App.tsx         wires state, persistence and layout together
```
- **Perceptual generation**: random RGB values give muddy palettes because RGB distance is not what the eye sees. The generator picks hue offsets for the chosen harmony and spreads lightness evenly in OKLCH. Colours outside sRGB keep their lightness and hue and lose chroma (binary search) instead of being clipped, which is how CSS Color 4 maps colours.
- **One reducer, free undo**: every palette edit is an action on a pure reducer that pushes the previous palette onto a capped history stack. Locking is deliberately not an undo step.
- **Deterministic randomness**: `generatePalette` takes the random function as an argument. The app passes `Math.random`; tests pass a seeded `mulberry32` so results are reproducible.
- **WCAG done carefully**: contrast is computed from relative luminance exactly as in WCAG 2.x, levels are decided on the unrounded value, and the display rounds down.
- All colour, generation, export and storage code is framework-free TypeScript and unit tested without a browser.

## Run locally
```bash
npm install
npm run dev
```

## Tests
```bash
npm test         # 61 unit and component tests
npm run build    # type check + production build
```

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
