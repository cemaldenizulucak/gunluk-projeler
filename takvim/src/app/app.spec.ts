import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import { IDBFactory } from 'fake-indexeddb';
import { App } from './app';
import { CalendarStore } from './calendar-store';
import { allOccurrences } from './engine/events';
import { dayOf } from './engine/time';
import { EventDb } from './event-db';

/** Wednesday 6 January 2027, 10:00 in Istanbul. */
const NOW = Date.UTC(2027, 0, 6, 7);
const monday = dayOf(2027, 1, 4);

async function start() {
  const fixture = TestBed.createComponent(App);
  const store = TestBed.inject(CalendarStore);
  await vi.waitFor(() => expect(store.status()).not.toBe('loading'));
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  const all = (name: RegExp) =>
    [...root.querySelectorAll<HTMLElement>('button')].filter((b) =>
      name.test(b.getAttribute('aria-label') ?? b.textContent!.trim()),
    );
  const click = async (name: RegExp) => {
    const [button] = all(name);
    if (!button) throw new Error(`No button ${name}`);
    button.click();
    await fixture.whenStable();
  };
  const field = (label: string) =>
    [...root.querySelectorAll('label')]
      .find((l) => l.textContent!.trim().startsWith(label))!
      .querySelector<HTMLInputElement>('input, select')!;
  const type = async (label: string, value: string, event = 'input') => {
    const input = field(label);
    input.value = value;
    input.dispatchEvent(new Event(event, { bubbles: true }));
    await fixture.whenStable();
  };
  const key = async (target: EventTarget, init: KeyboardEventInit) => {
    target.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }),
    );
    await fixture.whenStable();
  };
  const text = () => root.textContent!.replace(/\s+/g, ' ');
  const hours = (title: string, weeks = 3) =>
    allOccurrences(store.events(), monday, monday + weeks * 7 - 1, store.zone())
      .filter((o) => o.title === title)
      .map((o) => `${o.fromDay - monday} ${o.startMin / 60}`);
  return { fixture, store, root, all, click, type, field, key, text, hours };
}

