import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  linkedSignal,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { ExplainPanel } from './components/explain-panel';
import { HighlightedText } from './components/highlighted-text';
import { MatchList } from './components/match-list';
import { FLAGS, FLAG_INFO, compile, jsSnippet, normalizeFlags, type Flag } from './lib/engine';
import { explain } from './lib/explain';
import { PRESETS, type Preset } from './lib/presets';
import { DEFAULT_STATE, fromHash, toHash, type TesterState } from './lib/state';
import { RegexRunner, type RunOutcome } from './regex-runner';
import { loadState, loadTheme, saveState, saveTheme } from './storage';

@Component({
  selector: 'app-root',
  imports: [HighlightedText, MatchList, ExplainPanel],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onGlobalKey($event)' },
})
export class App {
  private readonly runner = inject(RegexRunner);
  private readonly patternInput = viewChild<ElementRef<HTMLInputElement>>('patternInput');

  protected readonly FLAGS = FLAGS;
  protected readonly FLAG_INFO = FLAG_INFO;
  protected readonly PRESETS = PRESETS;

  private readonly initial: TesterState = fromHash(location.hash) ?? loadState() ?? DEFAULT_STATE;
  protected readonly fromLink = !!fromHash(location.hash);

  readonly pattern = signal(this.initial.pattern);
  readonly flags = signal(this.initial.flags);
  readonly text = signal(this.initial.text);
  readonly replacement = signal(this.initial.replacement);
  readonly replaceOn = signal(this.initial.replaceOn);
  readonly selected = signal(0);
  readonly dark = signal(loadTheme() === 'dark' || document.documentElement.classList.contains('dark'));
  readonly toast = signal('');
  readonly storageOk = signal(true);

  private readonly state = computed<TesterState>(() => ({
    pattern: this.pattern(),
    flags: this.flags(),
    text: this.text(),
    replacement: this.replacement(),
    replaceOn: this.replaceOn(),
  }));

  /** Matching runs in a Web Worker; resource() cancels stale runs for us. */
  private readonly analysis = resource({
    params: () => ({
      pattern: this.pattern(),
      flags: this.flags(),
      text: this.text(),
      replacement: this.replaceOn() ? this.replacement() : null,
    }),
    loader: ({ params, abortSignal }) => this.runner.run(params, abortSignal),
  });

  /** Keeps showing the last finished result while a new one is computed (no flicker). */
  private readonly outcome = linkedSignal<RunOutcome | undefined, RunOutcome | undefined>({
    source: () => this.analysis.value(),
    computation: (value, previous) => value ?? previous?.value,
  });

  protected readonly busy = computed(() => this.analysis.isLoading());
  protected readonly timedOut = computed(() => this.outcome()?.kind === 'timeout');
  private readonly run = computed(() => {
    const o = this.outcome();
    return o?.kind === 'done' ? o.analysis.run : null;
  });
  protected readonly replaced = computed(() => {
    const o = this.outcome();
    return o?.kind === 'done' ? o.analysis.replaced : null;
  });

  /** Syntax errors are checked right away, without waiting for the worker. */
  protected readonly error = computed(() => {
    const c = compile(this.pattern(), this.flags());
    return c.ok ? null : c.error;
  });
  protected readonly matches = computed(() => {
    const r = this.run();
    return r?.ok && !this.error() ? r.matches : [];
  });
  protected readonly truncated = computed(() => {
    const r = this.run();
    return !!r?.ok && r.truncated;
  });
  protected readonly status = computed(() => {
    if (this.pattern() === '') return 'Type a pattern to start';
    if (this.error()) return 'Invalid pattern';
    if (this.timedOut()) return 'Stopped: too slow';
    const r = this.run();
    const n = this.matches().length;
    const label = `${n}${this.truncated() ? '+' : ''} match${n === 1 ? '' : 'es'}`;
    return r?.ok ? `${label} · ${r.ms < 1 ? '<1' : Math.round(r.ms)} ms` : label;
  });
  protected readonly groupCount = computed(() => {
    const r = this.run();
    return r?.ok ? r.groupCount : 0;
  });
  protected readonly tokens = computed(() => (this.error() ? [] : explain(this.pattern(), this.flags())));
  protected readonly snippet = computed(() =>
    jsSnippet(this.pattern(), this.flags(), this.replaceOn() ? this.replacement() : null),
  );
  protected readonly emptyMatches = computed(() => {
    if (this.pattern() === '') return 'Type a pattern above.';
    if (this.error()) return 'Fix the pattern to see matches.';
    if (this.text() === '') return 'Add some test text.';
    return 'No matches. Try the i flag, or check the explanation below.';
  });

  constructor() {
    effect(() => this.storageOk.set(saveState(this.state())));
    effect(() => {
      document.documentElement.classList.toggle('dark', this.dark());
    });
    // New pattern or text: start again from the first match.
    effect(() => {
      this.pattern();
      this.flags();
      this.text();
      this.selected.set(0);
    });
  }

  hasFlag(f: Flag): boolean {
    return this.flags().includes(f);
  }

  toggleFlag(f: Flag): void {
    const cur = this.flags();
    this.flags.set(normalizeFlags(cur.includes(f) ? cur.replace(f, '') : cur + f));
  }

  loadPreset(p: Preset): void {
    this.pattern.set(p.pattern);
    this.flags.set(p.flags);
    this.text.set(p.sample);
    this.replacement.set(p.replacement ?? '');
    this.replaceOn.set(p.replacement !== undefined);
    this.notify(`Loaded "${p.name}"`);
  }

  reset(): void {
    const d = DEFAULT_STATE;
    this.pattern.set(d.pattern);
    this.flags.set(d.flags);
    this.text.set(d.text);
    this.replacement.set(d.replacement);
    this.replaceOn.set(d.replaceOn);
    this.notify('Reset to the example');
    history.replaceState(null, '', location.pathname + location.search);
  }

  toggleTheme(): void {
    this.dark.update((d) => !d);
    saveTheme(this.dark() ? 'dark' : 'light');
  }

  async share(): Promise<void> {
    const url = location.origin + location.pathname + location.search + toHash(this.state());
    history.replaceState(null, '', url);
    await this.copy(url, 'Share link copied');
  }

  async copy(text: string, done = 'Copied'): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.notify(done);
    } catch {
      this.notify('Copy blocked by the browser: select the text and press Ctrl+C');
    }
  }

  onGlobalKey(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
    if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      this.patternInput()?.nativeElement.focus();
      return;
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey && /^Key[GIMSUY]$/.test(e.code)) {
      e.preventDefault();
      const f = e.code.slice(3).toLowerCase() as Flag;
      this.toggleFlag(f);
      this.notify(`${f} flag ${this.hasFlag(f) ? 'on' : 'off'}`);
    }
  }

  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  private notify(msg: string): void {
    this.toast.set(msg);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toast.set(''), 2500);
  }
}
