import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { resetPlayer, usePlayer } from './store/player';
import { SETTINGS_KEY, useSettings } from './store/settings';

/**
 * The Web Audio API does not exist in jsdom, so the engine is replaced by a small fake with the
 * same surface. It "decodes" any file into a 20-second 120 BPM click track, except files whose
 * content is "broken", which reject like a real decodeAudioData would.
 */
const fake = vi.hoisted(() => {
  const SR = 8000;
  const makeBuffer = (channels: Float32Array[], sampleRate: number) => ({
    duration: (channels[0]?.length ?? 0) / sampleRate,
    sampleRate,
    numberOfChannels: channels.length,
    getChannelData: (i: number) => channels[i]!,
  });
  const clicks = (seconds: number) => {
    const out = new Float32Array(seconds * SR);
    for (let s = 0; s < out.length; s += SR / 2) for (let i = 0; i < 200 && s + i < out.length; i++) out[s + i] = Math.exp(-i / 40) * (i % 2 ? 0.8 : -0.8);
    return out;
  };
  const engine = {
    playing: false,
    time: 0,
    duration: 0,
    onEnded: null as null | (() => void),
    sampleRate: SR,
    binCount: 1024,
    volume: [0, false] as [number, boolean],
    async decode(data: ArrayBuffer) {
      if (new TextDecoder().decode(data) === 'broken') throw new Error('EncodingError');
      return makeBuffer([clicks(20)], SR);
    },
    fromChannels: (ch: Float32Array[], sr: number) => makeBuffer(ch, sr),
    load(buf: { duration: number }) {
      engine.duration = buf.duration;
      engine.time = 0;
      engine.playing = false;
    },
    async play() {
      engine.playing = true;
    },
    pause() {
      engine.playing = false;
    },
    seek(t: number) {
      engine.time = Math.max(0, Math.min(t, engine.duration));
    },
    get currentTime() {
      return engine.time;
    },
    setVolume(v: number, m: boolean) {
      engine.volume = [v, m];
    },
    frequencyData: () => false,
    timeData: () => false,
  };
  return { engine };
});

vi.mock('./audio/engine', () => ({ getEngine: () => fake.engine }));

const audio = (name: string, body = 'RIFF') => new File([body], name, { type: 'audio/wav' });

beforeEach(() => {
  resetPlayer();
  useSettings.getState().reset();
  fake.engine.playing = false;
  fake.engine.time = 0;
});

async function withDemo() {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('button', { name: /play the demo track/i }));
  await screen.findByRole('button', { name: /play night shift/i });
  return user;
}

async function withFiles(...files: File[]) {
  const user = userEvent.setup({ applyAccept: false });
  render(<App />);
  await user.upload(screen.getAllByTestId('file-input')[0]!, files);
  return user;
}

describe('empty state', () => {
  it('invites the user to add files or play the demo, with controls disabled', () => {
    render(<App />);
    expect(screen.getByText(/drop audio files here/i)).toBeInTheDocument();
    expect(screen.getByText(/never uploaded/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /play \(space\)/i })).toBeDisabled();
    expect(screen.getByRole('slider', { name: 'Seek' })).toBeDisabled();
    expect(screen.getByText('No tracks yet.')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});

describe('demo track', () => {
  it('is generated, analysed and starts playing', async () => {
    await withDemo();
    expect(screen.getByRole('button', { name: /pause \(space\)/i })).toBeInTheDocument();
    expect(fake.engine.playing).toBe(true);
    const stats = screen.getByLabelText('Track analysis');
    expect(within(stats).getByText(/11[12]\.\d BPM/)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /spectrum visualisation of “night shift/i })).toBeInTheDocument();
    expect(screen.getByText(/1 track ·/)).toBeInTheDocument();
  });

  it('is only added once', async () => {
    const user = await withDemo();
    await user.click(screen.getByRole('button', { name: 'Demo' }));
    expect(usePlayer.getState().tracks).toHaveLength(1);
  });
});

