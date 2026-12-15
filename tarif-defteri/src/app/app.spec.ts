import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { RecipeStore } from './recipe.store';
import { MemoryStorage, RECIPE_STORAGE } from './storage';

describe('Recipe Box (app flows)', () => {
  let fixture: ComponentFixture<App>;
  let el: HTMLElement;
  let router: Router;
  let storage: MemoryStorage;
  let store: RecipeStore;

  const all = <T extends Element = HTMLElement>(sel: string) => [...el.querySelectorAll<T>(sel)];
  const q = <T extends Element = HTMLElement>(sel: string): T => {
    const found = el.querySelector<T>(sel);
    if (!found) throw new Error(`not found: ${sel}`);
    return found;
  };
  const button = (text: string): HTMLButtonElement => {
    const b = all<HTMLButtonElement>('button, a').find((x) =>
      x.textContent?.trim().startsWith(text),
    );
    if (!b) throw new Error(`no button "${text}"`);
    return b as HTMLButtonElement;
  };
  const stable = async () => {
    await fixture.whenStable();
    await new Promise((r) => setTimeout(r));
    await fixture.whenStable();
  };
  const go = async (url: string) => {
    await router.navigateByUrl(url);
    await stable();
  };
  const type = async (input: HTMLInputElement | HTMLTextAreaElement, value: string) => {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await stable();
  };
  const cardTitles = () => all('ul.grid li a').map((a) => a.textContent?.trim());

  beforeEach(async () => {
    storage = new MemoryStorage();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        { provide: RECIPE_STORAGE, useValue: storage },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(App);
    el = fixture.nativeElement;
    router = TestBed.inject(Router);
    store = TestBed.inject(RecipeStore);
    await store.ready;
    await go('/');
  });

  it('seeds starter recipes on the first visit and saves them', async () => {
    expect(cardTitles()).toHaveLength(6);
    expect(q('#results-title').textContent).toContain('6 of 6 recipes');
    expect(await storage.loadRecipes()).toHaveLength(6);
  });

  it('searches by text and by tag, and shows an empty state', async () => {
    await type(q<HTMLInputElement>('input[type=search]'), 'pasta');
    expect(cardTitles()).toEqual(['Garlic Tomato Pasta']);

    await type(q<HTMLInputElement>('input[type=search]'), 'zzz');
    expect(el.textContent).toContain('No recipe matches');
    button('Clear all filters').click();
    await stable();
    expect(cardTitles()).toHaveLength(6);

    button('soup').click();
    await stable();
    expect(cardTitles()).toEqual(['Red Lentil Soup']);
  });

  it('ranks recipes by the ingredients you have', async () => {
    const pantry = q<HTMLInputElement>('#pantry');
    pantry.value = 'egg';
    pantry.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await stable();
    expect(cardTitles().sort()).toEqual(['Fluffy Yogurt Pancakes', 'Oat & Banana Breakfast Bars']);
    expect(el.textContent).toContain('best match first');
    expect(el.textContent).toContain('Missing');
    // Two quick entries without a render in between must both stick.
    for (const x of ['onion', 'garlic']) {
      pantry.value = x;
      pantry.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    }
    await stable();
    expect(store.filters().have).toEqual(['egg', 'onion', 'garlic']);
    for (const x of ['onion', 'garlic'])
      q<HTMLButtonElement>(`button[aria-label="Remove ${x}"]`).click();
    await stable();
    q<HTMLButtonElement>('button[aria-label="Remove egg"]').click();
    await stable();
    expect(cardTitles()).toHaveLength(6);
  });

  it('scales servings and builds a merged shopping list', async () => {
    await go('/recipe/seed-3'); // pancakes, serves 2
    expect(q('h1').textContent).toContain('Fluffy Yogurt Pancakes');
    expect(el.textContent).toContain('1 cup flour');
    q<HTMLButtonElement>('button[aria-label="More servings"]').click();
    await stable();
    expect(el.textContent).toContain('1½ cup flour');
    button('Add to shopping list').click();
    await stable();
    expect(el.textContent).toContain('Added 8 ingredients for 3 servings');

    await go('/recipe/seed-6'); // oat bars also use 1 egg
    button('Add to shopping list').click();
    await go('/shopping');
    const lines = all('ul li label').map((l) =>
      [...l.querySelectorAll('span')].map((s) => s.textContent?.trim()).join(' · '),
    );
    expect(lines).toContain('2½ egg · for Fluffy Yogurt Pancakes, Oat & Banana Breakfast Bars');
    expect(lines).toContain('⅜ cup milk · for Fluffy Yogurt Pancakes');
    expect(q('nav').textContent).toContain(String(store.toBuy()));

    all<HTMLInputElement>('ul li input[type=checkbox]')[0].click();
    await stable();
    expect(el.textContent).toContain('1 in the basket');
    button('Remove bought').click();
    await stable();
    expect(store.shopping().some((i) => i.checked)).toBe(false);
    expect((await storage.loadShopping()).length).toBe(store.shopping().length);
  });

  it('validates and saves a new recipe', async () => {
    await go('/new');
    button('Save recipe').click();
    await stable();
    expect(el.textContent).toContain('Give the recipe a title');
    expect(el.textContent).toContain('Add at least one ingredient');

    await type(q<HTMLInputElement>('input[formcontrolname=title]'), 'Mint Tea');
    await type(q<HTMLInputElement>('[data-ing]'), '2 tsp dried mint');
    expect(el.textContent).toContain('→ 2 tsp · dried mint');
    q<HTMLInputElement>('[data-ing]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await stable();
    await type(all<HTMLInputElement>('[data-ing]')[1], '500 ml water');
    await type(q<HTMLTextAreaElement>('[data-step]'), 'Pour boiling water over the mint.');
    await type(q<HTMLInputElement>('input[formcontrolname=tags]'), 'Drink, quick, drink');
    button('Save recipe').click();
    await stable();

    expect(router.url).toMatch(/^\/recipe\//);
    expect(q('h1').textContent).toContain('Mint Tea');
    const saved = (await storage.loadRecipes())!.find((r) => r.title === 'Mint Tea')!;
    expect(saved.ingredients).toEqual([
      { amount: 2, unit: 'tsp', name: 'dried mint' },
      { amount: 500, unit: 'ml', name: 'water' },
    ]);
    expect(saved.tags).toEqual(['drink', 'quick']);
  });

  it('edits an existing recipe with its lines filled in', async () => {
    await go('/edit/seed-5');
    const lines = all<HTMLInputElement>('[data-ing]').map((i) => i.value);
    expect(lines[0]).toBe('200 g pasta');
    await type(q<HTMLInputElement>('input[formcontrolname=title]'), 'Quick Garlic Pasta');
    button('Save recipe').click();
    await stable();
    expect(store.byId().get('seed-5')?.title).toBe('Quick Garlic Pasta');
    expect(store.recipes()).toHaveLength(6);
  });

  it('deletes a recipe and can undo it', async () => {
    await go('/recipe/seed-2');
    button('Delete').click();
    await stable();
    expect(router.url).toBe('/');
    expect(cardTitles()).not.toContain('Chickpea & Spinach Stew');
    button('Undo').click();
    await stable();
    expect(cardTitles()).toContain('Chickpea & Spinach Stew');
    expect((await storage.loadRecipes())!.length).toBe(6);
  });

  it('shows friendly not-found pages', async () => {
    await go('/recipe/nope');
    expect(el.textContent).toContain('Recipe not found');
    await go('/edit/nope');
    expect(el.textContent).toContain('Recipe not found');
    await go('/somewhere');
    expect(el.textContent).toContain('Page not found');
  });

  it('imports a backup file into the store', () => {
    const r = store.importBackup(
      JSON.stringify({
        recipes: [
          {
            id: 'x',
            title: 'Toast',
            servings: 1,
            steps: [],
            ingredients: [{ amount: 1, unit: 'slice', name: 'bread' }],
          },
        ],
      }),
      'replace',
    );
    expect(r.errors).toEqual([]);
    expect(store.recipes().map((x) => x.title)).toEqual(['Toast']);
  });
});
