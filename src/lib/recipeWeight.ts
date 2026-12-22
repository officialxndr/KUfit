import { servingGrams } from '@/lib/foodUnits';
import type { Recipe } from '@/types';

/** How a recipe's serving is measured: the weight you gave it, or else its ingredients added up. */
export function recipeServing(r: Recipe): { servingSize: number; servingUnit: string; estimatedGrams: number | null } {
  if (r.servingWeightG) return { servingSize: r.servingWeightG, servingUnit: 'g', estimatedGrams: null };
  const total = r.ingredients.reduce((sum, i) => sum + servingGrams(i.foodItem).grams * i.quantity, 0);
  return { servingSize: 1, servingUnit: 'serving', estimatedGrams: total > 0 ? total / (r.servings || 1) : null };
}
