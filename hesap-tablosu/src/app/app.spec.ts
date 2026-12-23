import { ComponentFixture, TestBed } from '@angular/core/testing';
import { App } from './app';
import { keyOf, parseRef } from './engine/address';
import { SheetStore } from './sheet-store';
import { KEYS } from './storage';

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let el: HTMLElement;
  let store: SheetStore;

  const q = <T extends Element = HTMLElement>(selector: string): T => {
    const found = el.querySelector<T>(selector);
    if (!found) throw new Error(`not found: ${selector}`);
    return found;
  };
  const id = (name: string) => {
    const { r, c } = parseRef(name)!;
    return keyOf(r, c);
  };
  const cell = (name: string) => q(`[data-key="${id(name)}"]`);
  const shown = (name: string) => cell(name).textContent;
  const testId = (name: string) => q(`[data-testid="${name}"]`);
  const grid = () => q('[role="grid"]');
  const stable = () => fixture.whenStable();

  const key = async (target: Element, name: string, init: KeyboardEventInit = {}) => {
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init }),
    );
    await stable();
  };
  const mouse = async (type: string, name: string, init: MouseEventInit = {}) => {
    cell(name).dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...init }));
    await stable();
  };
  const click = async (name: string, init: MouseEventInit = {}) => {
    await mouse('mousedown', name, init);
    await mouse('mouseup', name, init);
  };
  const editor = () => q<HTMLInputElement>('[data-testid="cell-editor"]');
  const write = async (field: HTMLInputElement, text: string) => {
    field.value = text;
    field.setSelectionRange(text.length, text.length);
    field.dispatchEvent(new Event('input'));
    await stable();
  };
  /** Types into a cell the way a person does: select, first key, rest, Enter. */
  const enter = async (name: string, text: string) => {
    await click(name);
    await key(grid(), text[0]);
    await write(editor(), text);
    await key(editor(), 'Enter');
  };
  const button = async (text: string) => {
    const found = [...el.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === text || b.getAttribute('aria-label') === text,
    );
    if (!found) throw new Error(`no button: ${text}`);
    found.click();
    await stable();
  };
  /** jsdom has no ClipboardEvent, so a plain event carries the data. */
  const clipboard = async (type: 'copy' | 'cut' | 'paste', text = '') => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    let data = text;
    Object.assign(event, {
      clipboardData: { setData: (_: string, t: string) => (data = t), getData: () => data },
    });
    grid().dispatchEvent(event);
    await stable();
    return data;
  };

  async function create(saved?: object) {
    if (saved) localStorage.setItem(KEYS.sheet, JSON.stringify(saved));
    fixture = TestBed.createComponent(App);
    store = TestBed.inject(SheetStore);
    el = fixture.nativeElement;
    document.body.append(el);
    await stable();
  }
  const blank = { cells: {}, formats: {}, widths: [] };

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });
  afterEach(() => el.remove());

  it('opens with the example budget, calculated and formatted', async () => {
    await create();
    expect(shown('B11')).toBe('$2,805.00');
    expect(shown('E4')).toBe('Over');
    expect(shown('H6')).toBe('Rent');
  });

  it('types a value over a cell, recalculates and moves down', async () => {
    await create();
    await enter('C4', '400');
    expect(shown('C4')).toBe('$400.00');
    expect(shown('E4')).toBe('Under');
    expect(testId('name-box')).toHaveProperty('value', 'C5');
    expect(testId('recalc').textContent?.trim()).toMatch(/^9 of 25 formulas/);
    expect(cell('E4').className).toMatch(/flash-[ab]/);
    expect(cell('D3').className).not.toMatch(/flash-[ab]/);
  });

  it('cancels an edit with Escape', async () => {
    await create({ ...blank, cells: { A1: 'keep' } });
    await key(grid(), 'F2');
    expect(editor().value).toBe('keep');
    await write(editor(), 'gone');
    await key(editor(), 'Escape');
    expect(shown('A1')).toBe('keep');
    expect(document.activeElement).toBe(grid());
  });

  it('builds a formula by clicking and dragging over cells', async () => {
    await create({ ...blank, cells: { A1: '1', A2: '2', A3: '3' } });
    await click('C1');
    await key(grid(), '=');
    await write(editor(), '=SUM(');
    await mouse('mousedown', 'A1');
    expect(editor().value).toBe('=SUM(A1');
    await mouse('mouseover', 'A3');
    await mouse('mouseup', 'A3');
    expect(editor().value).toBe('=SUM(A1:A3');
    expect(el.querySelectorAll('.ref-box')).toHaveLength(1);
    await key(editor(), 'Enter');
    expect(shown('C1')).toBe('6');
    expect(store.raw(id('C1'))).toBe('=SUM(A1:A3)');
  });

  it('completes function names and shows their arguments', async () => {
    await create(blank);
    await key(grid(), '=');
    await write(editor(), '=me');
    expect(testId('suggestions').textContent).toContain('MEDIAN');
    await key(editor(), 'Tab');
    expect(editor().value).toBe('=MEDIAN(');
    expect(testId('signature').textContent).toContain('MEDIAN(number, …)');
  });

  it('edits through the formula bar', async () => {
    await create(blank);
    const bar = testId('formula-bar') as HTMLInputElement;
    bar.focus();
    await stable();
    await write(bar, '=6*7');
    await key(bar, 'Enter');
    expect(shown('A1')).toBe('42');
  });

  it('explains errors and links related cells', async () => {
    await create({ ...blank, cells: { A1: '=B1/C1', B1: '4', D1: '=A1' } });
    expect(shown('A1')).toBe('#DIV/0!');
    expect(testId('error-help').textContent?.trim()).toBe('Division by zero');
    expect(testId('reads').textContent).toContain('B1');
    expect(testId('used-by').textContent).toContain('D1');
    testId('reads').querySelector('button')!.click();
    await stable();
    expect(testId('name-box')).toHaveProperty('value', 'B1');
  });

  it('copies formulas with shifted references and undoes in one step', async () => {
    await create({ ...blank, cells: { A1: '1', A2: '2', A3: '3', B1: '=A1*10' } });
    await click('B1');
    expect(await clipboard('copy')).toBe('10');
    await click('B2');
    await click('B3', { shiftKey: true });
    await clipboard('paste', '10');
    expect([shown('B2'), shown('B3')]).toEqual(['20', '30']);
    await key(grid(), 'z', { ctrlKey: true });
    expect([shown('B2'), shown('B3')]).toEqual(['', '']);
    await key(grid(), 'y', { ctrlKey: true });
    expect(shown('B3')).toBe('30');
  });

  it('keeps references alive when cells are cut and pasted', async () => {
    await create({ ...blank, cells: { A1: '5', B1: '=A1+1' } });
    const text = await clipboard('cut');
    await click('D4');
    await clipboard('paste', text);
    expect([shown('A1'), shown('D4'), shown('B1')]).toEqual(['', '5', '6']);
    expect(store.raw(id('B1'))).toBe('=D4+1');
  });

  it('pastes a table from another program', async () => {
    await create(blank);
    await clipboard('paste', 'Item\tPrice\r\n"Two\nlines"\t$4.50\r\n');
    expect(shown('A1')).toBe('Item');
    expect(store.raw(id('A2'))).toBe('Two\nlines');
    expect(shown('B2')).toBe('$4.50');
  });

  it('fills down, and inserts and deletes rows without breaking formulas', async () => {
    await create({
      ...blank,
      cells: { A1: '1', A2: '2', A3: '3', B1: '=A1*2', D1: '=SUM(B1:B3)' },
    });
    await click('B1');
    await click('B3', { shiftKey: true });
    await key(grid(), 'd', { ctrlKey: true });
    expect(shown('D1')).toBe('12');
    await click('A2');
    await button('Insert row');
    expect(store.raw(id('D1'))).toBe('=SUM(B1:B4)');
    expect(shown('B3')).toBe('4');
    await button('Delete row');
    expect(store.raw(id('D1'))).toBe('=SUM(B1:B3)');
    expect(shown('D1')).toBe('12');
  });

  it('lets long text run over empty cells, but not over filled ones', async () => {
    const long = 'A sentence that is much wider than one column';
    await create({ ...blank, cells: { A1: long, A2: long, B2: '1' } });
    expect(cell('A1').querySelector('.spill')?.textContent).toBe(long);
    expect(cell('A2').querySelector('.spill')).toBeNull();
    expect(shown('A2')).toBe(long);
  });

  it('refuses to push data off the sheet', async () => {
    await create({ ...blank, cells: { A200: 'last' } });
    await button('Insert row');
    expect(testId('toast').textContent).toContain('No room');
    expect(store.raw(id('A200'))).toBe('last');
  });

  it('formats a selection and sums it in the status bar', async () => {
    await create({ ...blank, cells: { A1: '1.5', A2: '2.25' } });
    await click('A1');
    await click('A2', { shiftKey: true });
    expect(testId('summary').textContent).toBe('Sum 3.75 · Average 1.875 · Count 2');
    const style = testId('style') as HTMLSelectElement;
    style.value = 'currency';
    style.dispatchEvent(new Event('change'));
    await stable();
    await button('Bold');
    expect(shown('A2')).toBe('$2.25');
    expect(cell('A1').className).toContain('font-semibold');
    await button('Fewer decimals');
    expect(shown('A1')).toBe('$1.5');
  });

  it('moves with the keyboard, jumps over data and goes to a typed name', async () => {
    await create({ ...blank, cells: { A1: '1', A2: '2', A3: '3', A9: '9' } });
    const box = testId('name-box') as HTMLInputElement;
    await key(grid(), 'ArrowDown', { ctrlKey: true });
    expect(box.value).toBe('A3');
    await key(grid(), 'ArrowDown', { ctrlKey: true });
    expect(box.value).toBe('A9');
    await key(grid(), 'ArrowRight', { shiftKey: true });
    expect(box.value).toBe('A9:B9');
    box.value = 'zz9';
    await key(box, 'Enter');
    expect(testId('toast').textContent).toContain('"zz9" is not a cell');
    box.value = 'b2:c4';
    await key(box, 'Enter');
    expect(box.value).toBe('B2:C4');
  });

  it('imports a CSV file as one undoable step', async () => {
    await create({ ...blank, cells: { A1: 'old' } });
    const input = testId('file') as HTMLInputElement;
    const file = new File(['a;b\n1;"=A2*3"\n'], 'data.csv');
    file.text = async () => 'a;b\n1;"=A2*3"\n'; // not in every jsdom version
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(testId('toast').textContent).toContain('Imported data.csv'));
    await stable();
    expect(shown('B2')).toBe('3');
    await key(grid(), 'z', { ctrlKey: true });
    expect(shown('A1')).toBe('old');
  });

  it('saves work and restores it, and survives corrupted data', async () => {
    await create(blank);
    await enter('A1', '=2+3');
    expect(JSON.parse(localStorage.getItem(KEYS.sheet)!).cells).toEqual({ A1: '=2+3' });
    el.remove();
    TestBed.resetTestingModule();
    await create();
    expect(shown('A1')).toBe('5');
    el.remove();
    TestBed.resetTestingModule();
    localStorage.setItem(KEYS.sheet, '{broken');
    await create();
    expect(shown('A1')).toBe('Monthly budget');
  });

  it('says so when the browser refuses to save', async () => {
    await create(blank);
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    await enter('A1', '1');
    expect(q('[role="alert"]').textContent).toContain('Not saved');
    spy.mockRestore();
  });

  it('switches examples and keeps the old sheet one undo away', async () => {
    await create();
    const select = testId('templates') as HTMLSelectElement;
    select.value = 'grades';
    select.dispatchEvent(new Event('change'));
    await stable();
    expect(shown('F2')).toBe('A');
    await button('Undo');
    expect(shown('A1')).toBe('Monthly budget');
  });

  it('switches and remembers the theme', async () => {
    await create();
    await button('Dark mode');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem(KEYS.theme)).toBe('dark');
  });
});