describe('adding files', () => {
  it('decodes audio files and lists them with duration and tempo', async () => {
    await withFiles(audio('first_song.wav'), audio('second.wav'));
    const list = await screen.findAllByRole('button', { name: /^play (first song|second)$/i });
    expect(list).toHaveLength(2);
    expect(screen.getAllByText(/0:20 · 120 BPM/)).toHaveLength(2);
    // The first track is loaded but not auto-played.
    expect(screen.getByRole('button', { name: /play first song/i })).toHaveAttribute('aria-current', 'true');
    expect(fake.engine.playing).toBe(false);
  });

  it('reports files that are not audio and files that fail to decode, and the errors can be dismissed', async () => {
    const user = await withFiles(new File(['x'], 'notes.txt', { type: 'text/plain' }), audio('bad.mp3', 'broken'), audio('ok.wav'));
    const alert = screen.getByRole('alert');
    expect(await within(alert).findByText(/“notes.txt” is not an audio file/)).toBeInTheDocument();
    expect(await within(alert).findByText(/couldn't decode “bad.mp3”/i)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Play ok' })).toBeInTheDocument();
    await user.click(within(alert).getAllByRole('button', { name: 'Dismiss' })[0]!);
    expect(within(alert).queryByText(/notes.txt/)).not.toBeInTheDocument();
    expect(within(alert).getByText(/bad.mp3/)).toBeInTheDocument();
  });
});

