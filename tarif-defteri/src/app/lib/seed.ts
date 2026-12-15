import { parseIngredient } from './quantity';
import { Ingredient, Recipe } from './types';

interface SeedRecipe {
  title: string;
  description: string;
  servings: number;
  minutes: number;
  tags: string[];
  ingredients: string[];
  steps: string[];
}

const SEED: SeedRecipe[] = [
  {
    title: 'Red Lentil Soup',
    description: 'Silky lentil soup with a buttery paprika drizzle. Ready in half an hour.',
    servings: 4,
    minutes: 30,
    tags: ['soup', 'vegetarian'],
    ingredients: [
      '1 cup red lentils',
      '1 onion',
      '1 carrot',
      '1 tbsp tomato paste',
      '1.5 l water',
      '1 tsp cumin',
      '2 tbsp butter',
      '1 tsp paprika',
      'Salt',
      '1 lemon',
    ],
    steps: [
      'Rinse the lentils until the water runs clear.',
      'Soften the chopped onion and carrot in a little butter for 5 minutes.',
      'Stir in the tomato paste and cumin, then add the lentils and water.',
      'Simmer for 20 minutes, blend until smooth and season with salt.',
      'Melt the rest of the butter with the paprika and drizzle on top. Serve with lemon.',
    ],
  },
  {
    title: 'Chickpea & Spinach Stew',
    description: 'A quick pantry stew with warm spices. Great with rice or flatbread.',
    servings: 3,
    minutes: 25,
    tags: ['vegetarian', 'quick', 'dinner'],
    ingredients: [
      '1 can chickpeas',
      '200 g spinach',
      '1 onion',
      '2 cloves garlic',
      '400 g tomatoes',
      '1 tsp smoked paprika',
      '2 tbsp olive oil',
      'Salt',
    ],
    steps: [
      'Fry the onion in olive oil until golden, add the garlic and paprika.',
      'Add the chopped tomatoes and drained chickpeas; simmer 10 minutes.',
      'Stir in the spinach until it wilts. Season and serve.',
    ],
  },
  {
    title: 'Fluffy Yogurt Pancakes',
    description: 'Thick, tender pancakes; the yogurt keeps them soft for hours.',
    servings: 2,
    minutes: 20,
    tags: ['breakfast', 'sweet', 'quick'],
    ingredients: [
      '1 cup flour',
      '3/4 cup yogurt',
      '1 egg',
      '1/4 cup milk',
      '1 tbsp sugar',
      '1 tsp baking powder',
      '1 pinch salt',
      '1 tbsp butter',
    ],
    steps: [
      'Whisk the yogurt, egg and milk together.',
      'Fold in the flour, sugar, baking powder and salt; leave lumpy.',
      'Cook spoonfuls in a buttered pan over medium heat, 2 minutes per side.',
    ],
  },
  {
    title: 'Lemon Herb Chicken Traybake',
    description:
      'Chicken, potatoes and vegetables roasted on one tray. Few dishes, lots of flavour.',
    servings: 4,
    minutes: 55,
    tags: ['dinner', 'oven'],
    ingredients: [
      '800 g chicken thighs',
      '600 g potatoes',
      '1 red pepper',
      '1 onion',
      '4 cloves garlic',
      '1 lemon',
      '2 tsp dried thyme',
      '3 tbsp olive oil',
      'Salt',
      'Black pepper',
    ],
    steps: [
      'Heat the oven to 210 °C.',
      'Cut the potatoes, pepper and onion into chunks and spread them on a tray.',
      'Rub the chicken with oil, garlic, thyme, lemon zest, salt and pepper; lay it on top.',
      'Roast for 40 minutes, squeeze over the lemon juice and roast 5 more.',
    ],
  },
  {
    title: 'Garlic Tomato Pasta',
    description:
      'Weeknight pasta where the tomatoes melt into a sauce in the time the pasta cooks.',
    servings: 2,
    minutes: 15,
    tags: ['quick', 'dinner', 'vegetarian'],
    ingredients: [
      '200 g pasta',
      '250 g cherry tomatoes',
      '3 cloves garlic',
      '3 tbsp olive oil',
      '1 bunch basil',
      '40 g parmesan',
      'Salt',
    ],
    steps: [
      'Boil the pasta in salted water.',
      'Meanwhile cook the garlic in olive oil, add the halved tomatoes and crush them as they soften.',
      'Toss the pasta with the sauce, a splash of pasta water, basil and parmesan.',
    ],
  },
  {
    title: 'Oat & Banana Breakfast Bars',
    description: 'No added sugar bars to bake on Sunday and grab all week.',
    servings: 8,
    minutes: 35,
    tags: ['breakfast', 'sweet', 'oven'],
    ingredients: [
      '2 cups oats',
      '3 bananas',
      '1/2 cup walnuts',
      '1/3 cup raisins',
      '1 tsp cinnamon',
      '1 egg',
    ],
    steps: [
      'Heat the oven to 180 °C and line a small tin.',
      'Mash the bananas and mix in the egg, oats, cinnamon, walnuts and raisins.',
      'Press into the tin and bake 25 minutes. Cool before slicing.',
    ],
  },
];

/** Starter recipes for the very first visit, so the app is never empty. */
export function seedRecipes(now = Date.now()): Recipe[] {
  return SEED.map((s, i) => ({
    ...s,
    id: `seed-${i + 1}`,
    ingredients: s.ingredients
      .map((l) => parseIngredient(l))
      .filter((x): x is Ingredient => x !== null),
    favorite: i === 0,
    createdAt: now - i * 60_000,
    updatedAt: now - i * 60_000,
  }));
}