describe('App', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    globalThis.indexedDB = new IDBFactory();
    localStorage.clear();
    localStorage.setItem('standing:settings', JSON.stringify({ zone: 'Europe/Istanbul' }));
    window.matchMedia ??= ((media: string) => ({
      matches: false,
      media,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
    })) as never;
  });
  afterEach(() => vi.useRealTimers());

  it('makes a repeating event and shows it before it is saved', async () => {
    const app = await start();
    await app.click(/^New event$/);
    await app.type('Title', 'Tea');
    await app.type('Repeats', 'weekly', 'change');
    expect(app.all(/^Tea, Wed 6 Jan, 11:00 to 12:00/)).toHaveLength(1);
    expect(app.text()).toContain('Every week on Wednesday');
    expect(app.hours('Tea')).toEqual([]);
    await app.click(/^Friday$/);
    expect(app.all(/^Tea, /)).toHaveLength(2);
    await app.click(/^Save$/);
    expect(app.hours('Tea')).toEqual(['2 11', '4 11', '9 11', '11 11', '16 11', '18 11']);
  });

  it('keeps events after a reload, also an empty calendar', async () => {
    const app = await start();
    app.store.create({ day: monday, title: 'Stays' });
    app.store.save();
    await vi.waitFor(async () =>
      expect((await TestBed.inject(EventDb).load())?.some((e) => e.title === 'Stays')).toBe(true),
    );
    app.store.clear();
    await vi.waitFor(async () => expect(await TestBed.inject(EventDb).load()).toEqual([]));
  });

  it('moves one date with the keyboard and widens it to all from the message', async () => {
    const app = await start();
    const [block] = app.all(/^Climbing, Mon 4 Jan/);
    await app.key(block, { key: 'ArrowDown', altKey: true });
    expect(app.hours('Climbing', 1)).toEqual(['0 18.75', '2 18.5']);
    expect(app.text()).toContain('Changed only Mon 4 Jan');
    await app.click(/^All dates$/);
    expect(app.hours('Climbing', 1)).toEqual(['0 18.75', '2 18.75']);
    // One step back undoes the whole move, not only the widening.
    await app.click(/^Undo$/);
    expect(app.hours('Climbing', 1)).toEqual(['0 18.5', '2 18.5']);
  });

  it('changes this and later dates from the panel', async () => {
    const app = await start();
    await app.click(/^Climbing, Wed 6 Jan/);
    await app.click(/^This and later$/);
    await app.type('Title', 'Swimming');
    expect(app.all(/^Swimming/)).toHaveLength(1);
    await app.click(/^Save$/);
    expect(app.hours('Climbing')).toEqual(['0 18.5']);
    expect(app.hours('Swimming')).toEqual(['2 18.5', '7 18.5', '9 18.5', '14 18.5', '16 18.5']);
  });

  it('removes one date and puts it back from the list', async () => {
    const app = await start();
    await app.click(/^Climbing, Mon 4 Jan/);
    await app.click(/^Delete this date$/);
    expect(app.hours('Climbing', 1)).toEqual(['2 18.5']);
    // The list starts at the opened date, so go one week back and look ahead.
    app.store.step(-1);
    await app.fixture.whenStable();
    await app.click(/^Climbing, Mon 28 Dec/);
    expect(app.text()).toContain('removed');
    await app.click(/^Put Mon 4 Jan back$/);
    expect(app.hours('Climbing', 1)).toEqual(['0 18.5', '2 18.5']);
  });

  it('does not save a closed draft, but can bring it back', async () => {
    const app = await start();
    await app.click(/^Dentist/);
    await app.type('Title', 'Barber');
    await app.key(document, { key: 'Escape' });
    expect(app.all(/^Dentist/)).toHaveLength(1);
    await app.click(/^Bring back$/);
    expect(app.field('Title').value).toBe('Barber');
    expect(app.store.canUndo()).toBe(false);
  });

  it('announces clock changes that move an event on this screen', async () => {
    const app = await start();
    expect(app.text().includes('Clocks in')).toBe(false);
    app.store.goTo(dayOf(2027, 3, 10));
    await app.fixture.whenStable();
    expect(app.text()).toContain(
      'Clocks in New York go forward 1 hour on Sun 14 Mar. From then on, events kept in New York time are 1 hour earlier here.',
    );
    // The change is on Sunday, so Thursday of that week still has the old hour.
    expect(app.all(/^New York sync, Thu 11 Mar, 18:00/)).toHaveLength(1);
    await app.click(/^Later$/);
    expect(app.all(/^New York sync, Thu 18 Mar, 17:00/)).toHaveLength(1);
  });

  it('refuses an end before the start and says so', async () => {
    const app = await start();
    await app.click(/^Dentist/);
    await app.type('Ends', '2027-01-01', 'change');
    expect(app.text()).toContain('The end is before the start.');
    expect(app.store.dirty()).toBe(false);
  });

  it('hides a calendar and switches views with keys', async () => {
    const app = await start();
    app.root.querySelector<HTMLInputElement>('[aria-label="Show Health"]')!.click();
    await app.fixture.whenStable();
    expect(app.all(/^Climbing/)).toHaveLength(0);
    await app.key(document.body, { key: 'm' });
    expect(app.root.querySelector('app-month-view')).not.toBeNull();
    expect(app.all(/^Standup/).length).toBeGreaterThan(15);
  });

  it('works without storage and says that nothing is kept', async () => {
    globalThis.indexedDB = {
      open: () => {
        throw new Error('blocked');
      },
    } as never;
    const app = await start();
    expect(app.text()).toContain('Not saved');
    expect(app.all(/^Standup/)).toHaveLength(5);
  });
});
