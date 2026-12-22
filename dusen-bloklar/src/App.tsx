import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react';
import { BoardCanvas } from './components/BoardCanvas';
import { FinishOverlay, PauseOverlay, ReplayEndOverlay, StartOverlay } from './components/Overlay';
import { DrillPanel, KeysPanel, NextPanel, RecordsPanel, StatsPanel } from './components/Panels';
import { TouchPad } from './components/TouchPad';
import type { GameEvent, Mode } from './engine/game';
import type { Replay } from './engine/replay';
import { GameSession, type Result } from './engine/session';
import { useGameLoop } from './hooks/useGameLoop';
import { useKeyboard } from './hooks/useKeyboard';
import { challengeLink, parseChallenge, randomSeed } from './lib/challenge';
import { DEMO_REPLAY } from './lib/demo';
import { dayKey, MODE_INFO, plural, shareText } from './lib/format';
import { addRecord, loadRecords, saveRecords } from './lib/records';
import { loadSettings, saveSettings, type Settings } from './lib/settings';
import { playEvent } from './lib/sound';

const SPEEDS = [1, 2, 4];

function describe(event: GameEvent): string | null {
  switch (event.type) {
    case 'clear':
      return `${plural(event.layers, 'layer')} cleared${event.chain > 1 ? `, chain ${event.chain}` : ''}.`;
    case 'levelUp':
      return 'Level up.';
    case 'drillReady':
      return 'Drill ready.';
    case 'over':
      return 'The shaft is full. Run over.';
    case 'won':
      return 'Sprint finished.';
    default:
      return null;
  }
}

