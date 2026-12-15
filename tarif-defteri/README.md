# Recipe Box

Keep your recipes in the browser, find what you can cook with the ingredients already in your kitchen, scale any recipe to the number of people at the table and turn it into one merged shopping list. Built with **Angular** signals, typed Reactive Forms and the router, and stored locally in **IndexedDB**, with no account and no server.

![Angular](https://img.shields.io/badge/Angular-22-DD0031?logo=angular&logoColor=white)
![Signals](https://img.shields.io/badge/Angular-signals_+_router-DD0031?logo=angular&logoColor=white)
![Reactive Forms](https://img.shields.io/badge/Reactive_Forms-FormArray-DD0031?logo=angular&logoColor=white)
![IndexedDB](https://img.shields.io/badge/IndexedDB-offline_storage-4B5563)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-40_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/tarif-defteri/

![Screenshot](public/screenshot.png)

## Features
- **"What's in my kitchen?"** Type the ingredients you have as chips; recipes are ranked by how much of them you already have, with a coverage bar and the exact list of what is missing. Staples like salt and water never count as missing, and matching is by whole word (`egg` does not match `eggplant`), singular or plural.
- **Search and filters:** free-text search over titles, tags and ingredients (every word must match), tag chips with counts, favourites only, "ready in 15/30/45/60 minutes", and sorting by best match, recently edited, A–Z or quickest. Filters survive opening a recipe and coming back. Press `/` to jump to search.
- **Serving scaler:** change the servings and every amount is recalculated and written the way a cook measures: `1½ cup`, `⅜ cup`, `267 g`, and `1500 g` becomes `1.5 kg`.
- **Smart ingredient parsing:** write `1 1/2 cups flour`, `200g sugar`, `2 tablespoons of olive oil`, `½ lemon` or `Salt, to taste`; the form shows how each line was understood (`→ 1½ cup · flour`). Enter adds a line and pasting a whole list splits it into rows.
- **Merged shopping list:** add any recipe at any serving size. The same ingredient from different recipes is summed even across units (`200 g flour` + `0.5 kg flour` = `700 g flour`), each line shows which recipes need it, and you can tick items, add your own, copy the list as text, and remove bought items with undo.
- **Recipe editor** with validation, reorderable ingredient and step rows, tags, and cooking mode on the recipe page: tick off ingredients and steps as you go. Print-friendly recipe page.
- **Stored in IndexedDB** with six starter recipes on the first visit, delete with undo, JSON backup export and a validated import (merge or replace) that explains every skipped recipe. Falls back to memory with a warning if the browser blocks storage.
- Dark/light theme, mobile layout, hash routes you can bookmark and refresh, labelled controls and keyboard support throughout.

## Tech stack
| Area | Choice |
|---|---|
| Framework | Angular 22, standalone components, zoneless change detection, `@if` / `@for` control flow |
| Routing | Angular Router with lazy-loaded pages, `withHashLocation()` (safe on GitHub Pages), `withComponentInputBinding()` so `:id` arrives as a signal `input()` |
| State | A root `RecipeStore` service: `signal` for recipes, shopping list and filters; `computed` for lookups, tags and counts; `linkedSignal` for per-recipe servings |
| Forms | Typed Reactive Forms (`NonNullableFormBuilder`), `FormArray` for ingredient and step rows, a custom array validator |
| Storage | IndexedDB behind a small promise wrapper, chosen through an `InjectionToken` (memory implementation in tests) |
| Styling | Tailwind CSS 4 (`@tailwindcss/postcss`), dark mode via a class variant |
| Tests | Vitest via the Angular unit-test builder, jsdom, TestBed with the real router |

## How it works
```
src/app/
  lib/                 pure TypeScript, no Angular
    quantity.ts        parse "1 1/2 cups flour", format ½ ⅓ ¾, unit conversion, scaling
    search.ts          text/tag/time filters and "what's in my kitchen" ranking
    shopping.ts        merge ingredients into the list across recipes and units
    validate.ts        read and check backup files, never throws
    seed.ts            starter recipes
  storage.ts           RecipeStorage interface, IndexedDB + memory implementations, DI token
  recipe.store.ts      signals store: CRUD, undo, shopping list, import/export
  pages/               recipe list, recipe detail, recipe form, shopping list, not found
  components/          pantry chip input, backup panel
  app.ts               shell: header, theme, storage warning, toast with undo
```
- All the cooking logic (parsing, scaling, matching, merging) lives in `lib/` as plain functions with their own unit tests; components only wire signals to the template.
- The store updates signals first and writes to IndexedDB in the background, so the UI never waits on the database; a failed write shows a banner instead of losing data silently.
- Shopping items are keyed by ingredient name plus a base unit (`kg` → `g`, `l` → `ml`), which is what makes cross-recipe merging possible; amounts are converted back to a readable unit only when shown.
- Storage is injected through an `InjectionToken`, so tests run the real app against an in-memory implementation of the same interface.

## Run locally
```bash
npm install
npm start          # http://localhost:4200
npm run build      # production build in dist/
```

## Tests
```bash
npm test
```
40 tests: unit tests for parsing, formatting, scaling, search ranking, list merging and backup validation, plus app-level tests that drive the real router and templates (search, kitchen ranking, servings, shopping list, form validation and saving, editing, delete with undo, not-found pages).

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
