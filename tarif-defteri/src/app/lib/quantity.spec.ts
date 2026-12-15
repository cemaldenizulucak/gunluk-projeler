import {
  formatAmount,
  formatIngredient,
  ingredientKey,
  parseAmount,
  parseIngredient,
  scaleFactor,
} from './quantity';

describe('parseAmount', () => {
  it.each([
    ['2', 2],
    ['1.5', 1.5],
    ['1,5', 1.5],
    ['1/2', 0.5],
    ['1 1/2', 1.5],
    ['½', 0.5],
    ['1½', 1.5],
    ['1 ¾', 1.75],
  ])('reads %s', (raw, n) => expect(parseAmount(raw)).toBeCloseTo(n));

  it('rejects text and zero denominators', () => {
    expect(parseAmount('some')).toBeNull();
    expect(parseAmount('1/0')).toBeNull();
  });
});

describe('parseIngredient', () => {
  it('splits amount, unit and name', () => {
    expect(parseIngredient('1 1/2 cups flour')).toEqual({
      amount: 1.5,
      unit: 'cup',
      name: 'flour',
    });
    expect(parseIngredient('200g sugar')).toEqual({ amount: 200, unit: 'g', name: 'sugar' });
    expect(parseIngredient('2 tablespoons of olive oil')).toEqual({
      amount: 2,
      unit: 'tbsp',
      name: 'olive oil',
    });
    expect(parseIngredient('3 cloves garlic')).toEqual({
      amount: 3,
      unit: 'clove',
      name: 'garlic',
    });
  });

  it('keeps unknown words as part of the name', () => {
    expect(parseIngredient('2 eggs')).toEqual({ amount: 2, unit: '', name: 'eggs' });
    expect(parseIngredient('1 garlic bulb')).toEqual({ amount: 1, unit: '', name: 'garlic bulb' });
  });

  it('handles lines without an amount and empty lines', () => {
    expect(parseIngredient('  Salt, to taste ')).toEqual({
      amount: null,
      unit: '',
      name: 'Salt, to taste',
    });
    expect(parseIngredient('   ')).toBeNull();
  });
});

describe('formatAmount', () => {
  it('uses kitchen fractions for volume units', () => {
    expect(formatAmount(1.5, 'cup')).toBe('1½');
    expect(formatAmount(1 / 3, 'cup')).toBe('⅓');
    expect(formatAmount(2)).toBe('2');
    expect(formatAmount(1.37)).toBe('1⅜');
    expect(formatAmount(1.3)).toBe('1.3');
  });

  it('uses decimals for metric units', () => {
    expect(formatAmount(266.666, 'g')).toBe('267');
    expect(formatAmount(1.25, 'kg')).toBe('1.25');
  });
});

describe('formatIngredient', () => {
  it('scales and moves large metric amounts up a unit', () => {
    expect(formatIngredient({ amount: 600, unit: 'g', name: 'potatoes' }, 2)).toBe(
      '1.2 kg potatoes',
    );
    expect(formatIngredient({ amount: 1, unit: 'cup', name: 'flour' }, 1.5)).toBe('1½ cup flour');
    expect(formatIngredient({ amount: 1, unit: '', name: 'egg' }, 0.5)).toBe('½ egg');
    expect(formatIngredient({ amount: null, unit: '', name: 'Salt' }, 3)).toBe('Salt');
  });
});

describe('ingredientKey', () => {
  it('matches singular and plural, ignores notes', () => {
    expect(ingredientKey('Tomatoes')).toBe(ingredientKey('tomato'));
    expect(ingredientKey('Eggs (large)')).toBe('egg');
    expect(ingredientKey('Onion, chopped')).toBe('onion');
    expect(ingredientKey('Grass')).toBe('grass');
  });
});

describe('scaleFactor', () => {
  it('is the ratio of servings and safe for bad input', () => {
    expect(scaleFactor(4, 6)).toBe(1.5);
    expect(scaleFactor(0, 6)).toBe(1);
    expect(scaleFactor(4, Number.NaN)).toBe(1);
  });
});
