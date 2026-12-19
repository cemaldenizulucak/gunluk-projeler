import { ComponentFixture, TestBed } from '@angular/core/testing';
import { App } from './app';
import { toHash, DEFAULT_STATE } from './lib/state';
import { KEYS } from './storage';

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let el: HTMLElement;

  const q = <T extends Element = HTMLElement>(sel: string): T => {
    const found = el.querySelector<T>(sel);
    if (!found) throw new Error(`not found: ${sel}`);
    return found;
  };
  const stable = () => fixture.whenStable();
  const typeInto = async (sel: string, value: string) => {
    const input = q<HTMLInputElement | HTMLTextAreaElement>(sel);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await stable();
  };
  const status = () => el.querySelector('[data-testid="status"]')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const marks = () => [...el.querySelectorAll('mark.hit')].map((m) => m.textContent);
  const options = () => [...el.querySelectorAll('[role="option"]')];

  async function create() {
    fixture = TestBed.createComponent(App);
    el = fixture.nativeElement;
    await stable();
  }

  beforeEach(async () => {
    localStorage.clear();
    history.replaceState(null, '', '/');
    document.documentElement.classList.remove('dark');
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
  });

  it('starts with the example and highlights its matches', async () => {
    await create();
    expect(status()).toContain('3 matches');
    expect(status()).toContain('3 groups');
    expect(marks()).toEqual(['2026-12-21', '2027-01-08', '2026-11-30']);
    expect(options()).toHaveLength(3);
  });

  it('updates matches live while typing a pattern and test text', async () => {
    await create();
    await typeInto('#pattern', 'o+');
    await typeInto('#text', 'foo boo bar');
    expect(marks()).toEqual(['oo', 'oo']);
    expect(status()).toMatch(/^2 matches/);
  });

  it('shows a syntax error and an empty state for an invalid pattern', async () => {
    await create();
    await typeInto('#pattern', '(abc');
    expect(q('[data-testid="error"]').textContent).toContain('Unterminated group');
    expect(q('#pattern').getAttribute('aria-invalid')).toBe('true');
    expect(q('[data-testid="no-matches"]').textContent).toContain('Fix the pattern');
    expect(marks()).toEqual([]);
  });

  it('toggles flags with the buttons and with Alt+letter', async () => {
    await create();
    await typeInto('#pattern', 'abc');
    await typeInto('#text', 'ABC abc');
    expect(marks()).toEqual(['abc']);

    q<HTMLButtonElement>('[data-flag="i"]').click();
    await stable();
    expect(marks()).toEqual(['ABC', 'abc']);
    expect(q('[data-flag="i"]').getAttribute('aria-pressed')).toBe('true');
    expect(q('[data-testid="flags-text"]').textContent).toBe('gi');

    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyG', key: 'g', altKey: true, bubbles: true }));
    await stable();
    expect(q('[data-testid="flags-text"]').textContent).toBe('i');
    expect(marks()).toEqual(['ABC']);
  });

  it('focuses the pattern when "/" is pressed outside a field', async () => {
    await create();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
    await stable();
    expect(document.activeElement).toBe(q('#pattern'));
  });

  it('selects a match with the keyboard and shows its groups', async () => {
    await create();
    const list = q('[role="listbox"]');
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await stable();
    expect(options()[1].getAttribute('aria-selected')).toBe('true');
    const groups = q('[data-testid="groups"]').textContent ?? '';
    expect(groups).toContain('year');
    expect(groups).toContain('2027');
    expect(q('mark.hit-on').textContent).toBe('2027-01-08');

    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    await stable();
    expect(q('mark.hit-on').textContent).toBe('2026-11-30');
  });

  it('selects a match by clicking it in the text', async () => {
    await create();
    q<HTMLElement>('mark[data-match="2"]').click();
    await stable();
    expect(options()[2].getAttribute('aria-selected')).toBe('true');
  });

  it('previews replace with named groups', async () => {
    await create();
    const box = q<HTMLInputElement>('input[type="checkbox"]');
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    await stable();
    expect(q('[data-testid="replaced"]').textContent).toContain('Sprint starts 21.12.2026');
    await typeInto('#replacement', '[$&]');
    expect(q('[data-testid="replaced"]').textContent).toContain('[2026-12-21]');
    expect(q('[data-testid="snippet"]').textContent).toContain('text.replace(re, "[$&]")');
  });

  it('loads a pattern from the library', async () => {
    await create();
    q<HTMLButtonElement>('[data-preset="dupe"]').click();
    await stable();
    expect(q<HTMLInputElement>('#pattern').value).toBe('\\b(\\w+)\\s+\\1\\b');
    expect(marks()).toEqual(['is is', 'the the', 'Paris paris']);
    expect(q('[data-testid="replaced"]').textContent).toContain('This is a test of the backreference.');
    expect(q('[data-testid="toast"]').textContent).toContain('Repeated words');
  });

  it('explains the pattern token by token', async () => {
    await create();
    await typeInto('#pattern', '^\\d+$');
    const items = [...q('[data-testid="explain"]').querySelectorAll('li')].map((li) => li.textContent?.replace(/\s+/g, ' ').trim());
    expect(items).toEqual([
      '^start of the text',
      '\\da digit (0–9)',
      '+one or more times, as many as possible',
      '$end of the text',
    ]);
  });

  it('saves work to localStorage and restores it', async () => {
    await create();
    await typeInto('#pattern', 'kept');
    expect(JSON.parse(localStorage.getItem(KEYS.state) ?? '{}').pattern).toBe('kept');
    fixture.destroy();
    await create();
    expect(q<HTMLInputElement>('#pattern').value).toBe('kept');
  });

  it('ignores corrupted saved data', async () => {
    localStorage.setItem(KEYS.state, '{not json');
    await create();
    expect(q<HTMLInputElement>('#pattern').value).toBe(DEFAULT_STATE.pattern);
  });

  it('opens a shared link, which wins over saved work', async () => {
    localStorage.setItem(KEYS.state, JSON.stringify({ ...DEFAULT_STATE, pattern: 'saved' }));
    history.replaceState(null, '', '/' + toHash({ ...DEFAULT_STATE, pattern: 'b+', flags: 'g', text: 'abbbcb' }));
    await create();
    expect(q<HTMLInputElement>('#pattern').value).toBe('b+');
    expect(marks()).toEqual(['bbb', 'b']);
    expect(el.textContent).toContain('Opened from a shared link');
  });

  it('copies a share link, and explains when the clipboard is blocked', async () => {
    await create();
    const write = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true });
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Share link'))!.click();
    await stable();
    await Promise.resolve();
    await stable();
    expect(write.mock.calls[0][0]).toContain('#p=');
    expect(q('[data-testid="toast"]').textContent).toContain('Share link copied');

    write.mockRejectedValue(new Error('denied'));
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes('Copy code'))!.click();
    await stable();
    await Promise.resolve();
    await stable();
    expect(q('[data-testid="toast"]').textContent).toContain('Copy blocked');
  });

  it('switches and remembers the theme', async () => {
    await create();
    q<HTMLButtonElement>('[aria-label="Dark mode"]').click();
    await stable();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem(KEYS.theme)).toBe('dark');
  });
});
