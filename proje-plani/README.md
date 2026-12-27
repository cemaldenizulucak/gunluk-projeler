# Slackline · Gantt Project Planner

A Gantt planner that answers the question behind every delay: does it move the finish date? Link the tasks, see which ones have no slack, and try out a slip before it happens.

![Angular](https://img.shields.io/badge/Angular-22_signals-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-69_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/proje-plani/ (select *Building permit* and move the slider)

![Screenshot](public/screenshot.png)

## Features
- **What if it slips?** Move a slider and see the new finish date, every task that moves and by how much. Nothing is saved until you put it in the plan.
- **Critical path**: tasks without slack are orange. For all others, a thin line shows how far they can slip.
- **Why this date**: every task says what holds it: another task, a date you set, or the project start.
- **Drag** a bar to move it, its end to change the length, or its circle onto another row to link two tasks. The whole plan follows while you drag.
- **Four kinds of dependencies** with waiting time or overlap. A link that would make a loop is refused, and the message names the loop.
- **Working calendar**: choose the working weekdays and add days off. The new finish is shown before you save.
- **Baseline and target date**: how many working days the plan is ahead or behind.
- Phases, milestones, progress, undo and redo, JSON files, CSV export.
- Everything also works from the keyboard. Light and dark theme, phone layout, touch dragging. The plan stays in the browser.

## Tech stack
| Area | Choice |
|---|---|
| UI | Angular 22: standalone components, signals, `linkedSignal`, zoneless |
| Forms | Reactive Forms for the calendar, direct edits in the task panel |
| Language | TypeScript (strict) |
| Chart | Hand-written SVG and Pointer Events, no Gantt or drag library |
| Styling | Tailwind CSS 4, Barlow Semi Condensed (self-hosted) |
| Storage | `localStorage`, validated on load |
| Tests | Vitest, Angular TestBed, jsdom |

## How it works
```
src/app/
├─ engine/            no Angular, no DOM
│  ├─ calendar.ts     dates ↔ working-day numbers
│  ├─ plan.ts         tasks, links, loop check, editing, reading files
│  ├─ schedule.ts     critical path method, slack, what if, drag rules
│  ├─ timeline.ts     header rows and shading
│  ├─ route.ts        the path of an arrow between two bars
│  └─ sample.ts       the example plan
├─ plan-store.ts      signals: plan, undo, preview, what if
├─ export.ts          CSV and downloads
└─ components/        chart, task panel, critical path, dialogs
```
- **Two axes.** The calendar turns every date into a count of working days. Scheduling is then plain integer arithmetic, and weekends and holidays exist only at the edges.
- **Two passes.** Forwards through the links gives the earliest dates, backwards gives the slack. A task without slack is critical.
- **One plan, one schedule on top.** Only the plan is stored. A drag or a "what if" is a second schedule computed next to the saved one, and the difference between the two is what the screen highlights.
- **Dragging sets "not before", never a fixed date.** If the dependencies already hold the task at that day or later, no date is stored, so it keeps following them.

Limits: progress is shown but does not change the dates, there are no people or workloads, and time is counted in whole days.

## Run locally
```bash
npm install
npm start
```

## Tests
```bash
npm test          # 69 tests: calendar, scheduling, editing, UI flows
npm run build     # production build
```
The engine is checked on random plans. 300 of them must match a slow calculation that just pushes tasks to the right until no rule is broken. On another 80, every task is delayed by exactly its slack (the finish must not move) and by one day more (it must move by one).

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
