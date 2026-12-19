# Regex Tester

Test JavaScript regular expressions live: every match highlighted in the text, capture groups with their positions, a replace preview, a plain-English explanation of the pattern and a library of ready-made patterns. Matching runs in a **Web Worker with a time limit**, so a pattern with catastrophic backtracking is stopped instead of freezing the tab. Built with **Angular** signals and `resource()`.

![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![Signals](https://img.shields.io/badge/signals-resource()_·_linkedSignal-DD0031?logo=angular&logoColor=white)
![Web Worker](https://img.shields.io/badge/Web_Worker-timeout_guard-F59E0B)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-53_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/regex-test/

![Screenshot](public/screenshot.png)

## Features
- **Live matching** as you type the pattern or the test text, with alternating highlight colours, zero-length matches shown as a thin marker, and a status line (match count, group count, time).
- **Flags** `g i m s u y` as toggle buttons with tooltips, or with `Alt`+letter from anywhere. `/` jumps to the pattern field.
- **Matches & groups:** a keyboard-navigable list (arrows, Home/End) with line and column, and for the selected match every numbered and **named group** with its value and span (groups that did not take part are marked). Clicking a match in the text selects it too.
- **Plain-English explanation:** the pattern split into tokens (anchors, classes, groups, lookarounds, quantifiers, backreferences…) with nesting shown by indentation; the meaning changes with the flags (`.` with `s`, `^`/`$` with `m`).
- **Replace preview** with `$1`, `$<name>`, `$&` and `$$`, plus a copy button.
- **JavaScript snippet** (`matchAll`, `exec` or `replace`) ready to paste.
- **Pattern library:** email, URL with named groups, ISO date → DD.MM.YYYY, 24-hour time, IPv4 (0–255 checked), hex colour, strong password with lookaheads, repeated words with a backreference, semantic version, extra whitespace.
- **Safe and persistent:** clear syntax errors (`Unterminated group`…), a 1.5 s limit per run with an explanation of catastrophic backtracking, work saved in `localStorage` (corrupted data ignored), share links that carry the pattern, flags, text and replacement in the URL hash, dark/light theme, mobile layout.

## Tech stack
| Area | Choice |
|---|---|
| Framework | Angular 22, standalone components, zoneless change detection, `@if` / `@for`, `input()` / `output()` / `model()` |
| Async state | `resource()` loads each analysis from the worker and cancels stale runs; `linkedSignal` keeps the last result on screen while the next one runs |
| Background work | Web Worker (`new Worker(new URL(...))`, bundled by the Angular CLI) with a timeout that terminates and recreates it |
| Logic | Framework-free TypeScript in `src/app/lib` (engine, explainer, presets, state) |
| Styling | Tailwind CSS 4 with a small component layer, class-based dark mode |
| Tests | Vitest via `ng test` (unit tests for the logic, TestBed tests for the main flows) |

## How it works
```
src/app/
  app.ts / app.html        page: signals for the inputs, resource() for results, shortcuts, share, theme
  regex-runner.ts          worker pool of one: post a request, resolve or time out (terminate + recreate)
  regex.worker.ts          runs analyze() off the main thread
  storage.ts               localStorage with safe parsing
  components/
    highlighted-text.ts    text split into plain / matched segments
    match-list.ts          listbox of matches + group table
    explain-panel.ts       explained tokens
  lib/
    engine.ts              compile, collect matches (+ group spans via the d flag), replace, segments, snippet
    explain.ts             single-pass regex tokenizer with English descriptions
    presets.ts             pattern library
    state.ts               validation and URL-hash encoding of the editor state
```
- The engine always adds the `d` (hasIndices) flag internally, so every group comes with its exact start/end without re-searching.
- Zero-length matches move `lastIndex` forward by one character (by a whole code point in `u` mode), so patterns like `x*` cannot loop forever.
- The JS regex engine cannot be interrupted, so the only safe way to stop a runaway pattern is to run it in a worker and call `terminate()`. The next keystroke creates a fresh worker.
- Syntax errors are checked synchronously on the main thread (compiling is cheap), so feedback is instant even while a run is pending.
- Without `Worker` (tests, old browsers) the runner falls back to the main thread, so the same code path is tested.

## Run locally
```bash
npm install
npm start        # http://localhost:4200
npm run build    # production build in dist/
```

## Tests
```bash
npm test
```
53 tests: matching with each flag, named/unmatched groups, zero-length and surrogate-pair handling, the match cap, error messages, replace, segments, snippets, the explainer, every library pattern against its sample, state validation and share links; plus component tests for live typing, invalid patterns, flag buttons and `Alt` shortcuts, keyboard and click selection, replace, the library, the explanation, persistence, corrupted storage, shared links, clipboard success/failure and the theme.

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
