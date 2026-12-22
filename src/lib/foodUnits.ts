/**
 * Which units an amount of food can be given in, and how they convert.
 *
 * Every food gets grams. Where a serving's weight is known (label, USDA, recipe weight) it's exact.
 * Drinks and other foods measured by volume convert with their density, and cups or spoons of a solid
 * food come from its household sizes when it has them, else from a typical density for that kind of
 * food. Only when nothing says what one serving weighs is it worked out from the food's own numbers.
 * Anything not exact is marked `about`, and the sheet says so.
 */
export interface UnitFood {
  name: string;
  servingSize: number;
  servingUnit: string;
  servingText?: string | null;
  /** A worked-out weight for one serving (a recipe's ingredients added up), when nothing exact is known. */
  estimatedGrams?: number | null;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  details?: { portions?: { label: string; grams: number }[] | null } | null;
}

export interface FoodUnit {
  /** Saved with the food as "last used", so keep these stable. */
  key: string;
  one: string;
  many: string;
  /** Weight of one, in grams. */
  grams: number;
  /** The weight is worked out, not measured. */
  about?: boolean;
}

export const MASS: Record<string, number> = { g: 1, kg: 1000, oz: 28.3495, lb: 453.592, mg: 0.001 };
export const VOLUME: Record<string, number> = { ml: 1, cl: 10, dl: 100, l: 1000, tsp: 4.92892, tbsp: 14.7868, cup: 236.588, 'fl oz': 29.5735, pint: 473.176 };

