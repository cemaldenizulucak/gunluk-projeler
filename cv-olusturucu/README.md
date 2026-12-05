# Folio · Resume Builder

Fill in a form and watch your resume update live in one of three print-ready templates, then download it as an A4 PDF. Built with **Angular** standalone components, signals and **strictly typed Reactive Forms** (`FormArray` for experience and education), saved in the browser.

![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![Signals](https://img.shields.io/badge/Angular-signals-DD0031?logo=angular&logoColor=white)
![Typed Forms](https://img.shields.io/badge/Reactive_Forms-typed-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-22_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/cv-olusturucu/

![Screenshot](public/screenshot.png)

## Features
- **Live preview** in three templates (Classic, Modern with sidebar, Compact) and five accent colours. The paper is always white, even in dark mode.
- **Typed Reactive Forms** with dynamic `FormArray`s: add, remove and reorder roles and education entries with keyboard-accessible ↑/↓ buttons. Validation for required name, email format and "end date before start date" (group validator, ignored when "I work here now" is ticked).
- **Download PDF** through the browser's print dialog with a dedicated print stylesheet (`@page A4`, no app chrome, colours kept). The sample fits on one page.
- **Resume strength** score with a checklist: summary length, a valid email, bullets with measurable results (numbers), five or more skills, and so on.
- **Autosave** to localStorage, **JSON export/import** (`Ctrl+S` exports) with validation and readable errors for broken files, **Clear with Undo**.
- Starts with a fictional sample so the page is never blank; mobile layout with Edit/Preview tabs and the A4 page scaled to fit; dark/light theme.

## Tech stack
| Area | Choice |
|---|---|
| Framework | Angular 22, standalone components, zoneless change detection, `@if` / `@for` / `@switch` |
| Forms | Typed Reactive Forms (`NonNullableFormBuilder`, `FormArray`, custom and group validators) |
| State | Form as the source of truth → `toSignal` → `computed` preview, strength score and file name; `effect` for autosave |
| Styling | Tailwind CSS 4, CSS variables for the accent colour, print CSS |
| Tests | Vitest + Angular TestBed (22 tests) |
| Hosting | GitHub Pages via GitHub Actions |

## How it works
```
src/app/
├── lib/resume.ts            pure TS: types, sample, date ranges, JSON import/export, strength score
├── resume-form.ts           typed form model, validators, Resume ⇄ form conversion
├── storage.ts               safe localStorage helpers
├── app.ts / app.html        shell: toolbar, design picker, tabs, toast, autosave
└── components/
    ├── resume-editor.ts     the form (FormArray add / move / remove, focus handling)
    ├── resume-preview.ts    the printable page, 3 layouts with @switch and ng-template
    └── strength-card.ts     score bar and checklist
```
- The **Reactive Form is the only source of truth**. `valueChanges` is turned into a signal with `toSignal`, mapped into a plain `Resume` object, and everything else (preview, score, PDF file name, autosave) is `computed` or an `effect` from it.
- All business logic lives in **`lib/resume.ts` without Angular imports**, so it is unit-tested directly. Imported JSON goes through `normalizeResume`, which drops unknown fields, coerces wrong types and caps list sizes, so a hand-edited file cannot break the app.
- **Reordering** removes and re-inserts the same `FormGroup` instead of rebuilding it, so touched/dirty state is kept, then moves keyboard focus to the moved item.
- The preview page is a real 210 mm element. On narrow screens a `ResizeObserver` sets CSS `zoom` so the whole page fits; the print stylesheet resets it.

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
22 tests: date formatting, list parsing, slugs (including Turkish letters), JSON round-trip and bad-file handling, the strength score, and user flows in the real component (typing updates the preview, validation messages, clear + undo, add/reorder/remove roles, template and accent persistence, reload, import).

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
