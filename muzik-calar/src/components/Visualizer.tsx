import { useEffect, useRef } from 'react';
import { getEngine } from '../audio/engine';
import { BeatDetector, createBands, measureBands, rangeEnergies, smoothInto, updatePeaks } from '../lib/bands';
import { getPalette } from '../lib/palettes';
import { drawBars, drawRadial, drawWave, type Frame } from '../lib/render';
import { MODES } from '../lib/settings';
import { useReducedMotion } from '../hooks';
import { useSettings } from '../store/settings';
import { usePlayer } from '../store/player';
import { ExpandIcon } from './Icons';

const DRAW = { bars: drawBars, wave: drawWave, radial: drawRadial };

/**
 * The canvas and its animation loop. Per frame: read the analyser → group into log bands →
 * smooth → peaks → beat detection → draw. Nothing here touches React state; the level meters
 * are updated through refs so 60 fps animation never causes 60 renders a second.
 */
export function Visualizer() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const meterRefs = useRef<(HTMLDivElement | null)[]>([]);
  const settings = useSettings();
  const playing = usePlayer((s) => s.playing);
  const track = usePlayer((s) => s.tracks.find((t) => t.id === s.currentId));
  const reduced = useReducedMotion();

  // Live copy of the settings for the loop, so changing a slider does not restart the animation.
  const live = useRef(settings);
  live.current = settings;

  // Keep the canvas backing store matched to its CSS size × devicePixelRatio (sharp on retina).
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(entry.contentRect.width * dpr);
      canvas.height = Math.round(entry.contentRect.height * dpr);
    });
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const engine = getEngine();
    const bins = engine.binCount;
    const freq = new Uint8Array(bins);
    const wave = new Uint8Array(bins * 2);
    let bandCount = 0;
    let bands = createBands(bins, 44100, 1);
    let raw = new Float32Array(0);
    let smooth = new Float32Array(0);
    let peaks = new Float32Array(0);
    let holds = new Float32Array(0);
    const beat = new BeatDetector();
    let pulse = 0;
    let last = performance.now();
    let start = last;
    let frameId = 0;
    let fading = 0;
    const minFrame = reduced ? 1000 / 20 : 0;

    const loop = (now: number) => {
      frameId = requestAnimationFrame(loop);
      if (now - last < minFrame) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = live.current;
      if (s.bars !== bandCount) {
        bandCount = s.bars;
        bands = createBands(bins, engine.sampleRate, bandCount);
        raw = new Float32Array(bandCount);
        smooth = new Float32Array(bandCount);
        peaks = new Float32Array(bandCount);
        holds = new Float32Array(bandCount);
      }
      const ok = engine.frequencyData(freq) && engine.timeData(wave);
      if (!ok) return;
      if (!playing) {
        // Let everything fall to rest for a moment after pause, then stop drawing.
        freq.fill(0);
        wave.fill(128);
        fading += dt;
        if (fading > 1.5) {
          cancelAnimationFrame(frameId);
        }
      }
      measureBands(freq, bands, raw, s.sensitivity);
      smoothInto(smooth, raw, s.smoothing);
      updatePeaks(peaks, holds, smooth, dt);
      const e = rangeEnergies(freq, engine.sampleRate, bins);
      if (!reduced && beat.push(e.bass * s.sensitivity, dt)) pulse = 1;
      pulse = Math.max(0, pulse - dt * 3);
      const frame: Frame = {
        width: canvas.width,
        height: canvas.height,
        bands: smooth,
        peaks: s.peaks ? peaks : null,
        wave,
        bass: Math.min(1, e.bass * s.sensitivity),
        pulse,
        time: (now - start) / 1000,
        stops: getPalette(s.palette).stops,
        mirror: s.mirror,
      };
      DRAW[s.mode](ctx, frame);
      [e.bass, e.mid, e.treble].forEach((v, i) => {
        const el = meterRefs.current[i];
        if (el) el.style.transform = `scaleX(${Math.min(1, v * s.sensitivity * 1.3).toFixed(3)})`;
      });
    };
    frameId = requestAnimationFrame(loop);
    start = performance.now();
    return () => cancelAnimationFrame(frameId);
  }, [playing, reduced, settings.mode]);

  const modeLabel = MODES.find((m) => m.id === settings.mode)?.label ?? '';
  const label = track
    ? `${modeLabel} visualisation of “${track.name}”${playing ? ', playing' : ', paused'}`
    : 'Visualiser, waiting for a track';

  return (
    <div ref={wrapRef} className="viz relative flex min-h-64 flex-1 flex-col overflow-hidden rounded-2xl bg-slate-950 ring-1 ring-slate-800">
      <div className="flex items-center justify-between gap-2 px-3 pt-3">
        <div role="radiogroup" aria-label="Visual mode" className="flex gap-1 rounded-lg bg-white/5 p-1">
          {MODES.map((m, i) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={settings.mode === m.id}
              onClick={() => settings.set({ mode: m.id })}
              className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-400 hover:text-white focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none aria-checked:bg-white/15 aria-checked:text-white"
              title={`${m.label} (${i + 1})`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <span className="ml-auto text-xs text-slate-400 tabular">{track?.tempo ? `${Math.round(track.tempo.bpm)} BPM` : ''}</span>
        <button
          type="button"
          className="grid size-8 place-items-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none"
          onClick={() => toggleFullscreen(wrapRef.current)}
          aria-label="Full screen (F)"
          title="Full screen (F)"
        >
          <ExpandIcon />
        </button>
      </div>
      <canvas ref={canvasRef} role="img" aria-label={label} className="block min-h-0 w-full flex-1" />
      <div className="grid grid-cols-3 gap-3 px-3 pb-3" aria-hidden="true">
        {['Bass', 'Mid', 'Treble'].map((name, i) => (
          <div key={name} className="text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
            {name}
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div
                ref={(el) => {
                  meterRefs.current[i] = el;
                }}
                className="h-full origin-left rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-400"
                style={{ transform: 'scaleX(0)' }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function toggleFullscreen(el: HTMLElement | null) {
  if (!el) return;
  if (document.fullscreenElement) void document.exitFullscreen?.();
  else void el.requestFullscreen?.().catch(() => {});
}
