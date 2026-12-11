import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { JsonTree } from './components/json-tree';
import { Indent, beautify, byteSize, formatBytes, minify, stats } from './lib/format';
import { JsonValue, ParseResult, parseJson } from './lib/parse';
import { repairJson } from './lib/repair';
import { BROKEN_SAMPLE, SAMPLE, largeSample } from './lib/samples';
import { containerPaths, flatten, kindOf, search, toJsAccessor, valueAt } from './lib/tree';
import { KEYS, MAX_SAVED_CHARS, read, remove, write } from './storage';

/** Inputs above this size are parsed after a short pause instead of on every keystroke. */
const DEBOUNCE_ABOVE = 100_000;
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const LINE_HEIGHT = 20;

type Tab = 'tree' | 'output';

interface Settings {
  indent: Indent;
  sortKeys: boolean;
}

function loadSettings(): Settings {
  try {
    const s = JSON.parse(read(KEYS.settings) ?? '{}') as Partial<Settings>;
    return {
      indent: s.indent === 4 || s.indent === 'tab' ? s.indent : 2,
      sortKeys: s.sortKeys === true,
    };
  } catch {
    return { indent: 2, sortKeys: false };
  }
}

@Component({
  selector: 'app-root',
  imports: [JsonTree],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown)': 'onShortcut($event)',
  },
})
export class App {
  private readonly editor = viewChild.required<ElementRef<HTMLTextAreaElement>>('editor');
  private readonly gutter = viewChild.required<ElementRef<HTMLElement>>('gutter');
  private readonly tree = viewChild(JsonTree);

  // ----- input -----
  readonly text = signal(read(KEYS.input) ?? SAMPLE);
  /** The text that was last parsed (lags behind `text` for large inputs). */
  private readonly committed = signal(this.text());
  private timer: ReturnType<typeof setTimeout> | undefined;
  readonly pending = computed(() => this.text() !== this.committed());
  readonly dragging = signal(false);

  // ----- settings -----
  private readonly initial = loadSettings();
  readonly indent = signal<Indent>(this.initial.indent);
  readonly sortKeys = signal(this.initial.sortKeys);
  readonly dark = signal(document.documentElement.classList.contains('dark'));
  readonly tab = signal<Tab>('tree');

  // ----- parse -----
  readonly result = computed<ParseResult | null>(() => {
    const t = this.committed();
    return t.trim() ? parseJson(t) : null;
  });
  readonly value = computed<JsonValue | undefined>(() => {
    const r = this.result();
    return r?.ok ? r.value : undefined;
  });
  readonly error = computed(() => {
    const r = this.result();
    return r && !r.ok ? r.error : null;
  });
  readonly duplicates = computed(() => {
    const r = this.result();
    return r?.ok ? r.duplicateKeys : [];
  });
  readonly errorExcerpt = computed(() => {
    const e = this.error();
    if (!e) return null;
    const lines = this.committed().split('\n');
    const from = Math.max(0, e.line - 2);
    return lines.slice(from, e.line).map((text, k) => ({ no: from + k + 1, text: text.replace(/\t/g, '  ') }));
  });
  /** What auto-repair would do, offered only when it actually produces valid JSON. */
  readonly repair = computed(() => {
    if (!this.error()) return null;
    const fixed = repairJson(this.committed());
    return fixed.changes.length && parseJson(fixed.text).ok ? fixed : null;
  });

  readonly lineCount = computed(() => {
    let n = 1;
    const t = this.text();
    for (let i = 0; i < t.length; i++) if (t.charCodeAt(i) === 10) n++;
    return n;
  });
  readonly gutterText = computed(() =>
    Array.from({ length: this.lineCount() }, (_, i) => i + 1).join('\n'),
  );
  readonly inputBytes = computed(() => byteSize(this.text()));