/** The session prop lets tests drive the game frame by frame. */
export default function App({ session: provided }: { session?: GameSession }) {
  const [session] = useState(() => provided ?? new GameSession());
  const snap = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [records, setRecords] = useState(loadRecords);
  const [mode, setMode] = useState<Mode>('marathon');
  const [challenge, setChallenge] = useState(() => parseChallenge(location.hash));
  const [finished, setFinished] = useState<{ result: Result; rank: number | null } | null>(null);
  const [replay, setReplay] = useState<Replay | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [saveFailed, setSaveFailed] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    const onHash = () => {
      const next = parseChallenge(location.hash);
      if (!next) return;
      session.quit();
      setChallenge(next);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [session]);

  const onEvents = useEffectEvent((events: readonly GameEvent[]) => {
    if (settings.sound) events.forEach(playEvent);
    const text = events.map(describe).filter(Boolean).join(' ');
    if (text) setAnnouncement(text);
  });
  const onFinish = useEffectEvent((result: Result) => {
    const { records: next, rank } = addRecord(records, { ...result, date: dayKey(new Date()) });
    setFinished({ result, rank });
    if (rank === null) return;
    setRecords(next);
    setSaveFailed(!saveRecords(next));
  });
  useEffect(() => {
    session.onEvents = (events) => onEvents(events);
    session.onFinish = (result) => onFinish(result);
  }, [session]);

  // The clicked button disappears with its overlay; keep keyboard focus on the game.
  const focusBoard = () => canvas.current?.focus();

  const play = (nextMode: Mode, seed: string) => {
    setMode(nextMode);
    setReplay(null);
    setFinished(null);
    session.start(nextMode, seed);
    focusBoard();
  };
  const seedFor = (m: Mode) => (m === 'daily' ? dayKey(new Date()) : randomSeed());
  const start = () => (challenge ? play(challenge.mode, challenge.seed) : play(mode, seedFor(mode)));
  const watch = (next: Replay) => {
    setReplay(next);
    session.watch(next);
    focusBoard();
  };
  const dropChallenge = () => {
    setChallenge(null);
    history.replaceState(null, '', location.pathname + location.search);
  };
  const resume = () => {
    session.resume();
    focusBoard();
  };
  const togglePause = () => {
    if (snap.status === 'playing') session.pause();
    else if (snap.status === 'paused') resume();
  };
  const toggle = (key: 'guide' | 'sound') => setSettings((s) => ({ ...s, [key]: !s[key] }));

  useGameLoop(session);
  useKeyboard(session, {
    togglePause,
    toggleSound: () => toggle('sound'),
    toggleGuide: () => toggle('guide'),
  });

  const running = snap.status === 'playing' || snap.status === 'paused';
  const shownMode = snap.status === 'idle' ? (challenge?.mode ?? mode) : snap.mode;

  return (
    <div className="mx-auto max-w-5xl px-3 py-3 sm:px-4 lg:py-6">
      <header className="mb-3 flex flex-wrap items-center gap-2 lg:mb-5">
        <h1 className="mr-auto text-xl font-extrabold lg:text-2xl">
          Strata
          <span className="ml-2 hidden text-sm font-normal text-stone-600 sm:inline dark:text-stone-400">falling blocks, collapsing ground</span>
        </h1>
        <button className="btn" onClick={togglePause} disabled={!running}>{snap.status === 'paused' ? 'Resume' : 'Pause'}</button>
        <button className="btn" aria-pressed={settings.sound} onClick={() => toggle('sound')}>Sound {settings.sound ? 'on' : 'off'}</button>
        <button className="btn hidden sm:inline-flex" aria-pressed={settings.guide} onClick={() => toggle('guide')}>
          Guide {settings.guide ? 'on' : 'off'}
        </button>
        <button className="btn" onClick={() => setSettings((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }))}>
          {settings.theme === 'dark' ? 'Light' : 'Dark'}
        </button>
      </header>

      {saveFailed && (
        <p role="alert" className="mb-3 rounded-md bg-red-100 px-3 py-2 text-sm text-red-900 dark:bg-red-950 dark:text-red-200">
          Your browser blocked saving, so this run will be lost when you close the page.
        </p>
      )}

      <main className="grid gap-3 lg:grid-cols-[15rem_minmax(0,1fr)_15rem] lg:gap-5">
        <div className="space-y-3 lg:space-y-4">
          <StatsPanel snap={snap} />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-1 lg:gap-4">
            <NextPanel snap={snap} />
            <DrillPanel snap={snap} />
          </div>
        </div>

        <div className="space-y-3">
          {snap.replaying && snap.status !== 'finished' && (
            <div className="flex items-center justify-center gap-2 text-sm" role="group" aria-label="Replay speed">
              <span className="font-semibold">Replay</span>
              {SPEEDS.map((speed) => (
                <button
                  key={speed}
                  className={`btn px-2.5 py-1 ${snap.speed === speed ? 'btn-primary' : ''}`}
                  aria-pressed={snap.speed === speed}
                  onClick={() => session.setSpeed(speed)}
                >
                  {speed}×
                </button>
              ))}
            </div>
          )}
          <div className="relative mx-auto aspect-[1/2] h-[min(82vh,44rem)] max-w-full max-lg:h-[max(26rem,calc(100dvh-21rem))]">
            <BoardCanvas ref={canvas} session={session} guide={settings.guide} label={`${MODE_INFO[shownMode].name} board, 9 columns by 18 rows`} />
            {snap.status === 'idle' && (
              <StartOverlay
                mode={mode} challenge={challenge} onMode={setMode} onStart={start}
                onDemo={() => watch(DEMO_REPLAY)} onDropChallenge={dropChallenge}
              />
            )}
            {snap.status === 'paused' && <PauseOverlay replaying={snap.replaying} onResume={resume} onQuit={() => session.quit()} />}
            {snap.status === 'finished' && snap.replaying && replay && (
              <ReplayEndOverlay onAgain={() => watch(replay)} onMenu={() => session.quit()} />
            )}
            {snap.status === 'finished' && !snap.replaying && finished && (
              <FinishOverlay
                result={finished.result} rank={finished.rank}
                shareText={shareText(finished.result, challengeLink(finished.result.replay))}
                onAgain={start} onMenu={() => { dropChallenge(); session.quit(); }} onWatch={watch}
              />
            )}
          </div>
          <TouchPad controls={session.controls} drills={snap.drills} disabled={snap.status !== 'playing' || snap.replaying} />
        </div>

        <div className="space-y-3 lg:space-y-4">
          <RecordsPanel mode={shownMode} records={records[shownMode]} disabled={running} onWatch={watch} />
          <KeysPanel />
        </div>
      </main>

      <p className="sr-only" role="status">{announcement}</p>
    </div>
  );
}
