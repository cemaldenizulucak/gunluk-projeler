# Task List Pro

A keyboard-first, accessible task list: type `Send report !high @fri #work` and get a task with a priority, a due date and a tag, then manage everything without touching the mouse. Built with **Angular** signals and **NgRx SignalStore**, saved in the browser.

![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![NgRx SignalStore](https://img.shields.io/badge/NgRx-SignalStore_+_entities-BA2BD2?logo=ngrx&logoColor=white)
![Reactive Forms](https://img.shields.io/badge/Reactive_Forms-typed-DD0031?logo=angular&logoColor=white)
![Accessibility](https://img.shields.io/badge/a11y-ARIA_·_keyboard-0F766E)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-35_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/gorev-listesi-pro/

![Screenshot](public/screenshot.png)

## Features
- **Quick add with a tiny syntax:** `!high` / `!2` / `!l` for priority, `@today`, `@tomorrow`, `@fri`, `@+3`, `@+2w` or `@2027-01-15` for the due date, `#tag` for tags. A live preview shows how the line was understood; anything that does not parse (like `bob@example.com`) stays in the title, so nothing you type is lost.
- **Smart views with live counts:** All open, Today (includes what slipped), Next 7 days, Overdue and Completed, plus tag chips, full-text search, a priority filter and five sort orders (smart = due date, then priority).
- **Keyboard first:** `J`/`K` or arrows to move, `X`/`Space` to complete, `E`/`Enter` to edit, `1`–`3`/`0` for priority, `T`/`M` due today/tomorrow, `Del` to delete, `Z` or `Ctrl+Z` to undo, `N` new task, `/` search, `g` then `t`/`u`/`o`/`d` to jump between views, `?` for the cheat sheet. Shortcuts switch off while you type in a field.
- **Accessible:** roving tabindex on the list (one Tab stop, arrows inside), descriptive row labels for screen readers, a polite live region that announces every change, modal dialogs with `aria-modal`, focus trap, Escape to close and focus returned to where it was, `aria-keyshortcuts` and `aria-invalid` on fields.
- **Edit dialog** with typed Reactive Forms and validation (required, max length, whitespace-only titles rejected).
- **Safe by default:** one-step undo for every change (shown in a toast), clear completed, saved to `localStorage` on every change, corrupted saved entries skipped instead of crashing, JSON export and a validated import that explains what is wrong with a bad file.
- Dark/light theme, mobile layout, example tasks dated relative to today on the first visit.

## Tech stack
| Area | Choice |
|---|---|
| Framework | Angular 22, standalone components, zoneless change detection, `@if` / `@for`, `input()` / `output()` |
| State | NgRx SignalStore: `withEntities` for tasks, `withState` for view/filters/selection/undo, `withComputed` for the visible list and counts, `withMethods` for actions, `withHooks` to load and auto-save |
| Forms | Typed Reactive Forms (`FormGroup` with non-nullable controls) |
| Keyboard | A small framework-free `Keymap` state machine (single keys + `g` chords) |
| Storage | `localStorage` behind an `InjectionToken` (memory implementation in tests); "today" is also a token so tests pin the date |
| Styling | Tailwind CSS 4 (`@tailwindcss/postcss`), dark mode via a class variant |
| Tests | Vitest via the Angular unit-test builder, jsdom, TestBed |

## How it works
```
src/app/
├── lib/                  pure TypeScript, no Angular (unit tested)
│   ├── quick-add.ts      "Title !high @fri #tag" → { title, priority, due, tags }
│   ├── dates.ts          local-date maths, due state, human labels ("3 days overdue")
│   ├── filter.ts         views, search, filters, sort orders, counts, tag counts
│   ├── shortcuts.ts      Keymap: key → action, with the "g then x" chord
│   ├── validate.ts       backup format and import validation
│   └── seed.ts           example tasks relative to today
├── task.store.ts         NgRx SignalStore (entities + state + computed + methods + hooks)
├── storage.ts            TASK_STORAGE and TODAY injection tokens
├── components/           task-item, task-editor, modal (focus trap), shortcut-help
└── app.ts / app.html     layout, quick add, document keydown → Keymap → store
```
- All business rules live in `lib/` as pure functions, so they are tested without TestBed and the store stays thin.
- The store is the single source of truth. Components read signals (`store.visible()`, `store.counts()`) and call methods; nothing else mutates tasks.
- Every mutating method stores a snapshot first, which makes undo one line (`setAllEntities(snapshot)`), and an `effect` in `withHooks` saves the entity list whenever it changes.
- One `document:keydown` listener asks the `Keymap` for an action and runs it, then moves focus to the selected row after the next render (`afterNextRender`), so keyboard and screen-reader users always know where they are.

## Run locally
```bash
npm install
npm start          # http://localhost:4200
npm run build      # production build into dist/
```

## Tests
```bash
npm test
```
35 tests: unit tests for the quick-add parser, date maths, filters and sorting, the keymap and import validation, plus app-level TestBed tests for adding, keyboard navigation, complete/delete/undo, the g-chord views, search and tag filters, the edit dialog with validation, Escape handling, import errors and corrupted storage.

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
