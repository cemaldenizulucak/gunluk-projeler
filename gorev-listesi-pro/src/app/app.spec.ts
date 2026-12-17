import { ComponentFixture, TestBed } from '@angular/core/testing';
import { App } from './app';
import { Task } from './lib/types';
import { MemoryTaskStorage, TASK_STORAGE, TODAY } from './storage';
import { TaskStore } from './task.store';

const TODAY_ISO = '2026-12-17';

describe('Task List Pro (app flows)', () => {
  let fixture: ComponentFixture<App>;
  let el: HTMLElement;
  let storage: MemoryTaskStorage;
  let store: InstanceType<typeof TaskStore>;

  const q = <T extends Element = HTMLElement>(sel: string): T => {
    const found = el.querySelector<T>(sel);
    if (!found) throw new Error(`not found: ${sel}`);
    return found;
  };
  const all = (sel: string) => [...el.querySelectorAll<HTMLElement>(sel)];
  const titles = () => all('app-task-item p.font-medium').map((p) => p.textContent?.trim());
  const stable = async () => {
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
  };
  const press = async (key: string, target: EventTarget = document.body, init: KeyboardEventInit = {}) => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
    await stable();
  };
  const type = async (input: HTMLInputElement, value: string) => {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await stable();
  };
  const button = (text: string) => {
    const b = all('button').find((x) => x.textContent?.trim().startsWith(text));
    if (!b) throw new Error(`no button "${text}"`);
    return b;
  };

  async function setup(initial: Task[] | null = null) {
    storage = new MemoryTaskStorage(initial);
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        { provide: TASK_STORAGE, useValue: storage },
        { provide: TODAY, useValue: () => TODAY_ISO },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(App);
    el = fixture.nativeElement;
    document.body.appendChild(el);
    store = TestBed.inject(TaskStore);
    await stable();
  }

  afterEach(() => el?.remove());

  it('shows example tasks on the first visit, smart-sorted, and saves them', async () => {
    await setup();
    expect(titles()).toHaveLength(6);
    expect(titles()[0]).toBe('Renew library books'); // overdue first
    expect(storage.load()).toHaveLength(7);
    expect(q('nav').textContent).toContain('Overdue');
  });

  it('adds a task with the quick-add syntax and persists it', async () => {
    await setup([]);
    expect(el.textContent).toContain('Your list is empty');
    const input = q<HTMLInputElement>('#quick-add');
    await type(input, 'Ship release notes !high @tomorrow #work');
    expect(q('#quick-add-help').textContent).toContain('Ship release notes');
    expect(q('#quick-add-help').textContent).toContain('Tomorrow');
    q<HTMLFormElement>('form[aria-label="Add a task"]').dispatchEvent(new Event('submit'));
    await stable();
    expect(titles()).toEqual(['Ship release notes']);
    expect(input.value).toBe('');
    expect(storage.load()![0]).toMatchObject({ priority: 'high', due: '2026-12-18', tags: ['work'] });
    expect(q('[aria-live="polite"]').textContent).toContain('Added');
  });

  it('refuses an empty title', async () => {
    await setup([]);
    await type(q<HTMLInputElement>('#quick-add'), '!high #x');
    q<HTMLFormElement>('form[aria-label="Add a task"]').dispatchEvent(new Event('submit'));
    await stable();
    expect(store.entities()).toHaveLength(0);
    expect(q('[aria-live="polite"]').textContent).toContain('Type a title first');
  });

  it('is fully keyboard driven: move, complete, priority, delete, undo', async () => {
    await setup();
    await press('j');
    expect(store.selected()?.title).toBe('Renew library books');
    expect(document.activeElement?.id).toBe('task-seed-3');
    await press('j');
    expect(store.selected()?.title).toBe('Try the keyboard: press ? for all shortcuts');
    await press('3');
    expect(store.entityMap()['seed-1'].priority).toBe('low');
    await press('x');
    expect(store.entityMap()['seed-1'].done).toBe(true);
    expect(titles()).not.toContain('Try the keyboard: press ? for all shortcuts');
    expect(store.selected()?.title).toBe('Prepare sprint demo slides'); // cursor moved on
    expect(document.activeElement?.id).toBe('task-seed-2');
    await press('z');
    expect(store.entityMap()['seed-1'].done).toBe(false);

    store.select('seed-2');
    await press('Delete');
    expect(store.entityMap()['seed-2']).toBeUndefined();
    expect(store.selectedId()).not.toBeNull(); // cursor moved to a neighbour
    await press('z', document.body, { ctrlKey: true });
    expect(store.entityMap()['seed-2']).toBeDefined();
  });

  it('does not fire shortcuts while typing in a field', async () => {
    await setup();
    const search = q<HTMLInputElement>('#search');
    search.focus();
    await press('j', search);
    expect(store.selectedId()).toBeNull();
    await press('/');
    expect(document.activeElement).toBe(search);
  });

  it('switches views with the g-chord and shows empty states', async () => {
    await setup();
    await press('g');
    await press('o');
    expect(q('#list-title').textContent).toContain('Overdue');
    expect(titles()).toEqual(['Renew library books']);
    await press('g');
    await press('d');
    expect(titles()).toEqual(['Quick add understands !high @tomorrow #tag']);
    button('Clear completed').click();
    await stable();
    expect(el.textContent).toContain('No completed tasks yet');
  });

  it('filters by search and tag, with a clear button', async () => {
    await setup();
    await type(q<HTMLInputElement>('#search'), 'zzz');
    expect(el.textContent).toContain('No task matches these filters');
    button('Clear filters').click();
    await stable();
    expect(titles()).toHaveLength(6);
    q<HTMLButtonElement>('nav button[aria-pressed]').click(); // most used tag: #work
    await stable();
    expect(titles()).toEqual(['Prepare sprint demo slides', 'Review pull request for the login form']);
  });

  it('edits a task in an accessible dialog with validation', async () => {
    await setup();
    store.select('seed-6');
    await press('e');
    const dialog = q('[role="dialog"]');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const title = q<HTMLInputElement>('#ed-title');
    expect(document.activeElement).toBe(title);
    await type(title, '   ');
    q<HTMLFormElement>('[role="dialog"] form').dispatchEvent(new Event('submit'));
    await stable();
    expect(el.textContent).toContain('A task needs a title');
    expect(title.getAttribute('aria-invalid')).toBe('true');

    await type(title, 'Read the NgRx SignalStore docs');
    await type(q<HTMLInputElement>('#ed-tags'), '#Learning, angular');
    const prio = q<HTMLSelectElement>('#ed-priority');
    prio.value = 'medium';
    prio.dispatchEvent(new Event('change'));
    q<HTMLFormElement>('[role="dialog"] form').dispatchEvent(new Event('submit'));
    await stable();
    expect(el.querySelector('[role="dialog"]')).toBeNull();
    expect(store.entityMap()['seed-6']).toMatchObject({
      title: 'Read the NgRx SignalStore docs',
      priority: 'medium',
      tags: ['learning', 'angular'],
    });
  });

  it('closes dialogs with Escape and opens shortcut help with ?', async () => {
    await setup();
    await press('?');
    expect(q('[role="dialog"] h2').textContent).toContain('Keyboard shortcuts');
    await press('Escape', q('[role="dialog"]'));
    expect(el.querySelector('[role="dialog"]')).toBeNull();
  });

  it('imports a backup and reports bad files', async () => {
    await setup();
    fixture.componentInstance.importFrom('{"tasks":[{"id":"x","title":"Imported one"}]}');
    await stable();
    expect(titles()).toEqual(['Imported one']);
    fixture.componentInstance.importFrom('not json');
    await stable();
    expect(q('[role="alert"]').textContent).toContain('not valid JSON');
    expect(titles()).toEqual(['Imported one']);
  });

  it('skips corrupted saved tasks instead of crashing', async () => {
    await setup([{ id: 'ok', title: 'Fine' } as Task, { nope: true } as unknown as Task]);
    expect(titles()).toEqual(['Fine']);
  });
});
