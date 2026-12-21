# Bandscope · Music Visualizer

Drop in your own audio files and watch them as a live spectrum, an oscilloscope waveform or a radial burst. Each track also gets an offline analysis: tempo (BPM), peak and RMS loudness, and a waveform overview in the seek bar. Everything runs in the browser with the Web Audio API, and no file is ever uploaded.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![Zustand](https://img.shields.io/badge/Zustand-persist-433E38)
![Web Audio API](https://img.shields.io/badge/Web_Audio-API-8B5CF6)
![Canvas](https://img.shields.io/badge/Canvas-2D-E34F26)
![Vitest](https://img.shields.io/badge/Vitest-55_tests-6E9F18?logo=vitest&logoColor=white)

**Live demo:** https://cemaldenizulucak.github.io/gunluk-projeler/muzik-calar/

![Screenshot](public/screenshot.png)

## Features
- **Your own music**: pick or drag-and-drop MP3, WAV, OGG, FLAC or M4A files (drop anywhere on the page). Files are decoded locally; non-audio files and files the browser can't decode get a clear, dismissible error.
- **A demo track with no audio file**: "Night Shift" is synthesised in code (kick, claps, hats, bass, pads and an arpeggio) at 112 BPM, so the app works on first visit and the repo ships no third-party audio.
- **Three visual modes** on a DPR-aware canvas: *Spectrum* (32/64/96 log-spaced bars with falling peak caps and an optional mirrored layout), *Waveform* (oscilloscope with glow) and *Radial* (spokes that breathe with the bass). A real-time beat detector flashes the background, and Bass/Mid/Treble meters sit underneath.
- **Track analysis**: tempo from onset-envelope autocorrelation, sample peak and RMS in dBFS, crest factor, and a 160-bucket waveform overview drawn behind the seek bar.
- **Player**: play/pause, seek, previous (restarts after 3 s, like most players), next, repeat off/all/one, volume with a perceptual curve, mute, reorder and remove tracks.
- **Keyboard first**: `Space`, `←/→` seek, `↑/↓` volume, `N`/`P`, `M`, `R`, `1`/`2`/`3` modes, `F` full screen, `D` demo, `?` help. Shortcuts step aside while a text field, button or slider has focus.
- **Remembers your setup**: mode, colours, sensitivity, smoothing, bars, volume and repeat persist in `localStorage` through a validator, so corrupted values fall back to defaults.
- **Accessible and responsive**: labelled controls, a seek slider that reads "1 minute 15 seconds of 3 minutes", a described canvas, a focus-trapped shortcut dialog, light/dark theme, `prefers-reduced-motion` support and a single-column phone layout.

## Tech stack
| Area | Choice |
|---|---|
| UI | React 19, TypeScript (strict), Tailwind CSS 4 |
| Build | Vite |
| Audio | Web Audio API: `decodeAudioData`, `AudioBufferSourceNode`, `AnalyserNode` (2048-point FFT), `GainNode` |
| Drawing | Canvas 2D, `ResizeObserver` for crisp output on high-DPI screens |
| State | Zustand (player store, persisted settings store) |
| Tests | Vitest, React Testing Library, user-event, jsdom |

## How it works
```
src/
├─ audio/engine.ts        Web Audio wrapper: decode, play/pause/seek, analyser taps
├─ store/player.ts        playlist, current track, file decoding + analysis (Zustand)
├─ store/settings.ts      persisted look & feel, validated on load
├─ lib/
│  ├─ bands.ts            log-spaced bands, attack/release smoothing, peak caps, beat detector
│  ├─ analysis.ts         loudness, waveform overview, tempo estimation
│  ├─ render.ts           drawBars / drawWave / drawRadial (pure canvas functions)
│  ├─ synth.ts            the procedurally generated demo track
│  ├─ palettes.ts, settings.ts, format.ts
└─ components/            Visualizer, Transport, Playlist, SettingsPanel, Dialogs
```
- **Audio graph**: `source → gain → speakers` and `source → analyser`. The analyser taps the signal before the volume, so muting doesn't flatten the visuals. Source nodes are single-use in Web Audio, so play and seek create a new one and the engine tracks position from `AudioContext.currentTime`.
- **From FFT to bars**: the analyser gives 1024 linear bins, but hearing is logarithmic. `createBands` groups bins into log-spaced bands (each at least one bin wide), `smoothInto` rises fast and falls slowly, and `updatePeaks` holds each cap before letting it fall.
- **The animation loop doesn't re-render React**: the loop reads the analyser into reused typed arrays, draws, and moves the level meters through refs. React only re-renders on real state changes; the time display polls the engine four times a second.
- **Tempo detection**: energy in ~4 ms hops → log compression → positive differences (onsets) → light smoothing → autocorrelation over 60–200 BPM lags. A log-Gaussian weight around 120 BPM avoids half/double-tempo errors, and parabolic interpolation refines the winning lag. Tested on click tracks and on the generated demo.
- **Testable by design**: everything except the engine and canvas calls is pure TypeScript. Component tests replace the engine with a fake that has the same surface, since jsdom has no Web Audio.

## Run locally
```bash
npm install
npm run dev
```

## Tests
```bash
npm test          # 55 tests: unit (bands, analysis, renderers, synth, settings) + component flows
npm run build     # type-check + production build
```

---
Built by Cemal Deniz Ulucak with the help of Claude (AI pair programming).
