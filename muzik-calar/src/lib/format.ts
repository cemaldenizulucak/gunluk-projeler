/** 75.4 → "1:15", 3725 → "1:02:05". Negative / NaN → "0:00". */
export function formatTime(seconds: number): string {
  const s = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** Spoken form for screen readers: "1 minute 15 seconds". */
export function spokenTime(seconds: number): string {
  const s = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const m = Math.floor(s / 60);
  const r = s % 60;
  const part = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  return m ? `${part(m, 'minute')} ${part(r, 'second')}` : part(r, 'second');
}

export function formatDb(db: number): string {
  if (!Number.isFinite(db)) return '−∞ dB';
  return `${db < 0 ? '−' : ''}${Math.abs(db).toFixed(1)} dB`;
}

const AUDIO_EXT = /\.(mp3|wav|wave|ogg|oga|opus|m4a|aac|flac|webm|weba)$/i;

/** Accepts files the browser labels as audio, or with a known audio extension (some OSes send no MIME type). */
export function isAudioFile(file: { name: string; type: string }): boolean {
  return file.type.startsWith('audio/') || AUDIO_EXT.test(file.name);
}

/** "01 - my_song.final.mp3" → "01 - my song.final". */
export function trackName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
  return base || 'Untitled';
}
