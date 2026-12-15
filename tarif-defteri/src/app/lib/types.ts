/** One ingredient line, already parsed. `amount` is null for "salt, to taste". */
export interface Ingredient {
  amount: number | null;
  unit: string;
  name: string;
}

export interface Recipe {
  id: string;
  title: string;
  description: string;
  servings: number;
  minutes: number;
  tags: string[];
  ingredients: Ingredient[];
  steps: string[];
  favorite: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ShoppingItem {
  /** name + base unit, so "200 g flour" and "0.5 kg flour" end up on one line. */
  key: string;
  name: string;
  amount: number | null;
  unit: string;
  checked: boolean;
  /** Recipe titles this line came from. */
  sources: string[];
}

export type RecipeDraft = Omit<Recipe, 'id' | 'createdAt' | 'updatedAt' | 'favorite'>;
