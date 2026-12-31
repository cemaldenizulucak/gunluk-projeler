# Meanwhile · Offline-First Shared Editor

Two people write in the same text while they are offline. When they reconnect, both copies become the same text without a server deciding who wins, and the app lists the places a person should still check.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![CRDT](https://img.shields.io/badge/CRDT-written_from_scratch-1a49c4)
![Vitest](https://img.shields.io/badge/Vitest-35_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/ortak-metin/ (press *Connect both*, then look at *To check*)

![Screenshot](public/screenshot.png)

## Features
- **Works apart**: take Ada or Ben offline, change both texts, connect again. Nothing is lost and both end with the same text.
- **To check**: letters always merge, meaning does not. The app finds places where both wrote at the same spot, or where one wrote inside text that the other deleted, and settles them with one click.
- **More windows**: *Add a window* opens another person in a new browser window, with live carets.
- **Slow network**: deliver changes after 1 or 3 seconds and watch the copies drift apart and meet again.
- **Undo for one person**: takes back your own changes and leaves everyone else's alone.
- **Replay**: play a copy back change by change and return to any point.
- **Characters**: see what is really stored, deleted characters included.
- Saved in the browser, text export, light and dark theme, phone layout, keyboard and screen reader support.

## Tech stack
| Area | Choice |
|---|---|
| UI | React 19, `useSyncExternalStore` |
| Language | TypeScript (strict) |
| Merging | Own sequence CRDT, based on the [Fugue](https://arxiv.org/abs/2305.00583) algorithm |
| Between windows | BroadcastChannel, Web Locks |
| Storage | localStorage, packed operation log |
| Styling | Tailwind CSS 4, Schibsted Grotesk and Literata (self-hosted) |
| Tests | Vitest, React Testing Library |

## How it works
```
src/
├─ engine/          no React, no DOM
│  ├─ doc.ts        the shared text: characters in a tree, operations, version numbers
│  ├─ edit.ts       what changed in a text field
│  ├─ undo.ts       undo for one person
│  ├─ merge.ts      places to check after a merge
│  └─ codec.ts      packs typed runs for sending and saving
├─ net/
│  ├─ bus.ts        messages between copies
│  ├─ peer.ts       one person: text, connection, caret, undo
│  └─ room.ts       the main window: two people, saving, new text
└─ components/      copies, connection, checks, replay, characters
```
- **No positions, only neighbours.** Each character has a permanent id and hangs to the left or right of another character. "Insert at position 12" would be wrong as soon as someone else types earlier in the text. "Insert after this *n*" stays right.
- **Reconnecting is one question.** Each copy knows how many changes it has seen from each person. It sends these numbers, and the other side answers with exactly what is missing. Late, repeated or shuffled messages do no harm.
- **The two panes have no shortcut.** They talk over the same channel as separate browser windows, so the demo shows the real protocol.
- **Deleted characters stay as markers**, because someone offline may still be writing next to them.

Limits: up to 20,000 characters, plain text, windows of one browser. Markers are never cleaned up. Reaching other devices would need another `Bus`, for example over WebSocket or WebRTC.

## Run locally
```bash
npm install
npm run dev
```

## Tests
```bash
npm test          # 35 tests: engine, protocol, UI flows
npm run build     # type check and production build
```
In 300 random sessions, three people edit with shuffled and repeated messages and must end with the same text. In 60 more they also undo, lose the connection and come back.

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