  // ----- output -----
  readonly output = computed(() => {
    const v = this.value();
    return v === undefined ? '' : beautify(v, this.indent(), this.sortKeys());
  });
  readonly minified = computed(() => {
    const v = this.value();
    return v === undefined ? '' : minify(v, this.sortKeys());
  });
  readonly stats = computed(() => {
    const v = this.value();
    return v === undefined ? null : stats(v);
  });
  readonly sizes = computed(() => {
    const v = this.value();
    if (v === undefined) return null;
    const input = this.inputBytes();
    const min = byteSize(this.minified());
    return { input: formatBytes(input), minified: formatBytes(min), saved: input ? Math.max(0, Math.round((1 - min / input) * 100)) : 0 };
  });

  // ----- tree -----
  readonly expanded = signal<ReadonlySet<string>>(new Set());
  readonly query = signal('');
  readonly selected = signal<string | null>('$');
  readonly searchResult = computed(() => {
    const v = this.value();
    return v === undefined ? null : search(v, this.query());
  });
  readonly matchIndex = signal(-1);
  readonly rows = computed(() => {
    const v = this.value();
    if (v === undefined) return [];
    return flatten(v, this.expanded(), this.searchResult()?.matches);
  });
  readonly selectedInfo = computed(() => {
    const v = this.value();
    const path = this.selected();
    if (v === undefined || path === null) return null;
    const node = valueAt(v, path);
    if (node === undefined) return null;
    const kind = kindOf(node);
    const raw = kind === 'string' ? (node as string) : JSON.stringify(node, null, 2);
    return {
      path,
      js: toJsAccessor(path),
      kind,
      text: raw.length > 4000 ? `${raw.slice(0, 4000)}…` : raw,
      copy: kind === 'string' ? (node as string) : JSON.stringify(node, null, 2),
    };
  });

  // ----- feedback -----
  readonly status = signal('');
  private statusTimer: ReturnType<typeof setTimeout> | undefined;

  readonly formatBytes = formatBytes;
  protected readonly String = String;

  constructor() {
    // New document → open the first two levels and select the root.
    effect(() => {
      const v = this.value();
      untracked(() => {
        this.expanded.set(v === undefined ? new Set() : containerPaths(v, 1));
        this.selected.set('$');
        this.matchIndex.set(-1);
      });
    });
    // Searching opens every ancestor of a match so all hits are visible.
    effect(() => {
      const s = this.searchResult();
      untracked(() => {
        this.matchIndex.set(-1);
        if (s && s.ancestors.size) this.expanded.update((e) => new Set([...e, ...s.ancestors]));
      });
    });
    effect(() => {
      const t = this.text();
      if (t.length <= MAX_SAVED_CHARS) write(KEYS.input, t);
      else remove(KEYS.input);
    });
    effect(() => write(KEYS.settings, JSON.stringify({ indent: this.indent(), sortKeys: this.sortKeys() })));
    effect(() => {
      document.documentElement.classList.toggle('dark', this.dark());
      write(KEYS.theme, this.dark() ? 'dark' : 'light');
    });
  }

  // ----- input actions -----
  onInput(value: string): void {
    this.setText(value, false);
  }

  setText(value: string, immediate = true): void {
    this.text.set(value);
    clearTimeout(this.timer);
    if (immediate || value.length <= DEBOUNCE_ABOVE) this.committed.set(value);
    else this.timer = setTimeout(() => this.committed.set(this.text()), 300);
  }

  syncGutter(): void {
    this.gutter().nativeElement.scrollTop = this.editor().nativeElement.scrollTop;
  }

  loadSample(kind: 'small' | 'broken' | 'large'): void {
    this.setText(kind === 'small' ? SAMPLE : kind === 'broken' ? BROKEN_SAMPLE : largeSample());
    this.flash(kind === 'large' ? 'Loaded 10,000 users' : kind === 'broken' ? 'Loaded broken sample' : 'Loaded sample');
  }

