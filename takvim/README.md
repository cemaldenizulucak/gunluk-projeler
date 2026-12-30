# Standing · Calendar with Recurring Events

A week and month calendar built around the hard part: events that repeat. Change one date, this and all later ones, or the whole series, and see the result before you save it.

![Angular](https://img.shields.io/badge/Angular-22_signals-DD0031?logo=angular&logoColor=white)
![Angular CDK](https://img.shields.io/badge/Angular-CDK-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![IndexedDB](https://img.shields.io/badge/IndexedDB-local_storage-555555)
![Vitest](https://img.shields.io/badge/Vitest-61_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/takvim/ (drag *Climbing* to another hour, then choose *All dates* in the message)

![Screenshot](public/screenshot.png)

## Features
- **Repeat rules**: every *n* days, weeks, months or years, on several weekdays, on "the third Tuesday", "the last Friday" or "the last day", without end, until a date or a number of times.
- **Exceptions**: move or delete a single date, or split the series from one date on. Removed dates stay in the list and can be put back.
- **Live preview**: the calendar shows an edit while you type, together with the next dates and what they overlap.
- **Time zones**: an event is kept in the time of one place. When clocks change there, the app says so and shows the new hour on your side. A second zone can be shown next to the hours.
- **Drag** to create, move and resize. A repeating event moves on that date only; one click in the message widens it to later or all dates.
- **Side-by-side layout** for events that overlap.
- **Calendar files (.ics)**: import and export with rules, exceptions and time zones. Whatever cannot be kept is listed before you import.
- Undo and redo, keyboard control, light and dark theme, phone layout. Everything stays in the browser.

## Tech stack
| Area | Choice |
|---|---|
| UI | Angular 22: standalone components, signals, `linkedSignal`, zoneless |
| Building blocks | Angular CDK: dialog, focus trap, breakpoint observer |
| Language | TypeScript (strict) |
| Dates and zones | Own code on top of `Intl.DateTimeFormat`, no date library |
| Drag and drop | Pointer Events |
| Styling | Tailwind CSS 4, Sofia Sans (self-hosted) |
| Storage | IndexedDB, one record per event |
| Tests | Vitest, Angular TestBed, jsdom, fake-indexeddb |

## How it works
```
src/app/
├─ engine/              no Angular, no DOM
│  ├─ time.ts           civil days, wall time, instants, clock changes
│  ├─ rule.ts           repeat rules → dates
│  ├─ events.ts         series, exceptions, the three kinds of edit
│  ├─ layout.ts         columns for overlapping events, rows for long ones
│  ├─ ics.ts            calendar files, both ways
│  └─ format.ts         dates and rules as text
├─ calendar-store.ts    signals: events, open draft, drag, undo
├─ event-db.ts          IndexedDB
└─ components/          week, month, event panel, sidebar, file dialog
```
- **Two kinds of time.** A date is a whole number of days and an hour is minutes after midnight, both without a zone. They become a point in time only when an event is drawn, using the event's own zone. So "10:00 in New York" stays 10:00 there all year.
- **Nothing is expanded in advance.** Only the rule and its exceptions are stored. The dates are computed for the days on screen, and a rule without a count jumps straight to them.
- **A rule never contradicts its start.** "The third Tuesday" is read from the first date instead of being stored twice, so moving the series moves the pattern.
- **Preview and save are one function.** The open draft goes through the same `applyEdit` as the saved change, so what you see is what is stored.

Limits: no hourly repeats, no invitations or sync, and rules such as "the last working day" are imported as a single event, with a note.

## Run locally
```bash
npm install
npm start
```

## Tests
```bash
npm test          # 61 tests: time zones, rules, edits, layout, files, UI flows
npm run build     # production build
```
400 random rules must give the same dates as a slow check that looks at every single day. After each of 500 random edits, the edited date must be exactly where it was put, and earlier dates must not move. On 300 random days, no two overlapping events may share space.

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
