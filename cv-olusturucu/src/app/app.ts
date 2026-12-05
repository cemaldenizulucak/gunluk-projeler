import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder } from '@angular/forms';
import { map } from 'rxjs';
import { ResumeEditor } from './components/resume-editor';
import { ResumePreview } from './components/resume-preview';
import { StrengthCard } from './components/strength-card';
import {
  ACCENTS,
  DEFAULT_SETTINGS,
  Resume,
  Settings,
  TEMPLATES,
  TemplateId,
  emptyResume,
  fileBase,
  normalizeResume,
  normalizeSettings,
  parseImport,
  sampleResume,
  toExport,
} from './lib/resume';
import { buildResumeForm, setResume, toResume } from './resume-form';
import { KEYS, read, write } from './storage';

const MAX_IMPORT_BYTES = 1_000_000;

function loadSaved(): Resume | null {
  const raw = read(KEYS.resume);
  if (!raw) return null;
  try {
    return normalizeResume(JSON.parse(raw));
  } catch {
    return null;
  }
}

function loadSettings(): Settings {
  const raw = read(KEYS.settings);
  try {
    return raw ? normalizeSettings(JSON.parse(raw)) : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

@Component({
  selector: 'app-root',
  imports: [ResumeEditor, ResumePreview, StrengthCard],
  templateUrl: './app.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:keydown)': 'onKey($event)' },
})
export class App {
  private readonly fb = inject(NonNullableFormBuilder);
  readonly templates = TEMPLATES;
  readonly accents = ACCENTS;

  private readonly saved = loadSaved();
  /** The typed Reactive Form is the single source of truth for resume content. */
  readonly form = buildResumeForm(this.fb, this.saved ?? sampleResume());
  /** Form → plain Resume object as a signal; the preview and strength card are computed from it. */
  readonly resume = toSignal(this.form.valueChanges.pipe(map(() => toResume(this.form.getRawValue()))), {
    initialValue: toResume(this.form.getRawValue()),
  });

  readonly settings = signal<Settings>(loadSettings());
  readonly dark = signal(document.documentElement.classList.contains('dark'));
  readonly showSample = signal(this.saved === null);
  readonly view = signal<'edit' | 'preview'>('edit');
  readonly error = signal('');
  readonly saveFailed = signal(false);
  readonly toast = signal<{ text: string; undo: Resume | null } | null>(null);
  private toastTimer: ReturnType<typeof setTimeout> | undefined;

  readonly fileName = computed(() => fileBase(this.resume()));

  constructor() {
    effect(() => this.saveFailed.set(!write(KEYS.resume, JSON.stringify(this.resume()))));
    effect(() => write(KEYS.settings, JSON.stringify(this.settings())));
    effect(() => {
      const d = this.dark();
      document.documentElement.classList.toggle('dark', d);
      write(KEYS.theme, d ? 'dark' : 'light');
    });
  }

  setTemplate(id: TemplateId) {
    this.settings.update((s) => ({ ...s, template: id }));
  }

  setAccent(value: string) {
    this.settings.update((s) => ({ ...s, accent: value }));
  }

  toggleTheme() {
    this.dark.update((d) => !d);
  }

  replace(r: Resume, message: string, undoable: boolean) {
    const before = this.resume();
    setResume(this.form, this.fb, r);
    this.showSample.set(false);
    this.error.set('');
    this.notify(message, undoable ? before : null);
  }

  clear() {
    this.replace(emptyResume(), 'Resume cleared.', true);
  }

  loadSample() {
    this.replace(sampleResume(), 'Sample resume loaded.', true);
  }

  undo() {
    const t = this.toast();
    if (!t?.undo) return;
    setResume(this.form, this.fb, t.undo);
    this.notify('Restored.', null);
  }

  exportJson() {
    const blob = new Blob([toExport(this.resume(), this.settings())], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${this.fileName()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    this.notify(`Saved ${a.download}`, null);
  }

  async importFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      this.error.set('That file is larger than 1 MB, so it is probably not a resume export.');
      return;
    }
    const result = parseImport(await file.text());
    if (!result.ok) {
      this.error.set(result.error);
      return;
    }
    if (result.settings) this.settings.set(result.settings);
    this.replace(result.resume, `Imported ${file.name}.`, true);
  }

  print() {
    this.form.markAllAsTouched();
    window.print();
  }

  onKey(e: KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      this.exportJson();
    }
  }

  private notify(text: string, undo: Resume | null) {
    clearTimeout(this.toastTimer);
    this.toast.set({ text, undo });
    this.toastTimer = setTimeout(() => this.toast.set(null), undo ? 8000 : 3000);
  }
}
