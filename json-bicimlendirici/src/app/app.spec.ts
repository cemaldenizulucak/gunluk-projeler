import { ComponentFixture, TestBed } from '@angular/core/testing';
import { App } from './app';
import { BROKEN_SAMPLE } from './lib/samples';
import { KEYS } from './storage';

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let el: HTMLElement;

  const q = <T extends Element = HTMLElement>(sel: string): T => {
    const found = el.querySelector<T>(sel);
    if (!found) throw new Error(`not found: ${sel}`);
    return found;
  };
  const button = (text: string): HTMLButtonElement => {
    const b = [...el.querySelectorAll('button')].find(
      (x) => x.textContent?.trim().startsWith(text) || x.getAttribute('aria-label') === text,
    );
    if (!b) throw new Error(`no button ${text}`);
    return b;
  };
  const stable = () => fixture.whenStable();
  const type = async (value: string) => {
    const ta = q<HTMLTextAreaElement>('#editor');
    ta.value = value;
    ta.dispatchEvent(new Event('input'));
    await stable();
  };
  const click = async (text: string) => {
    button(text).click();
    await stable();
  };
  const rowPaths = () => [...el.querySelectorAll('[role="treeitem"]')].map((r) => r.getAttribute('data-path'));
  const key = async (k: string) => {
    q('[data-testid="tree"]').dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
    await stable();
  };

  async function create(saved?: string) {
    if (saved !== undefined) localStorage.setItem(KEYS.input, saved);
    fixture = TestBed.createComponent(App);
    el = fixture.nativeElement;
    await stable();
  }

  beforeEach(async () => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
  });

  it('starts with the sample: valid, tree open two levels, stats shown', async () => {
    await create();
    expect(q('[data-testid="input-status"]').textContent).toContain('Valid JSON');
    expect(rowPaths()).toContain('$.address');
    expect(rowPaths()).toContain('$.address.geo');
    expect(rowPaths()).not.toContain('$.address.geo.lat');
    expect(q('[data-testid="stats"]').textContent).toContain('Depth');
    expect(q('[data-testid="path"]').textContent).toBe('$');
  });

  it('shows the error with line, column, excerpt and caret', async () => {
    await create();
    await type('{\n  "a": 1,\n  "b" 2\n}');
    const box = q('[data-testid="error"]');
    expect(box.textContent).toContain(`Line 3, column 7: Expected ':' after property name "b"`);
    expect(box.querySelector('pre')?.textContent).toContain('3 │   "b" 2');
    expect(box.querySelector('pre')?.textContent).toContain('│       ^');
    expect(q('[data-testid="empty"]').textContent).toContain('Fix the error');
    expect(q('#editor').getAttribute('aria-invalid')).toBe('true');
  });

  it('jumps to the error in the editor', async () => {
    await create();
    await type('[1, 2,, 3]');
    await click('Go to error');
    const ta = q<HTMLTextAreaElement>('#editor');
    expect(document.activeElement).toBe(ta);
    expect(ta.selectionStart).toBe(6);
  });

  it('auto-repairs almost-JSON in one click', async () => {
    await create(BROKEN_SAMPLE);
    expect(button('Auto-repair').textContent).toContain('fixes');
    await click('Auto-repair');
    expect(q('[data-testid="input-status"]').textContent).toContain('Valid JSON');
    expect(q<HTMLTextAreaElement>('#editor').value).toContain('"published": true');
    expect(q('[data-testid="toast"]').textContent).toContain('Repaired');
  });

  it('formats, minifies and sorts keys', async () => {
    await create('{"b":1,"a":[1,2]}');
    await click('Formatted');
    expect(q('[data-testid="output"]').textContent).toBe('{\n  "b": 1,\n  "a": [\n    1,\n    2\n  ]\n}');
    const sort = el.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    sort.click();
    await stable();
    expect(q('[data-testid="output"]').textContent?.startsWith('{\n  "a"')).toBe(true);
    await click('Minify input');
    expect(q<HTMLTextAreaElement>('#editor').value).toBe('{"a":[1,2],"b":1}');
    const select = q<HTMLSelectElement>('select');
    select.value = '4';
    select.dispatchEvent(new Event('change'));
    await click('Format input');
    expect(q<HTMLTextAreaElement>('#editor').value).toBe('{\n    "a": [\n        1,\n        2\n    ],\n    "b": 1\n}');
    expect(JSON.parse(localStorage.getItem(KEYS.settings)!)).toEqual({ indent: 4, sortKeys: true });
  });

  it('expands and collapses with the mouse and the keyboard', async () => {
    await create('{"a":{"b":{"c":1}},"z":[true,null]}');
    expect(rowPaths()).toEqual(['$', '$.a', '$.a.b', '$.z', '$.z[0]', '$.z[1]']);
    await click('Expand $.a.b');
    expect(rowPaths()).toContain('$.a.b.c');

    await click('Collapse');
    expect(rowPaths()).toEqual(['$', '$.a', '$.z']);
    await key('ArrowDown'); // $.a
    await key('ArrowRight'); // open $.a
    expect(rowPaths()).toEqual(['$', '$.a', '$.a.b', '$.z']);
    await key('ArrowRight'); // go to $.a.b
    expect(q('[data-testid="path"]').textContent).toBe('$.a.b');
    await key('ArrowLeft'); // closed → go to parent
    expect(q('[data-testid="path"]').textContent).toBe('$.a');
    await key('ArrowLeft'); // collapse $.a
    expect(rowPaths()).toEqual(['$', '$.a', '$.z']);
    await key('End');
    expect(q('[data-testid="path"]').textContent).toBe('$.z');
    await key('Enter');
    expect(rowPaths()).toEqual(['$', '$.a', '$.z', '$.z[0]', '$.z[1]']);
    expect(q('[role="treeitem"][data-path="$.z"]').getAttribute('aria-expanded')).toBe('true');
    await key('Enter');
    expect(rowPaths()).toEqual(['$', '$.a', '$.z']);

    await click('Expand all');
    expect(rowPaths().length).toBe(7);
  });

  it('searches, reveals hidden matches and steps through them', async () => {
    await create('{"a":{"deep":{"name":"Ada"}},"list":[{"name":"Bob"},{"name":"ada lovelace"}]}');
    expect(rowPaths()).not.toContain('$.a.deep.name');
    const search = q<HTMLInputElement>('input[type="search"]');
    search.value = 'ada';
    search.dispatchEvent(new Event('input'));
    await stable();
    expect(q('[data-testid="match-count"]').textContent).toContain('2 matches');
    expect(rowPaths()).toContain('$.a.deep.name');
    expect(el.querySelectorAll('.match').length).toBe(2);

    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await stable();
    expect(q('[data-testid="path"]').textContent).toBe('$.a.deep.name');
    await click('Next match');
    expect(q('[data-testid="path"]').textContent).toBe('$.list[1].name');
    expect(q('[data-testid="match-count"]').textContent).toContain('2 / 2');

    search.value = 'nothing-here';
    search.dispatchEvent(new Event('input'));
    await stable();
    expect(q('[data-testid="match-count"]').textContent).toContain('No matches');
  });

  it('copies the selected path and value', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await create('{"menu":[{"vegan option":true}]}');
    await click('Expand all');
    (el.querySelector('[data-path=\'$.menu[0]["vegan option"]\']') as HTMLElement).click();
    await stable();
    await click('Copy path');
    expect(writeText).toHaveBeenLastCalledWith('$.menu[0]["vegan option"]');
    await click('Copy JS');
    expect(writeText).toHaveBeenLastCalledWith('data.menu[0]["vegan option"]');
    await click('Copy value');
    expect(writeText).toHaveBeenLastCalledWith('true');
    expect(q('[data-testid="toast"]').textContent).toContain('Copied value');
  });

  it('warns about duplicate keys', async () => {
    await create('{"id":1,"id":2}');
    expect(q('[data-testid="duplicates"]').textContent).toContain('$.id');
  });

  it('handles empty input and remembers what you typed', async () => {
    await create();
    await click('Clear');
    expect(q('[data-testid="input-status"]').textContent).toContain('Empty');
    expect(q('[data-testid="empty"]').textContent).toContain('Nothing to show');
    await type('[1]');
    expect(localStorage.getItem(KEYS.input)).toBe('[1]');
  });

  it('virtualises a 10,000 record document', async () => {
    await create();
    await click('Large (10k)');
    await click('Expand all');
    expect(q('[data-testid="stats"]').textContent).toContain('70003');
    const rendered = el.querySelectorAll('[role="treeitem"]').length;
    expect(rendered).toBeGreaterThan(0);
    expect(rendered).toBeLessThan(200);
  });

  it('toggles the dark theme', async () => {
    await create();
    await click('Switch to dark theme');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem(KEYS.theme)).toBe('dark');
  });
});
