import { ComponentFixture, TestBed } from '@angular/core/testing';
import { App } from './app';
import { RosterStore } from './roster-store';

// jsdom has no dialogs and no workers. Without a worker the planner runs on the page.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
  this.dispatchEvent(new Event('close'));
};

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let store: RosterStore;
  const page = () => fixture.nativeElement as HTMLElement;
  const text = () => page().querySelector('aside')!.textContent!.replace(/\s+/g, ' ');
  const button = (name: string | RegExp, root: ParentNode = page()) => {
    const found = [...root.querySelectorAll('button')].find((b) => {
      const label = b.getAttribute('aria-label') ?? b.textContent!.trim();
      return typeof name === 'string' ? label === name : name.test(label);
    });
    if (!found) throw new Error(`No button ${name}`);
    return found;
  };
  const click = async (name: string | RegExp) => {
    button(name).click();
    await settle();
  };
  const settle = async () => {
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
  };
  const open = async () => {
    TestBed.resetTestingModule();
    fixture = TestBed.createComponent(App);
    store = TestBed.inject(RosterStore);
    await settle();
  };

  beforeEach(async () => {
    localStorage.clear();
    await open();
  });

  it('plans the example and explains the open shift', () => {
    expect(text()).toContain('1 shift open 57 of 58 shifts filled');
    expect(text()).toContain('Proven: no plan can fill more');
    expect(text()).toContain('These 4 Vet shifts cannot all be filled');
    expect(page().querySelectorAll('.bar-open')).toHaveLength(1);
  });

  it('applies a suggestion, lists the changes and can undo both', async () => {
    await click(/^Apply: Bruno works on Wed/);
    expect(text()).toContain('Every shift is filled');
    expect(text()).toMatch(/\d+ changes? to the old plan/);
    expect(store.broken().size).toBe(0);
    await click('Undo');
    await click('Undo');
    expect(text()).toContain('1 shift open');
  });

  it('shows for one shift who could take it, and assigns against a rule only as locked', async () => {
    button(/Vet, open$/).click();
    await settle();
    expect(text()).toContain('Nobody has this shift.');
    expect(text()).toContain('not trained for Vet');
    const id = store.open()[0].id;
    store.give(id, 'farah', true);
    expect(store.notice()).toContain('Farah cannot take');
    store.give(id, 'bruno');
    expect(store.open()).toHaveLength(1);
    await click('Assign anyway: Bruno');
    expect(text()).toContain('Bruno has this shift.');
    expect(text()).toContain('Away on Wed');
    expect(store.locked().has(id)).toBe(true);
    await click('Close');
    expect(text()).toContain('breaks a rule');
  });

  it('swaps two people on the same day', () => {
    const { assign } = store.plan();
    const [early, late] = ['early', 'late'].map((n) =>
      store.slots().find((s) => s.shift === n && s.skill === 'Desk' && assign[s.id])!,
    );
    expect(early.day).toBe(late.day);
    store.give(early.id, assign[late.id]);
    expect(store.plan().assign[early.id]).toBe(assign[late.id]);
    expect([undefined, assign[early.id]]).toContain(store.plan().assign[late.id]);
    const people = Object.values(store.plan().assign).length;
    expect(people).toBeGreaterThanOrEqual(56);
  });

  it('marks somebody away and repairs the week', async () => {
    const slot = store.slots().filter((s) => store.plan().assign[s.id] === 'mina')[0];
    store.selection.set({ kind: 'person', id: 'mina' });
    await settle();
    const select = page().querySelectorAll('aside select')[
      slot.day - store.week()
    ] as HTMLSelectElement;
    select.value = 'off';
    select.dispatchEvent(new Event('change'));
    await settle();
    expect(text()).toContain('Mina has a shift that breaks a rule now.');
    await click('Repair week');
    expect(store.broken().size).toBe(0);
    expect(store.plan().assign[slot.id]).not.toBe('mina');
  });

  it('changes rules in a dialog and refuses wrong numbers', async () => {
    await click('Shifts and rules');
    const dialog = page().querySelector('dialog')!;
    const fields = dialog.querySelectorAll<HTMLInputElement>('input[type=number]');
    const type = async (i: number, value: string) => {
      fields[i].value = value;
      fields[i].dispatchEvent(new Event('input'));
      await settle();
    };
    await type(0, '99');
    expect(dialog.textContent).toContain('Rest must be between 0 and 24 hours.');
    expect(button('Save', dialog).disabled).toBe(true);
    await type(0, '8');
    await click('Save');
    expect(store.roster().rules.rest).toBe(8);
    expect(page().querySelector('dialog')).toBeNull();
  });

  it('starts empty, adds a person and remembers everything after a reload', async () => {
    await click('Shifts and rules');
    await click('Start with an empty team');
    expect(page().textContent).toContain('Nobody in the team yet');
    await click('Add a person');
    const name = page().querySelector<HTMLInputElement>('aside input[maxlength]')!;
    name.value = 'Zeynep';
    name.dispatchEvent(new Event('change'));
    await settle();
    await open();
    expect(store.roster().people.map((p) => p.name)).toEqual(['Zeynep']);
  });

  it('keeps every week on its own', async () => {
    await click('Week after');
    expect(text()).toContain('This week is not planned');
    await click('Plan week');
    expect(store.broken().size).toBe(0);
    await click('Week before');
    expect(text()).toContain('57 of 58');
  });
});
