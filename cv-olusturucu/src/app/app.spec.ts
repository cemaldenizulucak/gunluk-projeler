import { ComponentFixture, TestBed } from '@angular/core/testing';
import { App } from './app';
import { KEYS } from './storage';
import { emptyResume, toExport } from './lib/resume';

const q = <T extends Element = HTMLElement>(root: HTMLElement, sel: string): T => {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`not found: ${sel}`);
  return el;
};
const button = (root: HTMLElement, text: string): HTMLButtonElement => {
  const b = [...root.querySelectorAll('button')].find((x) => x.textContent?.trim() === text || x.getAttribute('aria-label') === text);
  if (!b) throw new Error(`no button ${text}`);
  return b;
};

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let el: HTMLElement;

  async function create() {
    fixture = TestBed.createComponent(App);
    el = fixture.nativeElement;
    await fixture.whenStable();
  }
  const stable = () => fixture.whenStable();
  const type = async (sel: string, value: string) => {
    const input = q<HTMLInputElement | HTMLTextAreaElement>(el, sel);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    await stable();
  };
  const paper = () => q(el, '#paper');
  const saved = () => JSON.parse(localStorage.getItem(KEYS.resume) ?? 'null');

  beforeEach(async () => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
  });

  it('starts with the sample resume, banner and a full strength score', async () => {
    await create();
    expect(el.querySelector('[data-testid="sample-banner"]')).toBeTruthy();
    expect(paper().textContent).toContain('Alex Morgan');
    expect(paper().textContent).toContain('Present');
    expect(q(el, '[data-testid="score"]').textContent?.trim()).toBe('100%');
  });

  it('updates the live preview as you type and autosaves', async () => {
    await create();
    await type('#name', 'Miray Deniz');
    await type('#title', 'Angular Developer');
    expect(paper().textContent).toContain('Miray Deniz');
    expect(paper().textContent).toContain('Angular Developer');
    expect(saved().name).toBe('Miray Deniz');
    expect(el.textContent).toContain('miray-deniz-resume.pdf');
  });

  it('shows validation errors for name, email and date order', async () => {
    await create();
    await type('#name', '');
    expect(el.textContent).toContain('Your name is required.');
    await type('#email', 'not-an-email');
    expect(el.textContent).toContain("doesn't look like an email");
    await type('#exp-end-1', '2020-01');
    expect(el.textContent).toContain('End date is before the start date.');
  });

  it('clears to an empty state and can undo', async () => {
    await create();
    button(el, 'Clear').click();
    await stable();
    expect(el.querySelector('[data-testid="paper-empty"]')).toBeTruthy();
    expect(el.textContent).toContain('No roles yet.');
    expect(el.querySelector('[data-testid="sample-banner"]')).toBeNull();
    expect(saved().name).toBe('');

    button(el, 'Undo').click();
    await stable();
    expect(paper().textContent).toContain('Alex Morgan');
  });

  it('adds, reorders and removes experience entries', async () => {
    await create();
    expect(el.querySelectorAll('[data-testid="exp-item"]').length).toBe(2);
    button(el, '+ Add role').click();
    await stable();
    await type('#exp-role-2', 'Intern');
    expect(el.querySelectorAll('[data-testid="paper-exp"]').length).toBe(3);

    button(el, 'Move role 3 up').click();
    await stable();
    const roles = [...el.querySelectorAll('[data-testid="paper-exp"] h3')].map((h) => h.textContent!.trim());
    expect(roles[1]).toContain('Intern');

    button(el, 'Remove role 1').click();
    await stable();
    expect(el.querySelectorAll('[data-testid="exp-item"]').length).toBe(2);
    expect(saved().experience[0].role).toBe('Intern');
  });

  it('switches template and accent and remembers them', async () => {
    await create();
    expect(paper().dataset['template']).toBe('modern');
    [...el.querySelectorAll<HTMLButtonElement>('.tpl')].find((b) => b.textContent?.includes('Compact'))!.click();
    button(el, 'Teal accent').click();
    await stable();
    expect(paper().dataset['template']).toBe('compact');
    expect(paper().style.getPropertyValue('--accent')).toBe('#0f766e');
    expect(JSON.parse(localStorage.getItem(KEYS.settings)!)).toEqual({ template: 'compact', accent: '#0f766e' });
  });

  it('restores saved data on reload instead of the sample', async () => {
    localStorage.setItem(KEYS.resume, JSON.stringify({ ...emptyResume(), name: 'Saved Person', skills: ['Go'] }));
    await create();
    expect(el.querySelector('[data-testid="sample-banner"]')).toBeNull();
    expect(paper().textContent).toContain('Saved Person');
    expect(q<HTMLTextAreaElement>(el, '#skills').value).toBe('Go');
  });

  it('imports a JSON file and reports a broken one', async () => {
    await create();
    const input = q<HTMLInputElement>(el, '[data-testid="import"]');
    const pick = async (file: File) => {
      Object.defineProperty(input, 'files', { value: [file], configurable: true });
      await fixture.componentInstance.importFile({ target: input } as unknown as Event);
      await stable();
    };

    await pick(new File(['{oops'], 'bad.json'));
    expect(q(el, '[role="alert"]').textContent).toContain('not valid JSON');

    const text = toExport({ ...emptyResume(), name: 'Imported One', summary: 'Hi' }, { template: 'classic', accent: '#be123c' });
    await pick(new File([text], 'cv.json'));
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(paper().textContent).toContain('Imported One');
    expect(paper().dataset['template']).toBe('classic');
    expect(q(el, '[data-testid="toast"]').textContent).toContain('Imported cv.json');
  });

  it('toggles dark theme on the editor', async () => {
    await create();
    button(el, 'Switch to dark theme').click();
    await stable();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem(KEYS.theme)).toBe('dark');
  });
});
