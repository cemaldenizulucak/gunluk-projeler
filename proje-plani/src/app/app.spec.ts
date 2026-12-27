import { ComponentFixture, TestBed } from '@angular/core/testing';
import { App } from './app';
import { toDay, toIso } from './engine/calendar';
import { emptyPlan, type Plan } from './engine/plan';
import { KEYS, PlanStore } from './plan-store';

const task = (id: string, days: number, phase = '') => ({
  id,
  name: id,
  phase,
  days,
  notBefore: null,
  progress: 0,
});
/** design 3 → build 5 → launch, texts 1 → launch; starts Monday 4 January 2027 */
const small: Plan = {
  ...emptyPlan('2027-01-04'),
  name: 'Site',
  tasks: [
    task('design', 3, 'One'),
    task('build', 5, 'One'),
    task('texts', 1, 'Two'),
    task('launch', 0, 'Two'),
  ],
  links: [
    { from: 'design', to: 'build', type: 'FS', lag: 0 },
    { from: 'build', to: 'launch', type: 'FS', lag: 0 },
    { from: 'texts', to: 'launch', type: 'FS', lag: 0 },
  ],
};

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let el: HTMLElement;
  let store: PlanStore;

  const q = <T extends Element = HTMLElement>(selector: string): T => {
    const found = el.querySelector<T>(selector);
    if (!found) throw new Error(`not found: ${selector}`);
    return found;
  };
  const text = (id: string) => q(`[data-testid="${id}"]`).textContent!.replace(/\s+/g, ' ').trim();
  const row = (id: string) => q(`[data-row="${id}"]`);
  const stable = () => fixture.whenStable();
  const click = async (name: string) => {
    const label = (b: Element) =>
      (b.getAttribute('aria-label') ?? b.textContent ?? '').replace(/\s+/g, ' ').trim();
    const found = [...el.querySelectorAll<HTMLElement>('button')].find((b) => label(b) === name);
    if (!found) throw new Error(`no button: ${name}`);
    found.click();
    await stable();
  };
  const fill = async (selector: string, value: string, type = 'change') => {
    const field = q<HTMLInputElement>(selector);
    field.value = value;
    field.dispatchEvent(new Event(type));
    await stable();
  };
  const key = async (target: HTMLElement, name: string, more: KeyboardEventInit = {}) => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, ...more }));
    await stable();
  };
  const select = async (id: string) => {
    row(id).click();
    await stable();
  };
  const pointer = async (target: EventTarget, type: string, x: number, y = 0) => {
    const init = { clientX: x, clientY: y, pointerId: 1, button: 0, bubbles: true };
    target.dispatchEvent(new PointerEvent(type, init));
    await stable();
  };
  const part = (id: string, name: string) => q(`[data-task="${id}"] [data-part="${name}"]`);
  const start = async (plan: Plan | null = small) => {
    if (plan) localStorage.setItem(KEYS.plan, JSON.stringify(plan));
    fixture = TestBed.createComponent(App);
    el = fixture.nativeElement;
    store = TestBed.inject(PlanStore);
    store.zoom.set('weeks');
    await stable();
    // jsdom has no layout: without a width every drag would be at the edge and scroll.
    const box = el.querySelector('app-gantt-chart > div');
    if (box) box.getBoundingClientRect = () => new DOMRect(-1000, 0, 3000, 600);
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

  it('opens with the example and names the finish', async () => {
    await start(null);
    expect(text('finish')).toMatch(/^Finishes \w{3}, \d+ \w{3} \d{4}$/);
    expect(text('target')).toBe('Target 3 working days to spare');
    expect(text('baseline')).toBe('on plan');
    expect(el.textContent).toContain('This is an invented example.');
  });

  it('shows the saved plan, its critical path and why a date is what it is', async () => {
    await start();
    expect(text('finish')).toBe('Finishes Wed, 13 Jan 2027');
    expect(row('texts').getAttribute('aria-label')).toBe(
      'texts: 1 working day, 4 Jan to 4 Jan, 7 working days of slack',
    );
    await select('build');
    expect(text('reason')).toBe('Held here by: “design” finishes.');
    expect(text('slack')).toContain('Critical');
  });

  it('tries out a delay without changing the plan, then applies it', async () => {
    await start();
    await select('texts');
    await fill('[data-testid="slip"]', '7', 'input');
    expect(text('verdict')).toBe('The finish does not move.');
    await fill('[data-testid="slip"]', '9', 'input');
    expect(text('verdict')).toBe('The finish moves by 2 working days, to Fri, 15 Jan 2027.');
    expect(text('finish')).toBe('Would finish Fri, 15 Jan 2027 +2 days');
    expect(store.plan().tasks[2].days).toBe(1);
    await click('Put in the plan');
    expect(store.plan().tasks[2].days).toBe(10);
    expect(text('finish')).toBe('Finishes Fri, 15 Jan 2027');
    await click('Undo');
    expect(text('finish')).toBe('Finishes Wed, 13 Jan 2027');
  });

  it('applies a late start as a date', async () => {
    await start();
    await select('build');
    await click('Starts late');
    await fill('[data-testid="slip"]', '2', 'input');
    await click('Put in the plan');
    expect(store.plan().tasks[1].notBefore).toBe('2027-01-11');
  });

  it('moves a bar by dragging, with a preview on the way', async () => {
    await start();
    await pointer(part('texts', 'bar'), 'pointerdown', 100);
    await pointer(document, 'pointermove', 100 + 14 * 12);
    expect(text('finish')).toBe('Would finish Mon, 18 Jan 2027 +3 days');
    expect(store.plan().tasks[2].notBefore).toBeNull();
    await pointer(document, 'pointerup', 100 + 14 * 12);
    expect(store.plan().tasks[2].notBefore).toBe('2027-01-18');
  });

  it('says what holds a task that is dragged too far to the left', async () => {
    await start();
    await pointer(part('build', 'bar'), 'pointerdown', 100);
    await pointer(document, 'pointermove', 64);
    await pointer(document, 'pointerup', 64);
    expect(text('message')).toBe('build: 7 Jan is the earliest. Held here by: “design” finishes.');
    expect(store.canUndo()).toBe(true);
    expect(store.plan().tasks[1].notBefore).toBeNull();
  });

  it('drops a drag on Escape and treats a small move as a click', async () => {
    await start();
    await pointer(part('texts', 'bar'), 'pointerdown', 100);
    await pointer(document, 'pointermove', 300);
    await key(document.body, 'Escape');
    await pointer(document, 'pointerup', 300);
    expect(text('finish')).toContain('Finishes');
    await pointer(part('design', 'bar'), 'pointerdown', 100);
    await pointer(document, 'pointermove', 102);
    await pointer(document, 'pointerup', 102);
    expect(store.selectedId()).toBe('design');
    expect(store.canUndo()).toBe(false);
  });

  it('changes the length at the right edge', async () => {
    await start();
    await pointer(part('design', 'edge'), 'pointerdown', 100);
    await pointer(document, 'pointermove', 100 + 24);
    await pointer(document, 'pointerup', 100 + 24);
    expect(store.plan().tasks[0].days).toBe(5);
  });

  it('links two tasks by dragging onto a row, and refuses a loop', async () => {
    await start();
    // Rows: One, design, build, Two, texts, launch
    const middle = (index: number) => index * 36 + 18;
    await pointer(part('design', 'link'), 'pointerdown', 50, middle(1));
    await pointer(document, 'pointermove', 60, middle(4));
    await pointer(document, 'pointerup', 60, middle(4));
    expect(store.plan().links.at(-1)).toEqual({ from: 'design', to: 'texts', type: 'FS', lag: 0 });
    await pointer(part('launch', 'link'), 'pointerdown', 50, middle(5));
    await pointer(document, 'pointermove', 60, middle(1));
    await pointer(document, 'pointerup', 60, middle(1));
    expect(text('message')).toMatch(/^That would make a loop: design → .+ → launch → design\.$/);
    expect(store.plan().links).toHaveLength(4);
  });

  it('works from the keyboard', async () => {
    await start();
    row('texts').focus();
    await key(row('texts'), 'ArrowRight');
    await key(row('texts'), 'ArrowRight');
    expect(store.plan().tasks[2].notBefore).toBe('2027-01-06');
    await key(row('texts'), 'ArrowRight', { shiftKey: true });
    expect(store.plan().tasks[2].days).toBe(2);
    await key(row('texts'), 'z', { ctrlKey: true });
    await key(row('texts'), 'z', { ctrlKey: true });
    // Quick presses in a row are one step.
    expect(store.plan().tasks[2]).toEqual(small.tasks[2]);
    await key(row('texts'), 'ArrowUp');
    expect(store.selectedId()).toBe('build');
    await key(row('build'), 'Delete');
    expect(store.plan().links).toContainEqual({ from: 'design', to: 'launch', type: 'FS', lag: 0 });
    expect(store.selectedId()).toBe('texts');
  });

  it('edits a task and explains values it cannot use', async () => {
    await start();
    await select('design');
    await fill('#task-days', '2.5');
    expect(q('[role="alert"]').textContent).toContain('whole days');
    expect(store.plan().tasks[0].days).toBe(3);
    await fill('#task-days', '4');
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(text('finish')).toBe('Finishes Thu, 14 Jan 2027');
    await fill('#task-name', '   ');
    expect(q('[role="alert"]').textContent).toContain('needs a name');
  });

  it('offers only tasks that make no loop, and edits a link', async () => {
    await start();
    await select('build');
    const options = [...q('[data-testid="add-link"]').children].map((o) => o.textContent?.trim());
    expect(options).toEqual(['Add a task to wait for…', 'texts']);
    await fill('[aria-label="How it depends on design"]', 'SS');
    await fill('[aria-label="Working days to wait after design"]', '1');
    expect(text('reason')).toBe('Held here by: “design” starts, plus 1 working day.');
    await click('Stop waiting for design');
    expect(text('reason')).toBe('Starts with the project.');
  });

  it('measures against a baseline', async () => {
    await start();
    expect(text('baseline')).toBe('not set');
    await click('Set to now');
    expect(text('baseline')).toBe('on plan');
    await select('build');
    await fill('#task-days', '4');
    expect(text('baseline')).toBe('−1 day');
  });

  it('changes the calendar and shows the new finish first', async () => {
    await start();
    await click('Calendar');
    await fill('#off-from', '2027-01-07', 'input');
    await click('Add');
    expect(text('plan-result')).toBe('Finishes Thu, 14 Jan 2027');
    q<HTMLInputElement>('app-plan-dialog input[type=checkbox]').click();
    await stable();
    expect(text('plan-result')).toBe('Finishes Tue, 19 Jan 2027');
    q('app-plan-dialog form').dispatchEvent(new Event('submit'));
    await stable();
    expect(text('finish')).toBe('Finishes Tue, 19 Jan 2027');
    expect(el.querySelector('app-plan-dialog')).toBeNull();
  });

  it('starts empty, and the first task gets a panel', async () => {
    await start(null);
    await click('Start empty');
    expect(q('h1').textContent).toContain('No tasks yet');
    await click('Add task');
    expect(q<HTMLInputElement>('#task-name').value).toBe('New task');
    expect(store.plan().tasks).toHaveLength(1);
  });

  it('folds a phase', async () => {
    await start();
    q('[aria-expanded]').click();
    await stable();
    expect(el.querySelector('[data-row="design"]')).toBeNull();
    expect(row('texts')).toBeTruthy();
  });

  it('refuses a broken file and keeps the plan', async () => {
    await start();
    store.open('{oops');
    await stable();
    expect(text('message')).toBe('This file is not a Slackline plan.');
    store.open(JSON.stringify({ ...small, start: 'soon' }));
    await stable();
    expect(text('message')).toBe('The plan has no valid start date.');
    expect(store.plan().tasks).toHaveLength(4);
  });

  it('survives unreadable storage and says so', async () => {
    localStorage.setItem(KEYS.plan, '{"tasks":1}');
    await start(null);
    expect(text('message')).toContain('could not be read');
  });

  it('saves every change', async () => {
    await start();
    await select('texts');
    await fill('#task-date', toIso(toDay('2027-02-01')));
    const saved = JSON.parse(localStorage.getItem(KEYS.plan)!) as Plan;
    expect(saved.tasks[2].notBefore).toBe('2027-02-01');
  });
});
