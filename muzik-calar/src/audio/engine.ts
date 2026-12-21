/**
 * Thin wrapper over the Web Audio API.
 *
 *   AudioBufferSourceNode ─┬─▶ GainNode (volume) ─▶ speakers
 *                          └─▶ AnalyserNode (FFT + waveform for the visuals)
 *
 * The analyser taps the signal before the volume, so muting or turning the volume down does not
 * flatten the visualisation. Source nodes are one-shot in Web Audio, so play/seek create a new one
 * and we keep track of the playback position ourselves from `ctx.currentTime`.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private gain: GainNode | null = null;
  private source: AudioBufferSourceNode | null = null;
  private buffer: AudioBuffer | null = null;
  private startedAt = 0;
  private offset = 0;
  private volume = 0.8;
  playing = false;
  /** Called when the current buffer plays to the end (not on pause, stop or seek). */
  onEnded: (() => void) | null = null;

  /** Creates the AudioContext on first use (browsers only allow it to start after a user gesture). */
  private context(): AudioContext {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) throw new Error('This browser does not support the Web Audio API.');
      const ctx = new Ctor();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.55;
      analyser.minDecibels = -90;
      analyser.maxDecibels = -12;
      const gain = ctx.createGain();
      gain.gain.value = this.volume;
      gain.connect(ctx.destination);
      this.ctx = ctx;
      this.analyser = analyser;
      this.gain = gain;
    }
    return this.ctx;
  }

  get sampleRate(): number {
    return this.context().sampleRate;
  }

  get binCount(): number {
    return this.analyser?.frequencyBinCount ?? 1024;
  }

  /** Decodes MP3/WAV/OGG/… bytes. Rejects with the browser's error for unsupported formats. */
  decode(data: ArrayBuffer): Promise<AudioBuffer> {
    return this.context().decodeAudioData(data);
  }

  /** Wraps raw channel data (e.g. the synthesised demo) in an AudioBuffer. */
  fromChannels(channels: Float32Array[], sampleRate: number): AudioBuffer {
    const ctx = this.context();
    const buf = ctx.createBuffer(channels.length, channels[0]?.length ?? 1, sampleRate);
    channels.forEach((ch, i) => buf.copyToChannel(ch as Float32Array<ArrayBuffer>, i));
    return buf;
  }

  load(buffer: AudioBuffer): void {
    this.stopSource();
    this.buffer = buffer;
    this.offset = 0;
    this.playing = false;
  }

  async play(): Promise<void> {
    const ctx = this.context();
    if (!this.buffer) return;
    if (ctx.state === 'suspended') await ctx.resume();
    this.stopSource();
    if (this.offset >= this.buffer.duration) this.offset = 0;
    const src = ctx.createBufferSource();
    src.buffer = this.buffer;
    src.connect(this.gain!);
    src.connect(this.analyser!);
    src.onended = () => {
      // Ignore the "ended" that stop() fires when we pause or seek; only a natural end counts.
      if (this.source !== src) return;
      this.source = null;
      this.playing = false;
      this.offset = 0;
      this.onEnded?.();
    };
    src.start(0, this.offset);
    this.source = src;
    this.startedAt = ctx.currentTime - this.offset;
    this.playing = true;
  }

  pause(): void {
    this.offset = this.currentTime;
    this.stopSource();
    this.playing = false;
  }

  seek(seconds: number): void {
    const d = this.buffer?.duration ?? 0;
    this.offset = Math.min(Math.max(0, seconds), Math.max(0, d - 0.01));
    if (this.playing) void this.play();
  }

  get currentTime(): number {
    if (!this.playing || !this.ctx || !this.buffer) return this.offset;
    return Math.min(this.buffer.duration, this.ctx.currentTime - this.startedAt);
  }

  setVolume(volume: number, muted: boolean): void {
    this.volume = muted ? 0 : volume * volume; // squared: closer to how loudness is perceived
    if (this.gain && this.ctx) this.gain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
  }

  frequencyData(out: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteFrequencyData(out);
    return true;
  }

  timeData(out: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteTimeDomainData(out);
    return true;
  }

  private stopSource(): void {
    const src = this.source;
    this.source = null;
    if (src) {
      try {
        src.stop();
      } catch {
        /* already stopped */
      }
      src.disconnect();
    }
  }
}

let engine: AudioEngine | null = null;
export function getEngine(): AudioEngine {
  return (engine ??= new AudioEngine());
}
