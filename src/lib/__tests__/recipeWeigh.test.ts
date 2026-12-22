import { expect, test } from '@jest/globals';

import { bowlServings, looksWhole, nextUnweighed, ringFill, stepServings, targetGrams, tolerance, weighMessage, weighState } from '@/lib/recipeWeigh';
import type { FoodItem, Recipe } from '@/types';

const food = (name: string, servingSize = 100): FoodItem => ({ id: name, name, servingSize, servingUnit: 'g', calories: 100, protein: 1, carbs: 1, fat: 1, source: 'MANUAL', isCustom: true, createdAt: '' } as FoodItem);

test('right on is a few grams either way, tighter for small amounts', () => {
  expect([10, 50, 180, 1000].map(tolerance)).toEqual([1, 2, 3, 10]);
  expect(weighState(177, 180)).toBe('hit');
  expect(weighState(183, 180)).toBe('hit');
  expect(weighState(184, 180)).toBe('over');
  expect(weighState(12, 10)).toBe('over');
  expect(weighState(160, 180)).toBe('near');
  expect(weighState(100, 180)).toBe('go');
});

test('a whole piece is never over', () => {
  expect(weighState(400, 150, true)).toBe('piece');
  expect(ringFill(400, 150, true)).toEqual({ lap: 1, extra: 0 });
  expect(weighMessage(171, 150, true)).toBe('The recipe says 150 g. Yours is fine.');
});

test('the ring closes on a hit and starts a second lap past it', () => {
  expect(ringFill(178, 180)).toEqual({ lap: 1, extra: 0 });
  expect(ringFill(90, 180).lap).toBeCloseTo(0.5);
  expect(ringFill(198, 180).extra).toBeCloseTo(0.2);
  expect(weighMessage(201, 180)).toBe('21 g over');
  expect(weighMessage(168, 180)).toBe('12 g, go slow');
});

test('guesses what goes in whole', () => {
  for (const n of ['Chicken thigh, raw', 'Egg', 'Flour tortilla', 'Sirloin steak', 'Banana']) expect([n, looksWhole(n)]).toEqual([n, true]);
  for (const n of ['White rice, cooked', 'Ground beef 90%', 'Olive oil', 'Egg whites', 'Black pepper', 'Shredded chicken breast', 'Potato chips', 'Banana bread mix powder', 'Eggplant']) expect([n, looksWhole(n)]).toEqual([n, false]);
});

test('targets follow the servings being made', () => {
  const rice = { id: 'r', foodItem: food('Rice'), quantity: 6 };
  const recipe = { servings: 4, ingredients: [rice] } as unknown as Recipe;
  expect(targetGrams(recipe, rice, 1)).toBe(150);
  expect(targetGrams(recipe, rice, 3)).toBe(450);
  expect(targetGrams(recipe, rice, 2, 1.1)).toBeCloseTo(330);
});

test('any order: the next one is whatever is left, wrapping round', () => {
  const done = new Set(['c']);
  const has = (id: string) => done.has(id);
  expect(nextUnweighed(['a', 'b', 'c', 'd'], has, 'b')).toBe('d');
  done.add('d');
  expect(nextUnweighed(['a', 'b', 'c', 'd'], has, 'd')).toBe('a');
  done.add('a').add('b');
  expect(nextUnweighed(['a', 'b', 'c', 'd'], has, 'a')).toBeNull();
});

test('servings and bowls', () => {
  expect(stepServings(1, -1)).toBe(0.5);
  expect(stepServings(0.5, 1)).toBe(1);
  expect(stepServings(2, 1)).toBe(3);
  expect(stepServings(2.5, -1)).toBe(2);
  expect(bowlServings(470, 1880, 4)).toBeCloseTo(1);
  expect(bowlServings(470, 0, 4)).toBe(0);
});