const ALIAS: Record<string, string> = {
  gram: 'g', grams: 'g', gr: 'g', grm: 'g', gm: 'g', kilogram: 'kg', kilograms: 'kg', ounce: 'oz', ounces: 'oz', onz: 'oz', pound: 'lb', pounds: 'lb', lbs: 'lb',
  milliliter: 'ml', milliliters: 'ml', millilitre: 'ml', millilitres: 'ml', mlt: 'ml', liter: 'l', liters: 'l', litre: 'l', litres: 'l',
  teaspoon: 'tsp', teaspoons: 'tsp', tsps: 'tsp', tablespoon: 'tbsp', tablespoons: 'tbsp', tbsps: 'tbsp', tbs: 'tbsp', cups: 'cup',
  floz: 'fl oz', 'fl. oz': 'fl oz', 'fl.oz': 'fl oz', 'fl oz.': 'fl oz', 'fluid ounce': 'fl oz', 'fluid ounces': 'fl oz', pints: 'pint', pt: 'pint',
};
export const normalUnit = (u: string | null | undefined): string => {
  const k = (u ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  return ALIAS[k] ?? ALIAS[k.replace(/\.$/, '')] ?? k.replace(/\.$/, '');
};

/** Grams in one ml, by what the food is called. First match wins, so the specific ones come first. */
const DENSITY: [RegExp, number][] = [
  [/\b(oil|ghee)\b/, 0.92], [/\b(honey|molasses|syrup|agave)\b/, 1.38], [/\b(peanut|almond|cashew|nut) butter\b|\btahini\b/, 1.06],
  [/\b(butter|margarine|mayo|mayonnaise)\b/, 0.95], [/\b(ketchup|mustard|bbq|barbecue|sauce|salsa|jam|jelly|preserves)\b/, 1.1],
  [/\b(milk|juice|soda|cola|coke|coffee|tea|water|drink|beer|wine|smoothie|shake|broth|stock|soup|lemonade|kombucha|kefir)\b(?!.*\b(powder|bar|chocolate|mix)\b)/, 1.03],
  [/\b(yogh?urt|cottage cheese|ricotta|sour cream|cream|pudding|hummus|ice cream|guacamole|applesauce)\b/, 1.0],
  [/\b(whey|protein|cocoa|cacao|powder|creatine|mix)\b/, 0.45], [/\b(flour|starch)\b/, 0.53], [/\b(sugar)\b/, 0.85], [/\bsalt\b/, 1.2],
  [/\b(granola|muesli)\b/, 0.45], [/\b(oats|oatmeal)\b/, 0.38], [/\b(puffed|popcorn)\b/, 0.05], [/\b(cereal|flakes|cheerios)\b/, 0.14],
  [/\b(rice|quinoa|couscous|pasta|macaroni|noodles|barley|farro|bulgur|beans?|lentils?|chickpeas?|peas|corn)\b/, 0.72],
  [/\b(nuts?|almonds?|walnuts?|cashews?|pecans?|pistachios?|peanuts?|seeds?|raisins|trail mix)\b/, 0.6],
  [/\b(shredded|grated)\b/, 0.45], [/\b(spinach|kale|lettuce|arugula|greens|salad)\b/, 0.13], [/\b(berries|blueberries|strawberries|raspberries|blackberries|cherries|grapes)\b/, 0.62],
];
export function densityFor(name: string): number | null {
  const n = name.toLowerCase();
  return DENSITY.find(([re]) => re.test(n))?.[1] ?? null;
}

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
/** Reads "2", "1/2", "1 1/2", "½", "1½" or "2.5" off the front. */
export function readCount(s: string): { n: number; rest: string } | null {
  const m = s.trim().match(/^(?:(\d+)\s+(\d+)\/(\d+)|(\d+)\/(\d+)|(\d+(?:[.,]\d+)?)?\s*([½¼¾⅓⅔⅛])|(\d+(?:[.,]\d+)?))\s*/);
  if (!m) return null;
  const num = (x?: string) => (x ? Number(x.replace(',', '.')) : 0);
  const n = m[1] ? num(m[1]) + num(m[2]) / num(m[3]) : m[4] ? num(m[4]) / num(m[5]) : m[7] ? num(m[6]) + FRACTIONS[m[7]] : num(m[8]);
  return n > 0 && Number.isFinite(n) ? { n, rest: s.trim().slice(m[0].length).trim() } : null;
}

/** Pulls the weight or volume out of text like "3 cookies (34 g)" or "1 can (7.5 fl oz)". */
export function readMeasure(text: string | null | undefined): { amount: number; unit: string } | null {
  const found: { amount: number; unit: string }[] = [];
  const re = /(\d+(?:[.,]\d+)?)\s*(fl\.? ?oz\.?|fluid ounces?|[a-z]+)/gi;
  for (let m = re.exec(text ?? ''); m; m = re.exec(text ?? '')) {
    const unit = normalUnit(m[2]);
    const amount = Number(m[1].replace(',', '.'));
    if (amount > 0 && (unit in MASS || unit in VOLUME)) found.push({ amount, unit });
  }
  // Grams beat anything else on the label, then ml, then the rest.
  return found.find((f) => f.unit === 'g') ?? found.find((f) => f.unit === 'ml') ?? found.find((f) => f.unit in MASS) ?? found[0] ?? null;
}

const GENERIC = /^(serving|servings|portion|portions|unit|units|g|ml|amount|about|approx.*|per .*|image.*)$/i;
const singular = (w: string) => (/(ss|us|is)$/.test(w) ? w : /(ies)$/.test(w) && w.length > 5 && !/cookies|brownies|smoothies/.test(w) ? w.replace(/ies$/, 'y') : /(ches|shes|xes|sses|toes)$/.test(w) ? w.slice(0, -2) : w.replace(/s$/, ''));
const plural = (w: string) => (/(ch|sh|x|ss|to)$/.test(w) ? `${w}es` : /[^aeiou]y$/.test(w) ? w.replace(/y$/, 'ies') : /s$/.test(w) ? w : `${w}s`);

/** "3 cookies (34 g)" → a "cookie" and how many make a serving. Null when it names nothing useful. */
export function readPiece(text: string | null | undefined): { n: number; one: string } | null {
  const c = readCount((text ?? '').replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/[\d.,]+\s*(g|ml|grams?)\b/gi, ' ').replace(/\s+/g, ' ').trim());
  if (!c) return null;
  const word = c.rest.toLowerCase().replace(/^(x|of|about)\s+/, '').split(/[,;/|]/)[0].trim();
  if (!word || word.length > 16 || !/^[a-zà-ÿ' -]+$/.test(word) || GENERIC.test(word)) return null;
  const unit = normalUnit(word);
  return { n: c.n, one: unit in MASS || unit in VOLUME ? unit : singular(word) };
}

/** What one serving weighs. `about` when it had to be worked out. */
export function servingGrams(food: UnitFood): { grams: number; about: boolean } {
  const density = densityFor(food.name) ?? 1;
  const toGrams = (amount: number, unit: string) => (unit in MASS
    ? { grams: amount * MASS[unit], about: false }
    : { grams: amount * VOLUME[unit] * density, about: true });
  const unit = normalUnit(food.servingUnit);
  if (food.servingSize > 0 && (unit in MASS || unit in VOLUME)) return toGrams(food.servingSize, unit);
  const written = readMeasure(food.servingText);
  if (written) return toGrams(written.amount, written.unit);
  if (food.estimatedGrams && food.estimatedGrams > 0) return { grams: food.estimatedGrams, about: true };
  // Nothing gives a weight, so estimate from the macros. They are the food's dry part; how much water
  // goes with them depends on how rich the food is, so the assumed calories per gram follow the fat.
  const dry = Math.max(0, food.protein) + Math.max(0, food.carbs) + Math.max(0, food.fat);
  const kcal = food.calories > 0 ? food.calories : dry * 4;
  if (kcal <= 0) return { grams: 100, about: true };
  const fatShare = Math.min(1, (Math.max(0, food.fat) * 9) / kcal);
  return { grams: Math.max(dry, kcal / (1.5 + 3.5 * fatShare), 1), about: true };
}

const W = (key: string, grams: number, about?: boolean): FoodUnit => ({ key, one: key, many: key === 'cup' ? 'cups' : key, grams, about });

/** Every unit this food can be measured in, in the order the dial shows them. Always includes grams. */
export function unitsFor(food: UnitFood): FoodUnit[] {
  const { grams, about } = servingGrams(food);
  const base = normalUnit(food.servingUnit);
  const out: FoodUnit[] = [{ key: 'serving', one: 'serving', many: 'servings', grams, about }];
  const add = (u: FoodUnit) => { if (u.grams > 0 && Number.isFinite(u.grams) && !out.some((x) => x.key === u.key)) out.push(u); };

  // The words may describe a different amount than the stored serving ("3 cookies (34 g)" on a food
  // kept per 100 g), so when they carry their own weight, use that one.
  const said = readMeasure(food.servingText);
  const saidGrams = said ? servingGrams({ ...food, servingSize: said.amount, servingUnit: said.unit }).grams : grams;

  // Named pieces: "3 cookies" on the label, "Medium" or "Slice" from the USDA sizes.
  const written = readPiece(food.servingText);
  const piece = written ? { ...written, grams: saidGrams / written.n } : (base && !(base in MASS) && !(base in VOLUME) && !GENERIC.test(base) && base.length <= 16
    ? { one: singular(base), grams: grams / (food.servingSize > 0 ? food.servingSize : 1) } : null);
  if (piece && !(piece.one in MASS) && !(piece.one in VOLUME)) add({ key: piece.one, one: piece.one, many: plural(piece.one), grams: piece.grams, about });

  let cupGrams: number | null = null;
  const volume = (unit: string, g: number) => { cupGrams ??= (g / VOLUME[unit]) * VOLUME.cup; };
  if (piece && piece.one in VOLUME) volume(piece.one, piece.grams);
  for (const p of food.details?.portions ?? []) {
    const c = readCount(p.label) ?? { n: 1, rest: p.label };
    const word = c.rest.replace(/\(.*?\)/g, '').trim().toLowerCase();
    const first = normalUnit(word.split(' ')[0]);
    if (first in MASS) continue;
    if (first in VOLUME) volume(first, p.grams / c.n);
    else {
      const one = !word || word === 'each' ? 'piece' : singular(word);
      add({ key: one, one, many: /^(small|medium|large|x-large|whole)$/.test(one) ? one : plural(one), grams: p.grams / c.n });
    }
  }

  const isVolume = base in VOLUME;
  const density = densityFor(food.name);
  const known = cupGrams != null;
  if (cupGrams == null && isVolume) cupGrams = (density ?? 1) * VOLUME.cup;
  if (cupGrams == null && density != null) cupGrams = density * VOLUME.cup;

  add(W('g', 1));
  add(W('oz', MASS.oz));
  if (cupGrams != null) {
    const perMl = cupGrams / VOLUME.cup;
    const guess = !known;
    if (isVolume) add(W('ml', perMl, guess));
    add(W('cup', cupGrams, guess));
    add(W('tbsp', perMl * VOLUME.tbsp, guess));
    add(W('tsp', perMl * VOLUME.tsp, guess));
    if (isVolume) add(W('fl oz', perMl * VOLUME['fl oz'], guess));
  }
  add(W('lb', MASS.lb));
  return out;
}

/** Turning an amount into servings, the multiplier everything is stored as. */
export const toServings = (amount: number, unit: FoodUnit, serving: FoodUnit) => (amount * unit.grams) / serving.grams;
export const fromServings = (servings: number, unit: FoodUnit, serving: FoodUnit) => (servings * serving.grams) / unit.grams;
/** An amount as you'd write it: whole grams, two decimals for a cup. */
export const neatAmount = (n: number, unit: string): string => {
  if (!(n > 0)) return '0';
  if ((unit === 'g' || unit === 'ml') && n >= 10) return String(Math.round(n));
  return String(Math.max(0.01, Math.round(n * 100) / 100));
};