  clear(): void {
    this.setText('');
    this.editor().nativeElement.focus();
  }

  goToError(): void {
    const e = this.error();
    if (!e) return;
    const ta = this.editor().nativeElement;
    ta.focus();
    ta.setSelectionRange(e.offset, Math.min(e.offset + 1, ta.value.length));
    ta.scrollTop = Math.max(0, (e.line - 4) * LINE_HEIGHT);
    this.syncGutter();
  }

  applyRepair(): void {
    const r = this.repair();
    if (!r) return;
    const v = parseJson(r.text);
    this.setText(v.ok ? beautify(v.value, this.indent(), false) : r.text);
    this.flash(`Repaired: ${r.changes.join(', ').toLowerCase()}`);
  }

  formatInput(): void {
    const v = this.value();
    if (v === undefined) return;
    this.setText(this.output());
    this.flash('Formatted');
  }

  minifyInput(): void {
    if (this.value() === undefined) return;
    this.setText(this.minified());
    this.flash('Minified');
  }

  async openFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (file) await this.readFile(file);
  }

  async onDrop(e: DragEvent): Promise<void> {
    e.preventDefault();
    this.dragging.set(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) await this.readFile(file);
  }

  private async readFile(file: File): Promise<void> {
    if (file.size > MAX_FILE_BYTES) {
      this.flash(`${file.name} is larger than 50 MB`);
      return;
    }
    try {
      this.setText(await file.text());
      this.flash(`Opened ${file.name}`);
    } catch {
      this.flash(`Could not read ${file.name}`);
    }
  }

  // ----- output actions -----
  async copy(text: string, what: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.flash(`Copied ${what}`);
    } catch {
      this.flash('Copy failed: clipboard is blocked');
    }
  }

  download(): void {
    const blob = new Blob([this.output()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'formatted.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  setIndent(v: string): void {
    this.indent.set(v === 'tab' ? 'tab' : v === '4' ? 4 : 2);
  }

  // ----- tree actions -----
  toggle(path: string): void {
    this.selected.set(path);
    this.expanded.update((e) => {
      const next = new Set(e);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  setOpen({ path, open }: { path: string; open: boolean }): void {
    if (this.expanded().has(path) !== open) this.toggle(path);
  }

  expandAll(): void {
    const v = this.value();
    if (v === undefined) return;
    const all = containerPaths(v);
    this.expanded.set(all);
    if (all.size >= 50_000) this.flash('Expanded the first 50,000 nodes');
  }

  collapseAll(): void {
    this.expanded.set(new Set(['$']));
    this.selected.set('$');
  }

  stepMatch(dir: 1 | -1): void {
    const s = this.searchResult();
    if (!s || !s.ordered.length) return;
    const n = s.ordered.length;
    const next = this.matchIndex() < 0 ? (dir === 1 ? 0 : n - 1) : (this.matchIndex() + dir + n) % n;
    this.matchIndex.set(next);
    this.selected.set(s.ordered[next]);
  }

  onSearchKey(e: KeyboardEvent): void {
    if (e.key === 'Enter') {
      e.preventDefault();
      this.stepMatch(e.shiftKey ? -1 : 1);
    } else if (e.key === 'Escape') {
      this.query.set('');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.tree()?.focus();
    }
  }

  /** Ctrl/⌘+Shift+F formats, Ctrl/⌘+Shift+M minifies. */
  onShortcut(e: KeyboardEvent): void {
    if (!(e.ctrlKey || e.metaKey) || !e.shiftKey) return;
    const k = e.key.toLowerCase();
    if (k === 'f') {
      e.preventDefault();
      this.formatInput();
    } else if (k === 'm') {
      e.preventDefault();
      this.minifyInput();
    }
  }

  private flash(message: string): void {
    this.status.set(message);
    clearTimeout(this.statusTimer);
    this.statusTimer = setTimeout(() => this.status.set(''), 2500);
  }
}