describe('playlist', () => {
  it('plays a track on click, reorders and removes', async () => {
    const user = await withFiles(audio('a.wav'), audio('b.wav'), audio('c.wav'));
    await screen.findByRole('button', { name: 'Play c' });
    await user.click(screen.getByRole('button', { name: 'Play b' }));
    expect(usePlayer.getState().tracks.find((t) => t.id === usePlayer.getState().currentId)?.name).toBe('b');
    expect(fake.engine.playing).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Move c up' }));
    expect(usePlayer.getState().tracks.map((t) => t.name)).toEqual(['a', 'c', 'b']);
    expect(screen.getByRole('button', { name: 'Move a up' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Remove b' }));
    expect(usePlayer.getState().tracks.map((t) => t.name)).toEqual(['a', 'c']);
    // Removing the current track moves to the one that took its place.
    expect(screen.getByRole('button', { name: 'Play c' })).toHaveAttribute('aria-current', 'true');
  });

  it('next / previous wrap around, and previous restarts a track after 3 seconds', async () => {
    const user = await withFiles(audio('a.wav'), audio('b.wav'));
    await screen.findByRole('button', { name: 'Play b' });
    const current = () => usePlayer.getState().tracks.find((t) => t.id === usePlayer.getState().currentId)?.name;
    await user.click(screen.getByRole('button', { name: /next/i }));
    expect(current()).toBe('b');
    await user.click(screen.getByRole('button', { name: /next/i }));
    expect(current()).toBe('a');
    fake.engine.time = 10;
    await user.click(screen.getByRole('button', { name: /previous/i }));
    expect(current()).toBe('a');
    expect(fake.engine.time).toBe(0);
    await user.click(screen.getByRole('button', { name: /previous/i }));
    expect(current()).toBe('b');
  });

  it('follows the repeat setting when a track ends', async () => {
    const user = await withFiles(audio('a.wav'), audio('b.wav'));
    await screen.findByRole('button', { name: 'Play b' });
    const current = () => usePlayer.getState().tracks.find((t) => t.id === usePlayer.getState().currentId)?.name;
    const end = () => act(async () => fake.engine.onEnded?.());

    await end(); // repeat all (default): a → b
    expect(current()).toBe('b');
    expect(fake.engine.playing).toBe(true);
    await end(); // b → wraps to a
    expect(current()).toBe('a');

    await user.click(screen.getByRole('button', { name: /repeat all/i })); // → one
    await end();
    expect(current()).toBe('a');

    await user.click(screen.getByRole('button', { name: /repeat one/i })); // → off
    await user.click(screen.getByRole('button', { name: 'Play b' }));
    await end(); // last track, repeat off: stop
    expect(current()).toBe('b');
    expect(usePlayer.getState().playing).toBe(false);
    expect(screen.getByRole('button', { name: /play \(space\)/i })).toBeInTheDocument();
  });
});

describe('transport', () => {
  it('seeks with the slider and shows the time', async () => {
    await withFiles(audio('a.wav'));
    const seek = await screen.findByRole('slider', { name: 'Seek' });
    await waitFor(() => expect(seek).toBeEnabled());
    act(() => {
      // Range inputs cannot be typed into; fire the change the way a drag would.
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(seek, '12');
      seek.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(fake.engine.time).toBe(12);
    expect(screen.getByText('0:12')).toBeInTheDocument();
    expect(seek).toHaveAttribute('aria-valuetext', '12 seconds of 20 seconds');
  });

  it('passes volume and mute to the engine', async () => {
    const user = await withDemo();
    await user.click(screen.getByRole('button', { name: /^mute/i }));
    expect(fake.engine.volume).toEqual([0.8, true]);
    expect(screen.getByRole('button', { name: /unmute/i })).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('keyboard', () => {
  it('controls playback, mode, mute and help without the mouse', async () => {
    const user = await withDemo();
    (document.activeElement as HTMLElement).blur();
    await user.keyboard(' ');
    expect(fake.engine.playing).toBe(false);
    await user.keyboard(' ');
    expect(fake.engine.playing).toBe(true);

    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(fake.engine.time).toBe(10);
    await user.keyboard('{ArrowLeft}');
    expect(fake.engine.time).toBe(5);

    await user.keyboard('2');
    expect(screen.getByRole('radio', { name: 'Waveform' })).toHaveAttribute('aria-checked', 'true');
    await user.keyboard('3');
    expect(screen.getByRole('img', { name: /radial visualisation/i })).toBeInTheDocument();

    await user.keyboard('m');
    expect(useSettings.getState().muted).toBe(true);
    await user.keyboard('{ArrowDown}');
    expect(useSettings.getState().volume).toBeCloseTo(0.75);

    await user.keyboard('?');
    const dialog = screen.getByRole('dialog', { name: /keyboard shortcuts/i });
    expect(within(dialog).getByRole('button', { name: 'Close' })).toHaveFocus();
    await user.keyboard(' '); // shortcuts are off while the dialog is open
    expect(fake.engine.playing).toBe(true);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('leaves Space to a focused checkbox instead of pausing', async () => {
    const user = await withDemo();
    const box = screen.getByRole('checkbox', { name: 'Mirror' });
    box.focus();
    await user.keyboard(' ');
    // Space toggles the checkbox natively and does not pause.
    expect(box).toBeChecked();
    expect(fake.engine.playing).toBe(true);
  });
});

describe('settings', () => {
  it('are saved to localStorage', async () => {
    const user = await withDemo();
    await user.click(screen.getByRole('radio', { name: 'Ember' }));
    await user.click(screen.getByRole('radio', { name: '96' }));
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY)!);
    expect(saved.state).toMatchObject({ palette: 'ember', bars: 96 });
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(useSettings.getState().palette).toBe('aurora');
  });

  it('survive corrupted storage by falling back to defaults', async () => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ state: { mode: 'laser', volume: 7, palette: 'ocean' }, version: 1 }));
    await useSettings.persist.rehydrate();
    expect(useSettings.getState()).toMatchObject({ mode: 'bars', volume: 1, palette: 'ocean' });
  });
});

describe('theme', () => {
  it('toggles and remembers light/dark', async () => {
    const user = userEvent.setup();
    render(<App />);
    const before = document.documentElement.classList.contains('dark');
    await user.click(screen.getByRole('button', { name: /switch to (light|dark) theme/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(!before);
    expect(localStorage.getItem('bandscope:theme')).toBe(before ? 'light' : 'dark');
  });
});
