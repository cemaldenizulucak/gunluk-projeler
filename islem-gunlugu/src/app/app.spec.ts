import { ComponentFixture, TestBed } from '@angular/core/testing';
import { App } from './app';
import { decode } from './components/import-dialog';
import { ticks } from './components/equity-chart';
import { JournalStore } from './journal-store';
import { KEYS, parseJournal } from './storage';

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let el: HTMLElement;
  let store: JournalStore;

  const q = <T extends Element = HTMLElement>(selector: string): T => {
    const found = el.querySelector<T>(selector);
    if (!found) throw new Error(`not found: ${selector}`);
    return found;
  };
  const testId = (name: string) => q(`[data-testid="${name}"]`);
  const stable = () => fixture.whenStable();
  const click = async (name: string | RegExp, within = 'app-root, *') => {
    const found = [...el.querySelectorAll<HTMLElement>('button')]
      .filter((b) => b.closest(within))
      .find((b) => {
        const text = (b.getAttribute('aria-label') ?? b.textContent ?? '')
          .replace(/\s+/g, ' ')
          .trim();
        return typeof name === 'string' ? text === name : name.test(text);
      });
    if (!found) throw new Error(`no button: ${name}`);
    found.click();
    await stable();
  };
  const fill = async (selector: string, value: string, type = 'input') => {
    const field = q<HTMLInputElement>(selector);
    field.value = value;
    field.dispatchEvent(new Event(type));
    await stable();
  };
  const start = async () => {
    fixture = TestBed.createComponent(App);
    el = fixture.nativeElement;
    store = TestBed.inject(JournalStore);
    await stable();
  };
  const fillTrade = async (exit = '110') => {
    await fill('#trade-symbol', 'acme');
    await fill('#trade-qty', '10');
    await fill('#trade-entry', '100');
    await fill('#trade-stop', '95');
    await fill('#trade-exit', exit);
    await fill('#trade-openedAt', '2026-12-01T10:00');
    await fill('#trade-closedAt', '2026-12-01T12:00');
  };

  beforeEach(() => {
    localStorage.clear();
    // jsdom has the element but not the modal behaviour.
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.open = false;
      this.dispatchEvent(new Event('close'));
    };
  });

  it('opens with labelled sample trades and an honest verdict', async () => {
    await start();
    expect(el.textContent).toContain('invented sample trades');
    expect(testId('verdict').textContent).toBe('This could still be luck');
    expect(store.edge().low!).toBeLessThan(0);
  });

  it('compares the result with and without a habit', async () => {
    await start();
    const before = store.summary().net;
    await click(/^after a loss .* Leave out$/);
    expect(store.whatIf()!.edge.verdict).toBe('edge');
    expect(store.whatIf()!.summary.net).toBeGreaterThan(before);
    expect(store.summary().net).toBe(before);
    expect(testId('what-if').textContent).toContain('hindsight');
    expect(testId('what-if-curve').getAttribute('d')).not.toBe(testId('curve').getAttribute('d'));
    await click('Put back after a loss');
    expect(el.querySelector('[data-testid="what-if"]')).toBeNull();
  });

  it('does not offer to leave out trades by how long they lasted', async () => {
    await start();
    await click('Time held');
    expect(el.querySelector('app-breakdown-panel input[type=checkbox]')).toBeNull();
    expect(q('app-breakdown-panel').textContent).toContain('only known afterwards');
  });

  it('adds a first trade in place of the sample, and undoes that', async () => {
    await start();
    const sample = store.trades().length;
    await click('Add trade');
    await fillTrade();
    expect(testId('preview').textContent).toContain('+2.00R');
    await click('Add trade', 'dialog');
    expect(el.querySelector('dialog')).toBeNull();
    expect(store.trades()).toHaveLength(1);
    expect(store.trades()[0]).toMatchObject({ symbol: 'ACME', side: 'long', stop: 95 });
    expect(testId('verdict').textContent).toBe('Too few trades to judge');
    await click('Undo');
    expect(store.trades()).toHaveLength(sample);
    expect(store.isSample()).toBe(true);
    await click('Redo');
    expect(store.trades()).toHaveLength(1);
  });

  it('explains a stop on the wrong side and does not save it', async () => {
    await start();
    await click('Add trade');
    await fillTrade();
    await fill('#trade-stop', '105');
    await click('Add trade', 'dialog');
    expect(q('#error-stop').textContent).toContain('below the entry');
    expect(q('#trade-stop').getAttribute('aria-invalid')).toBe('true');
    expect(store.isSample()).toBe(true);
  });

  it('edits and deletes from the list', async () => {
    await start();
    await click('Trades');
    await click(/^Edit /);
    const id = [...el.querySelectorAll('tbody tr')].length && store.closed().at(-1)!.trade.id;
    await fill('#trade-note', 'checked');
    await click('Save trade');
    expect(store.trades().find((t) => t.id === id)!.note).toBe('checked');
    await fill('[aria-label="Search trades"]', 'checked');
    expect(el.querySelectorAll('tbody tr')).toHaveLength(1);
    const count = store.trades().length;
    q<HTMLInputElement>('tbody input').click();
    await stable();
    await click('Delete 1');
    expect(store.trades()).toHaveLength(count - 1);
  });

  it('imports a broker file, and adds nothing when it is imported again', async () => {
    await start();
    for (const expected of ['Trades found: 4 new.', '4 already in your journal']) {
      await click('Import');
      await click('Try an example broker file');
      expect(testId('import-summary').textContent).toContain(expected);
      if (expected.includes('new.')) await click('Import 4 trades');
    }
    expect(store.trades()).toHaveLength(4);
    expect(q<HTMLButtonElement>('dialog .btn-main').disabled).toBe(true);
  });

  it('says what is wrong with text that is not a table', async () => {
    await start();
    await click('Import');
    await fill('#paste', 'hello');
    await click('Read rows');
    expect(q('dialog [role=alert]').textContent).toContain('No columns found');
  });

  it('filters by period and carries the earlier result into the starting balance', async () => {
    await start();
    const cut = store.closed()[50].closedAt.slice(0, 10);
    const total = store.startBalance() + store.summary().net;
    await fill('[aria-label="From"]', cut, 'change');
    expect(store.closed().length).toBeLessThan(store.allClosed().length);
    expect(store.chartStart() + store.summary().net).toBeCloseTo(total, 6);
    await fill('[aria-label="From"]', '2040-01-01', 'change');
    expect(el.textContent).toContain('No trades match these filters.');
    await click('Show all trades');
    expect(store.isFiltered()).toBe(false);
  });

  it('reads the chart with the keyboard', async () => {
    await start();
    q('app-equity-chart svg').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Home', bubbles: true }),
    );
    await stable();
    expect(q('app-equity-chart [aria-live]').textContent).toContain('balance $');
  });

  it('opens the trades of a day from the calendar', async () => {
    await start();
    await click(/Show them\.$/);
    expect(store.filters().from).toBe(store.filters().to);
    expect(el.querySelectorAll('tbody tr')).toHaveLength(store.closed().length);
  });

  it('keeps the journal for the next visit', async () => {
    await start();
    await click('Start empty');
    expect(el.textContent).toContain('Your journal is empty');
    TestBed.resetTestingModule();
    await start();
    expect(store.trades()).toEqual([]);
    expect(store.isSample()).toBe(false);
  });

  it('drops a damaged trade, keeps the rest and a backup', async () => {
    await start();
    const saved = JSON.parse(localStorage.getItem(KEYS.journal)!);
    const count = saved.trades.length;
    saved.trades[0].qty = 'many';
    localStorage.setItem(KEYS.journal, JSON.stringify(saved));
    TestBed.resetTestingModule();
    await start();
    expect(store.trades()).toHaveLength(count - 1);
    expect(store.message()).toContain('1 trade could not be read');
    expect(localStorage.getItem(`${KEYS.journal}:backup`)).toContain('many');
  });
});

describe('helpers', () => {
  it('survive nonsense in storage', () => {
    for (const raw of [null, '', '{', '[]', '{"trades":3}']) expect(parseJournal(raw)).toBeNull();
    expect(parseJournal('{"trades":[null,{}],"startBalance":-5,"currency":"XXX"}')).toEqual({
      journal: { trades: [], startBalance: 10_000, currency: 'USD', sample: false },
      dropped: 2,
    });
  });
  it('decode a UTF-16 export', () => {
    const bytes = new Uint8Array([0xff, 0xfe, 0x61, 0x00, 0x3b, 0x00]);
    expect(decode(bytes)).toBe('a;');
  });
  it('choose round axis values', () => {
    expect(ticks(24_300, 35_100, 5)).toEqual([25_000, 30_000, 35_000]);
    expect(ticks(-1.2, 1.2, 5)).toHaveLength(5);
  });
});
