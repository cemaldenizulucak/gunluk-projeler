import { seedRecipes } from './seed';
import { makeBackup, parseBackup } from './validate';

describe('backup files', () => {
  it('round-trips an export', () => {
    const recipes = seedRecipes(5);
    const back = parseBackup(makeBackup(recipes));
    expect(back.errors).toEqual([]);
    expect(back.recipes).toEqual(recipes);
  });

  it('explains broken files instead of throwing', () => {
    expect(parseBackup('{oops').errors).toEqual(['The file is not valid JSON.']);
    expect(parseBackup('{"a":1}').errors).toEqual(['Expected a list of recipes.']);
  });

  it('keeps good recipes and reports the bad ones', () => {
    const r = parseBackup(
      JSON.stringify([
        {
          title: 'Toast',
          servings: 1,
          steps: ['Toast it'],
          ingredients: [{ amount: 1, unit: 'slice', name: 'bread' }],
          tags: [' Quick '],
        },
        { title: 'No food', servings: 2, steps: [], ingredients: [] },
        { title: 'Bad amount', servings: 2, steps: [], ingredients: [{ amount: -1, name: 'x' }] },
        { servings: 2 },
        { title: 'Zero', servings: 0, steps: [], ingredients: [{ name: 'x' }] },
      ]),
    );
    expect(r.recipes).toHaveLength(1);
    expect(r.recipes[0]).toMatchObject({
      title: 'Toast',
      tags: ['quick'],
      favorite: false,
      minutes: 0,
    });
    expect(r.recipes[0].id).toBeTruthy();
    expect(r.errors).toEqual([
      'No food: no ingredients',
      'Bad amount: an ingredient is invalid',
      'Recipe #4: missing title',
      'Zero: servings must be 1 or more',
    ]);
  });
});
