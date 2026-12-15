import { seedRecipes } from './seed';
import { EMPTY_SEARCH, searchRecipes, tagCounts } from './search';

const recipes = seedRecipes(1_000_000);
const titles = (h: { recipe: { title: string } }[]) => h.map((x) => x.recipe.title);

describe('searchRecipes', () => {
  it('returns everything, newest first, with no filters', () => {
    const hits = searchRecipes(recipes, EMPTY_SEARCH);
    expect(hits).toHaveLength(recipes.length);
    expect(hits[0].recipe.title).toBe('Red Lentil Soup');
  });

  it('needs every word of the text to match title, tags or ingredients', () => {
    expect(titles(searchRecipes(recipes, { ...EMPTY_SEARCH, text: 'garlic pasta' }))).toEqual([
      'Garlic Tomato Pasta',
    ]);
    expect(titles(searchRecipes(recipes, { ...EMPTY_SEARCH, text: 'walnut' }))).toEqual([
      'Oat & Banana Breakfast Bars',
    ]);
  });

  it('filters by tag, favourites and time', () => {
    expect(searchRecipes(recipes, { ...EMPTY_SEARCH, tag: 'breakfast' })).toHaveLength(2);
    expect(titles(searchRecipes(recipes, { ...EMPTY_SEARCH, favoritesOnly: true }))).toEqual([
      'Red Lentil Soup',
    ]);
    expect(
      searchRecipes(recipes, { ...EMPTY_SEARCH, maxMinutes: 20, sort: 'time' }).map(
        (h) => h.recipe.minutes,
      ),
    ).toEqual([15, 20]);
  });

  it('ranks by how much of the recipe you already have', () => {
    const hits = searchRecipes(recipes, {
      ...EMPTY_SEARCH,
      have: ['Chickpeas', 'spinach', 'onion', 'garlic', 'tomatoes', 'smoked paprika'],
      sort: 'match',
    });
    expect(hits[0].recipe.title).toBe('Chickpea & Spinach Stew');
    expect(hits[0].coverage).toBe(1);
    expect(hits[0].missing).toEqual([]);
    // Recipes that use none of these ingredients are left out.
    expect(titles(hits)).not.toContain('Oat & Banana Breakfast Bars');
  });

  it('matches whole words only and ignores staples like salt', () => {
    const hits = searchRecipes(recipes, { ...EMPTY_SEARCH, have: ['egg'], sort: 'match' });
    expect(titles(hits).sort()).toEqual(['Fluffy Yogurt Pancakes', 'Oat & Banana Breakfast Bars']);
    const pancakes = hits.find((h) => h.recipe.title === 'Fluffy Yogurt Pancakes')!;
    expect(pancakes.missing).not.toContain('salt');
    expect(pancakes.missing).toContain('flour');
  });
});

describe('tagCounts', () => {
  it('counts tags, most used first', () => {
    const t = tagCounts(recipes);
    expect(t[0]).toEqual({ tag: 'dinner', count: 3 });
    expect(t.find((x) => x.tag === 'soup')).toEqual({ tag: 'soup', count: 1 });
  });
});
