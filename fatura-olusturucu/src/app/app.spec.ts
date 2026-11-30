import { TestBed, ComponentFixture } from '@angular/core/testing';
import { App } from './app';
import { INVOICES_KEY } from './invoice-store';

function q<T extends Element = HTMLElement>(root: HTMLElement, sel: string): T {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`not found: ${sel}`);
  return el;
}

function type(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  el.value = value;
  el.dispatchEvent(new Event('input'));
  el.dispatchEvent(new Event('blur'));
}

function button(root: HTMLElement, text: string): HTMLButtonElement {
  const btn = [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);
  if (!btn) throw new Error(`no button ${text}`);
  return btn;
}

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let el: HTMLElement;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
    fixture = TestBed.createComponent(App);
    el = fixture.nativeElement;
    await fixture.whenStable();
  });

  const rows = () => el.querySelectorAll('[data-testid="item-row"]');
  const total = () => q(el, '[data-testid="grand-total"]').textContent?.trim();

  async function fillValid() {
    type(q(el, '[data-testid="from-name"]'), 'Pixel Studio');
    type(q(el, '[data-testid="to-name"]'), 'Acme Ltd');
    const row = rows()[0];
    type(q(row as HTMLElement, 'input[formcontrolname="description"]'), 'Logo design');
    type(q(row as HTMLElement, 'input[formcontrolname="quantity"]'), '2');
    type(q(row as HTMLElement, 'input[formcontrolname="unitPrice"]'), '150');
    await fixture.whenStable();
  }

  it('starts with an empty list and one line item', () => {
    expect(q(el, 'h1').textContent).toContain('Invoice Generator');
    expect(rows()).toHaveLength(1);
    expect(el.querySelector('[data-testid="empty-list"]')).not.toBeNull();
  });

  it('updates the live preview total as lines change', async () => {
    await fillValid();
    expect(total()).toBe('$360.00'); // 300 + 20 % tax
    button(el, '+ Add line item').click();
    await fixture.whenStable();
    expect(rows()).toHaveLength(2);
    const second = rows()[1] as HTMLElement;
    type(q(second, 'input[formcontrolname="unitPrice"]'), '100');
    type(q(second, 'input[formcontrolname="taxRate"]'), '0');
    await fixture.whenStable();
    expect(total()).toBe('$460.00');
    type(q(el, '[data-testid="discount"]'), '10');
    await fixture.whenStable();
    expect(total()).toBe('$414.00'); // 360 + 90 discounted by 10 %
  });

  it('blocks saving and shows errors when required fields are empty', async () => {
    button(el, 'Save').click();
    await fixture.whenStable();
    expect(q(el, '[data-testid="toast"]').textContent).toContain('need attention');
    expect(el.textContent).toContain('Name is required.');
    expect(el.textContent).toContain('Description is required.');
    expect(localStorage.getItem(INVOICES_KEY)).toBeNull();
  });

  it('saves with Ctrl+S, lists the invoice, then deletes and undoes', async () => {
    await fillValid();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 's', ctrlKey: true }));
    await fixture.whenStable();
    expect(el.querySelectorAll('[data-testid="saved-row"]')).toHaveLength(1);
    expect(q(el, '[data-testid="save-state"]').textContent).toContain('Saved invoice');
    expect(q(el, '[data-testid="outstanding"]').textContent).toBe('$360.00');

    q<HTMLButtonElement>(el, 'button[aria-label^="Delete"]').click();
    await fixture.whenStable();
    expect(el.querySelectorAll('[data-testid="saved-row"]')).toHaveLength(0);
    button(el, 'Undo').click();
    await fixture.whenStable();
    expect(el.querySelectorAll('[data-testid="saved-row"]')).toHaveLength(1);
  });

  it('starts the next invoice with the next number and the same seller', async () => {
    await fillValid();
    button(el, 'Save').click();
    await fixture.whenStable();
    const first = q(el, '[data-testid="preview-number"]').textContent?.trim();
    button(el, 'New').click();
    await fixture.whenStable();
    const second = q(el, '[data-testid="preview-number"]').textContent?.trim();
    expect(second).not.toBe(first);
    expect(second).toMatch(/0002$/);
    expect(q<HTMLInputElement>(el, '[data-testid="from-name"]').value).toBe('Pixel Studio');
    expect(q<HTMLInputElement>(el, '[data-testid="to-name"]').value).toBe('');
  });

  it('removes and duplicates line items', async () => {
    await fillValid();
    q<HTMLButtonElement>(el, 'button[aria-label="Duplicate line 1"]').click();
    await fixture.whenStable();
    expect(rows()).toHaveLength(2);
    expect(total()).toBe('$720.00');
    q<HTMLButtonElement>(el, 'button[aria-label="Remove line 1"]').click();
    q<HTMLButtonElement>(el, 'button[aria-label="Remove line 1"]').click();
    await fixture.whenStable();
    expect(rows()).toHaveLength(0);
    expect(el.textContent).toContain('No line items yet');
    expect(total()).toBe('$0.00');
  });

  it('restores the unsaved draft after a reload', async () => {
    await fillValid();
    fixture.destroy();
    const again = TestBed.createComponent(App);
    await again.whenStable();
    const root: HTMLElement = again.nativeElement;
    expect(q<HTMLInputElement>(root, '[data-testid="to-name"]').value).toBe('Acme Ltd');
  });
});
