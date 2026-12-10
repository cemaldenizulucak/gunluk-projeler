# GitHub Profile Viewer

Search any GitHub user and see their profile, every public repository, a language breakdown, the most-starred projects and activity by year.

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![TanStack Query](https://img.shields.io/badge/TanStack_Query-5-FF4154?logo=reactquery&logoColor=white)](https://tanstack.com/query)
[![React Router](https://img.shields.io/badge/React_Router-hash_routing-CA4245?logo=reactrouter&logoColor=white)](https://reactrouter.com)
[![Recharts](https://img.shields.io/badge/Recharts-3-22B5BF)](https://recharts.org)
[![Vitest](https://img.shields.io/badge/tested_with-Vitest-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/github-profil/

![Screenshot](public/screenshot.png)

## Features
- **Search by username, `@handle` or a pasted `github.com/…` link**, with validation against GitHub's username rules before any request is sent. Press `/` anywhere to jump to the search box.
- **Profile card:** avatar, bio, company, location, website, followers and join date.
- **All public repositories** (up to 500, fetched in parallel after reading the `Link` header) with text search over name, description and topics, language filter, five sort orders and fork/archived toggles.
- **Shareable views:** the user and the filters live in the URL, e.g. `#/u/name?lang=Go&sort=stars`.
- **Charts:** language donut (by repo count or by stars; click a language to filter the list), top 5 starred repos, repos created per year. Charts have accessible text equivalents.
- **Real error handling:** loading skeletons, "user not found", rate-limit message with the reset time, offline message, empty states and a live API quota badge.
- Recent searches saved in `localStorage`, cached results (5 minutes) so going back costs no quota, dark/light theme, mobile layout and full keyboard use.

## Tech stack
| Area | Choice |
|---|---|
| UI | React 19 (hooks, lazy routes) |
| Language | TypeScript (strict, `noUncheckedIndexedAccess`) |
| Data fetching | TanStack Query 5 (caching, retries, abort signals) |
| Routing | React Router (hash router, URL search params as state) |
| Charts | Recharts |
| Styling | Tailwind CSS 4, class-based dark mode |
| Build | Vite |
| Tests | Vitest, React Testing Library, user-event, jsdom |
| API | GitHub REST API (public, no key) |

## How it works
```
src/
├── lib/                 pure TypeScript, no React
│   ├── github.ts        fetch wrapper: typed errors, rate-limit headers, Link-header pagination
│   ├── stats.ts         language breakdown, totals, top starred, repos per year, filter + sort
│   ├── username.ts      username / URL parsing and validation
│   ├── format.ts        compact numbers, relative time, safe links
│   └── recent.ts        recent searches in localStorage
├── hooks/               useUser / useRepos (TanStack Query), useRepoFilter (URL state), useTheme
├── components/          ProfileCard, StatTiles, LanguageChart, YearChart, TopRepos, RepoList, …
├── pages/               HomePage, ProfilePage (lazy-loaded), NotFoundPage
└── App.tsx              router + query client
```
- **All logic is framework-free.** Statistics, filtering and API handling are plain functions with unit tests; components only render.
- **Errors are typed.** `GitHubError` has a `kind` (`not_found`, `rate_limited`, `network`, `http`), so the UI shows a specific message and the query layer does not retry answers that will not change.
- **The quota is respected.** The unauthenticated API allows 60 requests an hour, so the app validates input first, caches every profile, fetches the repo list only after the user exists, and shows the remaining quota from the response headers.
- **Filters are URL state**, not component state: a filtered view can be bookmarked or shared, and the back button works.
- **The charting library is code-split**: the home page loads about 110 kB gzipped; the profile page and Recharts load only when a profile is opened.

## Run locally
```bash
npm install
npm run dev
```

## Tests
```bash
npm test        # 67 unit and component tests
npm run build   # type check + production build
```
Component tests run the real router and query client with a stubbed `fetch`, covering search, validation, filtering, chart-to-list filtering, 404, rate limit, recent searches, the `/` shortcut and theme switching.

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
