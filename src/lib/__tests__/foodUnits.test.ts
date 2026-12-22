import { expect, test } from '@jest/globals';

import base from '../../../assets/foods/base-ingredients.json';
import { fromServings, neatAmount, readCount, readMeasure, readPiece, servingGrams, toServings, unitsFor, type UnitFood } from '@/lib/foodUnits';

const food = (o: Partial<UnitFood>): UnitFood => ({ name: 'Thing', servingSize: 100, servingUnit: 'g', calories: 100, protein: 5, carbs: 10, fat: 4, ...o });
const keys = (f: UnitFood) => unitsFor(f).map((u) => u.key);
const g = (f: UnitFood, k: string) => unitsFor(f).find((u) => u.key === k)?.grams;

test('every built-in food has grams plus at least one more real unit', () => {
  for (const f of base as unknown as (UnitFood & { portions?: { label: string; grams: number }[] })[]) {
    const units = unitsFor({ ...f, servingSize: 100, servingUnit: 'g', details: { portions: f.portions } });
    expect(units.find((u) => u.key === 'g')?.grams).toBe(1);
    expect(units.every((u) => u.grams > 0 && Number.isFinite(u.grams))).toBe(true);
    expect(units.length).toBeGreaterThanOrEqual(4);
  }
});

test('grams exist whatever the source says', () => {
  for (const f of [food({}), food({ servingUnit: 'serving', servingSize: 1 }), food({ servingUnit: 'ml', servingSize: 250 }), food({ servingUnit: 'piece', servingSize: 2 }),
    food({ servingUnit: '', servingSize: 0 }), food({ servingUnit: 'serving', servingSize: 1, calories: 0, protein: 0, carbs: 0, fat: 0 })]) {
    expect(keys(f)).toContain('g');
    expect(servingGrams(f).grams).toBeGreaterThan(0);
  }
});

test('household sizes become units', () => {
  const rice = food({ name: 'White Rice (cooked)', details: { portions: [{ label: '½ cup', grams: 79 }, { label: '1 cup', grams: 158 }] } });
  expect(g(rice, 'cup')).toBeCloseTo(158);
  expect(g(rice, 'tbsp')).toBeCloseTo(9.875, 1);
  const banana = food({ name: 'Banana', details: { portions: [{ label: 'Medium', grams: 118 }] } });
  expect(g(banana, 'medium')).toBe(118);
  expect(g(food({ details: { portions: [{ label: '10 grapes', grams: 49 }] } }), 'grape')).toBeCloseTo(4.9);
});

test('label text becomes a unit', () => {
  const oreo = food({ servingSize: 34, servingText: '3 cookies (34 g)' });
  expect(g(oreo, 'cookie')).toBeCloseTo(11.33, 2);
  expect(unitsFor(oreo).find((u) => u.key === 'cookie')?.many).toBe('cookies');
  expect(g(food({ servingSize: 100, servingText: '3 cookies (34 g)' }), 'cookie')).toBeCloseTo(11.33, 2);
  expect(readPiece('1 serving (34 g)')).toBeNull();
  expect(readPiece('100 g')).toBeNull();
  expect(readPiece('1 [image of a flowpack] (22 g) (100 g)')).toBeNull();
  expect(g(food({ servingSize: 55, servingText: '2/3 cup (55g)' }), 'cup')).toBeCloseTo(82.5);
});

test('reading numbers and weights', () => {
  expect(readCount('1 1/2 cups')).toEqual({ n: 1.5, rest: 'cups' });
  expect(readCount('½ cup')).toEqual({ n: 0.5, rest: 'cup' });
  expect(readMeasure('12 fl oz (360 ml)')).toEqual({ amount: 360, unit: 'ml' });
  expect(readMeasure('1 can (7.5 fl oz)')).toEqual({ amount: 7.5, unit: 'fl oz' });
  expect(readMeasure('1 bar')).toBeNull();
});

test('drinks convert by density, and switching units keeps the amount', () => {
  const cola = food({ name: 'Coca Cola', servingSize: 360, servingUnit: 'ml' });
  expect(servingGrams(cola)).toEqual({ grams: 360 * 1.03, about: true });
  const units = unitsFor(cola);
  for (const u of units) expect(toServings(fromServings(1.5, u, units[0]), u, units[0])).toBeCloseTo(1.5);
  // ml ↔ servings must stay exact whatever the density is.
  expect(toServings(180, units.find((u) => u.key === 'ml')!, units[0])).toBeCloseTo(0.5);
  expect(neatAmount(157.6, 'g')).toBe('158');
  expect(neatAmount(0.333333, 'cup')).toBe('0.33');
});
