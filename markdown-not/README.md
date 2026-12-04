# Margin · Offline Markdown Notes

An offline-first Markdown notebook you can install like an app: live preview, #tags, instant search and everything stored on your device in IndexedDB.

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![PWA](https://img.shields.io/badge/PWA-offline_ready-5A0FC8?logo=pwa&logoColor=white)](https://vite-pwa-org.netlify.app)
[![Dexie](https://img.shields.io/badge/IndexedDB-Dexie_4-1E3A8A)](https://dexie.org)
[![Vitest](https://img.shields.io/badge/tested_with-Vitest-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/markdown-not/

![Screenshot](public/screenshot.png)

## Features
- **Works offline and installs as an app.** A Workbox service worker precaches the app shell; after the first visit it opens without a network. An *Offline* badge shows when the connection drops, and saving keeps working.
- **Live Markdown preview** (GitHub-flavoured: tables, task lists, strikethrough, code blocks) in *Write*, *Split* or *Preview* mode. Task checkboxes in the preview are clickable and update the source.
- **Saved on every keystroke** to IndexedDB through Dexie; the list updates live from a database query.
- **Tags and search:** write `#idea` anywhere in a note. Search matches title and body, ranks title hits higher and understands `#tag` filters (`#work release`). Tag chips toggle filters with one click.
- **Editor helpers:** toolbar and shortcuts for bold, italic, link, headings, quotes and lists; pressing Enter continues a list, an empty item ends it.
- **Pin, delete with undo, import and export:** download a note as `.md`, back up all notes as JSON, import `.md` files or a backup (validated, invalid items skipped).
- **Keyboard first:** `Alt+N` new note, `/` search, `Ctrl+E` editor ↔ preview, `Ctrl+B/I/K` formatting.
- Dark mode, responsive layout (list and editor become separate screens on phones), loading, empty, no-results and storage-error states.

## Tech stack
| Area | Choice |
|---|---|
| UI | React 19 (function components, hooks, `useDeferredValue`, ref as a prop) |
| Language | TypeScript (strict, `noUncheckedIndexedAccess`) |
| Build | Vite 8 (Rolldown) with vendor chunk splitting |
| Styling | Tailwind CSS 4, class-based dark mode, hand-written Markdown typography |
| Storage | IndexedDB via Dexie 4 + `useLiveQuery` (multi-entry `*tags` index) |
| Markdown | react-markdown + remark-gfm (no raw HTML) |
| Offline | vite-plugin-pwa (Workbox `generateSW`, web app manifest) |
| Tests | Vitest + React Testing Library + user-event + fake-indexeddb |
| CI/CD | GitHub Actions builds, tests and deploys to GitHub Pages |

## How it works
```
src/
  lib/notes.ts        pure note logic: title, tags, excerpt, stats, search ranking, backup parsing
  lib/format.ts       pure text transforms: wrap/unwrap selection, line prefixes, list continuation, task toggle
  lib/db.ts           Dexie database, schema and small async repository functions
  hooks/              theme, online status, install prompt, toast
  components/         Sidebar (search, tags, list), Editor (toolbar, textarea, stats), Preview
  App.tsx             wires the live query, selection, shortcuts, import/export and undo
```
- **The database is the single source of truth.** Components never keep a copy of the note list; `useLiveQuery` re-runs the query whenever IndexedDB changes, so a save, pin, import or undo shows up everywhere without manual state syncing.
- **Derived data is stored for indexing.** Title and excerpt are computed on render, but tags are extracted on every save into a `*tags` multi-entry index, so tag lookups do not need to scan note text.
- **Editor logic is framework-free.** Toolbar actions are pure `(text, selection) → (text, selection)` functions, which makes them easy to test and keeps the caret in the right place after formatting.
- **Safe rendering.** Notes are untrusted input: react-markdown does not render raw HTML and strips `javascript:` URLs, and imported backups go through `parseBackup`, which validates every field.
- **Offline:** the service worker precaches the built assets and falls back to `index.html` for navigation; IndexedDB means data never depends on the network.

## Run locally
```bash
npm install
npm run dev        # http://localhost:5173/gunluk-projeler/markdown-not/
npm run build      # type-check + production build (with service worker) into dist/
npm run preview    # serve the build to try offline mode
```

## Tests
```bash
npm test           # 30 tests: note logic, editor transforms and UI flows on a fake IndexedDB
```
UI tests cover first-run seeding, creating and auto-saving a note, search and tag filters, toolbar and shortcut formatting, clickable task checkboxes, delete with undo, pinning, import of `.md` and JSON backups, and XSS-safe rendering.

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
