# Handover · Shift Scheduler

Plans a week of shifts for a team. When a shift stays open, it shows the smallest group of shifts that clash, proves that no plan can fill them all, and lists the single changes that would.

![Angular](https://img.shields.io/badge/Angular-22_signals-DD0031?logo=angular&logoColor=white)
![Angular CDK](https://img.shields.io/badge/Angular-CDK-DD0031?logo=angular&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Web Worker](https://img.shields.io/badge/Web_Worker-planner-555555)
![Vitest](https://img.shields.io/badge/Vitest-27_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/vardiya-plani/ (read why one shift is open, then press *Apply* next to a suggestion)

![Screenshot](public/screenshot.png)

## Features
- **Automatic plan** for rest between shifts, days off, training, weekly hours and days in a row. The weeks before and after count too.
- **Reasons for open shifts**: the smallest set of shifts that cannot all be filled, and how many of them each trained person could take.
- **Suggestions that were tested**: each one is listed only after a fuller plan was found with it.
- **Repair**: when somebody drops out, the plan is fixed with as few changes as possible, and the changes are listed.
- **Fair share**: nights and weekends are balanced over four weeks, in proportion to contract hours. "Rather not" days are respected when possible.
- **Drag and drop**: while you hold a shift, every row says whether that person could take it, or what is in the way. The same list is available by click and keyboard.
- **Locked shifts** that the planner never touches, also when you decide against a rule.
- Your own shifts, skills and staffing per weekday, CSV export, print view, undo and redo, light and dark theme, phone layout. Everything stays in the browser.

## Tech stack
| Area | Choice |
|---|---|
| UI | Angular 22: standalone components, signals, zoneless |
| Drag and drop | Angular CDK |
| Language | TypeScript (strict) |
| Planner | Own code in a Web Worker: simulated annealing and a complete search |
| Styling | Tailwind CSS 4, Asap (self-hosted) |
| Storage | localStorage, checked when it is read |
| Tests | Vitest, Angular TestBed, jsdom |

## How it works
```
src/app/
├─ engine/              no Angular, no DOM
│  ├─ model.ts          team, shifts, and the data of one week for the planner
│  ├─ board.ts          who works when, and every rule
│  ├─ optimise.ts       finds a good plan
│  ├─ prove.ts          shows what is impossible, and the smallest reason
│  ├─ plan.ts           puts both together, tests suggestions
│  ├─ saved.ts          reading saved data, CSV
│  └─ time.ts           days and hours
├─ planner.ts           starts and stops the worker
├─ planner.worker.ts
├─ roster-store.ts      signals: team, weeks, selection, undo
└─ components/          week grid, result, shift and person panels, rules dialog
```
- **Two searches, two jobs.** Annealing finds a good and fair plan quickly, but cannot tell whether a better one exists. The complete search can, and only has to answer yes or no.
- **People running out is seen early.** Before each step of the complete search, a matching between shifts and people checks whether enough people are left at all. Without it, a simple lack of hours would mean trying every order.
- **The reason is made small.** The search starts from the open shift, adds the shifts that get in its way until the group is impossible, and then drops every shift that is not needed for that.
- **Rules live in one place.** The planner, the proof and the text on the screen all ask the same function, so they cannot disagree.

Limits: one shift per person and day, no clock changes, and the plan looks at one week at a time. If the complete search reaches its step limit, the app says that the result is not proven. The rest and hour limits are settings, not legal advice.

## Run locally
```bash
npm install
npm start
```

## Tests
```bash
npm test          # 27 tests: rules, planner, proofs, saved data, UI flows
npm run build     # production build
```
For 250 small random weeks, a slow check tries every possible plan. The planner must leave exactly as many shifts open as the best of them, every reported group must be impossible and stop being so when any one shift is removed, and every suggestion must really help.

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
