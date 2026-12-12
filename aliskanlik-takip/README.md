# Steady · Habit Tracker

A habit tracker that is fair about streaks: plan each habit for the days you actually mean to do it, tick it off, and watch a 12-month contribution-style heatmap fill up.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Zustand](https://img.shields.io/badge/Zustand-persist-443E38)
![Zod](https://img.shields.io/badge/Zod-validation-3E67B1?logo=zod&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-42_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/aliskanlik-takip/

![Screenshot](public/screenshot.png)

## Features
- **Flexible schedules**: every day, weekdays, 3× a week or any set of days. Days off never break a streak, and a bonus check-in on a day off still counts.
- **Today checklist** with a progress ring, plus a 7-day strip on every habit to fix a missed check-in.
- **Streaks and stats**: current streak (today stays "in progress" until midnight, so the number does not drop to 0 every morning), best streak and 30-day completion rate per habit.
- **SVG heatmap** of the last 12 months for all habits (shaded by share of planned habits done) or for one habit, where clicking a day toggles it. Fully keyboard driven: arrow keys move by day/week, Enter toggles.
- **Saved on the device** with Zustand `persist` (localStorage), **JSON backup** export/import validated with Zod and clear error messages.
- Archive, reorder, delete with **Undo**, sample data, dark/light theme, mobile layout, `N` shortcut for a new habit, accessible dialog with focus trap.

## Tech stack
| Area | Choice |
|---|---|
| UI | React 19, TypeScript (strict) |
| Build | Vite |
| Styling | Tailwind CSS 4 (class-based dark mode) |
| State | Zustand with `persist` middleware |
| Validation | Zod (backup files) |
| Charts | Hand-written SVG (heatmap, progress ring) |
| Tests | Vitest, React Testing Library, user-event |

## How it works
```
src/
├─ lib/
│  ├─ dates.ts      day keys ("YYYY-MM-DD") and calendar maths in UTC
│  ├─ habits.ts     streaks, completion rate, day scores, heatmap layout (pure functions)
│  ├─ backup.ts     Zod schema, export and import
│  └─ sample.ts     seeded demo data
├─ store.ts         Zustand store (add, edit, toggle, archive, reorder, delete + undo)
├─ hooks/           useToday (rolls over at midnight), useTheme
└─ components/      TodayPanel, Heatmap, HabitRow, HabitForm
```
- A day is stored as a local `YYYY-MM-DD` string, not a timestamp. All arithmetic is done in UTC on that key, so DST changes and time zones can't shift a check-in to another day.
- Everything the UI shows (streaks, rates, heatmap levels) is derived from `done: DayKey[]` by pure functions in `lib/`, which are unit tested on their own.
- The heatmap is a single SVG with a roving `tabindex`: only one cell is in the tab order and arrow keys move focus, so the 371 cells cost one Tab stop.
- `useToday` schedules a timer for the next midnight and listens to `visibilitychange`, so a tab left open overnight shows the new day.

## Run locally
```bash
npm install
npm run dev
```

## Tests
```bash
npm test         # 42 unit and component tests
npm run build    # type check + production build
```

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
