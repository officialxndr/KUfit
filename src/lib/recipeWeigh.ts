/**
 * The numbers behind weighing a recipe: how much of each ingredient to aim for, when the scale is
 * "right on", and what one bowl out of a pot comes to. No UI and no database in here.
 */
import { servingGrams } from '@/lib/foodUnits';
import type { Recipe, RecipeIngredient } from '@/types';

/** go = keep pouring, near = slow down, hit = right on, over = past it, piece = nothing to hit. */
export type WeighState = 'go' | 'near' | 'hit' | 'over' | 'piece';

/** How close counts as right on: 3 g, tighter for small amounts, a little looser for big ones. */
export function tolerance(target: number): number {
  if (target <= 25) return 1;
  if (target <= 75) return 2;
  return Math.max(3, Math.round(target * 0.01));
}

/** How far out "go slow" starts. */
export function nearRange(target: number): number {
  return Math.min(40, Math.max(tolerance(target) + 2, target * 0.14));
}

export function weighState(grams: number, target: number, whole = false): WeighState {
  if (whole || !(target > 0)) return 'piece';
  const left = target - grams;
  if (Math.abs(left) <= tolerance(target)) return 'hit';
  if (left < 0) return 'over';
  return left <= nearRange(target) ? 'near' : 'go';
}

/** A weight as the ring shows it: whole grams, one decimal while the amount is tiny. */
export const showGrams = (g: number, target = 100): string => {
  const n = Math.max(0, g);
  return target > 0 && target < 10 ? String(Math.round(n * 10) / 10) : String(Math.round(n));
};

export function weighMessage(grams: number, target: number, whole = false): string {
  const state = weighState(grams, target, whole);
  const say = (n: number) => showGrams(n, target);
  if (state === 'piece') return target > 0 ? `The recipe says ${say(target)} g. Yours is fine.` : 'Any amount is fine';
  if (state === 'hit') return 'Right on';
  if (state === 'over') return `${say(grams - target)} g over`;
  if (state === 'near') return `${say(target - grams)} g, go slow`;
  return `${say(target - grams)} g to go`;
}

/** How far around the ring, and how far into the second lap. The extra lap runs at double speed so a little shows. */
export function ringFill(grams: number, target: number, whole = false): { lap: number; extra: number } {
  if (!(target > 0)) return { lap: 0, extra: 0 };
  const part = Math.max(0, grams) / target;
  const state = weighState(grams, target, whole);
  if (state === 'hit') return { lap: 1, extra: 0 };
  return { lap: Math.min(1, part), extra: state === 'over' ? Math.min(1, Math.max(0.03, (part - 1) * 2)) : 0 };
}

const PIECE = /\b(thighs?|breasts?|drumsticks?|wings?|steaks?|fill?ets?|chops?|eggs?|bananas?|apples?|oranges?|pears?|avocados?|potato(es)?|tomato(es)?|onions?|carrots?|zucchinis?|(bell|sweet|red|green|yellow) peppers?|cucumbers?|lemons?|limes?|tortillas?|wraps?|buns?|rolls?|bagels?|pitas?|muffins?|sausages?|patt(y|ies)|hot dogs?|bratwursts?|tenderloins?|cutlets?)\b/;
const NOT_PIECE = /\b(ground|minced|mince|shredded|pulled|diced|chopped|sliced|cubed|grated|mashed|crushed|powder(ed)?|dried|flakes?|sauce|paste|puree|juice|oil|butter|soup|canned|frozen|whites?|liquid|cherry|grape|fries|chips?|salad|spray|seasoning|black|cayenne|spice)\b/;
/** Things you'd put in whole rather than trim to fit: a chicken thigh, an egg, a tortilla. */
export function looksWhole(name: string): boolean {
  const n = name.toLowerCase();
  return PIECE.test(n) && !NOT_PIECE.test(n);
}
export const isWhole = (i: RecipeIngredient): boolean => i.whole ?? looksWhole(i.foodItem.name);

/** What the recipe asks for, in grams, when you make this many servings. */
export function targetGrams(recipe: Recipe, i: RecipeIngredient, servings: number, stretch = 1): number {
  return servingGrams(i.foodItem).grams * i.quantity * (servings / (recipe.servings || 1)) * stretch;
}
/** Grams back into the multiplier an ingredient is stored as. */
export const quantityFor = (i: RecipeIngredient, grams: number): number => {
  const one = servingGrams(i.foodItem).grams;
  return one > 0 ? Math.max(0, grams) / one : 0;
};

export interface Nutrition { calories: number; protein: number; carbs: number; fat: number }
/** Totals for a list of ingredients at the given multipliers. */
export function sumNutrition(items: { food: Nutrition; quantity: number }[]): Nutrition {
  return items.reduce((t, { food, quantity: q }) => ({
    calories: t.calories + food.calories * q, protein: t.protein + food.protein * q, carbs: t.carbs + food.carbs * q, fat: t.fat + food.fat * q,
  }), { calories: 0, protein: 0, carbs: 0, fat: 0 });
}

/** How many servings a bowl is, out of a finished batch. */
export const bowlServings = (bowlG: number, batchG: number, servings: number): number =>
  (batchG > 0 ? (Math.max(0, bowlG) / batchG) * servings : 0);

/** Servings step by one, with a half below one. */
export const stepServings = (n: number, dir: number): number => {
  if (dir > 0) return n < 1 ? 1 : Math.floor(n + 1e-6) + 1;
  return n <= 1 ? 0.5 : Math.ceil(n - 1e-6) - 1;
};

/** The next one to weigh after `from`, wrapping round to any you skipped. Null when all are done. */
export function nextUnweighed(ids: string[], done: (id: string) => boolean, from: string | null): string | null {
  const at = from ? ids.indexOf(from) : -1;
  const order = [...ids.slice(at + 1), ...ids.slice(0, at + 1)];
  return order.find((id) => id !== from && !done(id)) ?? null;
}

export const servingsText = (n: number): string => `${+n.toFixed(2)} serving${Math.abs(n - 1) < 0.005 ? '' : 's'}`;
