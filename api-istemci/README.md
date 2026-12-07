# Pingbox · Mini API Client

A small API client that runs in the browser: build a request with params, headers, variables and a JSON body, send it, and inspect the status, timing, headers and body. History stays between visits.

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![React Hook Form](https://img.shields.io/badge/React_Hook_Form-7-EC5990?logo=reacthookform&logoColor=white)](https://react-hook-form.com)
[![Zod](https://img.shields.io/badge/Zod-4-3E67B1?logo=zod&logoColor=white)](https://zod.dev)
[![Vitest](https://img.shields.io/badge/tested_with-Vitest-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/api-istemci/

![Screenshot](public/screenshot.png)

## Features
- **Request builder:** 7 HTTP methods, URL bar, a **params table that stays in sync with the URL** both ways, headers with an on/off switch per row, and a JSON or text body with a *Format JSON* button.
- **Variables:** write `{{baseUrl}}` or `{{token}}` in the URL, headers or body. Variables are saved and filled in just before sending.
- **Validation before sending** (React Hook Form + Zod): the URL must be http(s), unknown variables are named, header names are checked, and a JSON body must parse. The tab that holds the error opens by itself and shows a red dot.
- **Response viewer:** status badge, time, size in bytes, content type, syntax-highlighted JSON (or raw), response headers and a copy button.
- **Clear error states:** network/CORS errors explain the likely causes, slow requests show a live timer with **Cancel** (AbortController), and requests time out after 30 seconds.
- **History** of the last 50 requests in `localStorage`, searchable (`post users 404`), one click to load a request back.
- **Import cURL** (paste *Copy as cURL* from browser dev tools) and **export** the current request as a cURL command or a `fetch()` call.
- Keyboard first: <kbd>Ctrl</kbd>/<kbd>⌘</kbd> + <kbd>Enter</kbd> sends, tabs follow the WAI-ARIA pattern (arrow keys, Home, End). Dark/light theme and a mobile layout.

## Tech stack
| Area | Choice |
|---|---|
| UI | React 19, TypeScript (strict) |
| Forms | React Hook Form (`useFieldArray`, `FormProvider`) |
| Validation | Zod 4 schema with `superRefine`, plugged in with `@hookform/resolvers` |
| HTTP | Fetch API with `AbortController` for cancel and timeout |
| Styling | Tailwind CSS 4, class-based dark mode |
| Build | Vite |
| Tests | Vitest, React Testing Library, user-event |

## How it works
```
src/
├── App.tsx                 # state: form, variables, history, response; sends requests
├── components/
│   ├── RequestPanel.tsx    # method + URL bar, tabs, URL ⇄ params sync
│   ├── KeyValueEditor.tsx  # params / headers rows (useFieldArray)
│   ├── BodyEditor.tsx      # body type + JSON editor
│   ├── VariablesEditor.tsx # saved {{variables}}
│   ├── CodePanel.tsx       # cURL / fetch snippets
│   ├── CurlImport.tsx      # paste a cURL command
│   ├── ResponsePanel.tsx   # idle / loading / error / result views
│   ├── Sidebar.tsx         # history and examples
│   └── Tabs.tsx            # accessible tabs
├── hooks/usePersistentState.ts  # localStorage state checked with a Zod schema
└── lib/                    # framework-free, unit-tested logic
    ├── schema.ts           # form validation rules
    ├── request.ts          # resolveRequest() and sendRequest()
    ├── variables.ts        # {{variable}} interpolation
    ├── url.ts              # query string parse / build that keeps {{variables}} readable
    ├── curlImport.ts       # shell tokenizer + cURL parser
    ├── snippets.ts         # cURL and fetch code generation
    ├── history.ts, format.ts, examples.ts, types.ts
```
- **One schema, two jobs.** `types.ts` holds Zod shapes. They type the form (`z.infer`) and also validate what is read back from `localStorage`, so old or hand-edited data falls back to defaults instead of crashing the app.
- **Validation runs on what will be sent.** `requestSchema(vars)` fills in `{{variables}}` first, then checks the result. The schema is rebuilt when variables change, so adding a missing variable fixes the error right away.
- **Draft vs. resolved request.** History stores the *draft* (with `{{variables}}`), so a saved request still works after you change `baseUrl`. `resolveRequest()` turns a draft into exactly what goes to `fetch`; the Code tab shows that same object.
- **Cancel and timeout share one `AbortController`.** A flag tells them apart, so the UI can say "timed out" or "cancelled". Answers that arrive after a newer request started are ignored.
- **Browser limits are explained, not hidden:** CORS failures look like a generic `TypeError` in JavaScript, so the error screen lists the likely causes and points to the cURL export.

## Run locally
```bash
npm install
npm run dev
```

## Tests
```bash
npm test        # 46 tests: lib logic + user flows
npm run build   # type check + production build
```
Unit tests cover the URL ⇄ params logic, variables, validation rules, request sending (status, size, network error, timeout, cancel), cURL import and export, history search and JSON highlighting. Component tests drive the app like a user: send a request, keep URL and params in sync, block invalid JSON, add a missing variable, import cURL, reload from history and cancel a slow request.

The examples use free public APIs without keys: [JSONPlaceholder](https://jsonplaceholder.typicode.com), [DummyJSON](https://dummyjson.com) and [httpbin](https://httpbin.org).

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
