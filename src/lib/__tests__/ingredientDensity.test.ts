import { describe, it, expect } from '@jest/globals';
import { densityForName, normalizeFoodName, __ENTRIES_FOR_TEST } from '@/lib/ingredientDensity';
import {
  amountToServings, servingsToAmount, convertAmount, unitsForFood, isUnitValidFor, foodDensity,
  conversionHint, describeLoggedAmount, initialSheetEntry, resolveUnit, type ServingBasis,
} from '@/lib/servingUnits';

const id = (name: string) => densityForName(name)?.id ?? null;

describe('normalizeFoodName', () => {
  it('lowercases, strips accents/punctuation, keeps %', () => {
    expect(normalizeFoodName("Reese's Peanut Butter Cups")).toBe('reeses peanut butter cups');
    expect(normalizeFoodName('Half & Half')).toBe('half and half');
    expect(normalizeFoodName('Crème Fraîche')).toBe('creme fraiche');
    expect(normalizeFoodName('2% Reduced-Fat Milk')).toBe('2% reduced fat milk');
    expect(normalizeFoodName('All-Purpose Flour, Unbleached')).toBe('all purpose flour unbleached');
  });
});

describe('densityForName — real product names that SHOULD match', () => {
  it.each([
    // butter & fats
    ['Butter', 'butter'], ['Salted Butter', 'butter'], ['Unsalted butter', 'butter'],
    ['Kerrygold Pure Irish Butter', 'butter'], ['Land O Lakes Salted Butter Sticks', 'butter'],
    ['Butter, salted', 'butter'], ['Organic Valley Cultured Unsalted Butter', 'butter'],
    ['Ghee', 'ghee'], ['Clarified Butter', 'ghee'], ['Margarine', 'margarine'],
    ['Crisco All-Vegetable Shortening', 'shortening'], ['Lard', 'shortening'],
    ['Extra Virgin Olive Oil', 'oil'], ['Olive oil', 'oil'], ['Canola Oil', 'oil'], ['Avocado Oil', 'oil'],
    ['Coconut Oil, Unrefined', 'oil'], ['Toasted Sesame Oil', 'oil'], ['Vegetable oil', 'oil'],
    ['Flaxseed oil', 'oil'], ['MCT Oil', 'oil'],
    // nut butters
    ['Peanut Butter', 'peanut-butter'], ['Jif Creamy Peanut Butter', 'peanut-butter'],
    ['Natural Crunchy Peanut Butter', 'peanut-butter'], ['Almond Butter', 'nut-butter'],
    ['Cashew butter', 'nut-butter'], ['SunButter', 'nut-butter'], ['Tahini', 'tahini'],
    ['PB2 Powdered Peanut Butter', 'pb-powder'], ['Powdered peanut butter', 'pb-powder'],
    ['Nutella', 'nutella'], ['Chocolate Hazelnut Spread', 'nutella'],
    // flour & baking
    ['All-Purpose Flour', 'flour'], ['Gold Medal Unbleached All Purpose Flour', 'flour'], ['Flour', 'flour'],
    ['Self-Rising Flour', 'flour'], ['Bread Flour', 'bread-flour'], ['Whole Wheat Flour', 'ww-flour'],
    ['Almond Flour', 'almond-flour'], ['Blanched Almond Flour', 'almond-flour'], ['Coconut Flour', 'coconut-flour'],
    ['Oat flour', 'oat-flour'], ['Chickpea Flour', 'chickpea-flour'], ['Rice Flour', 'rice-flour'],
    ['Cornstarch', 'cornstarch'], ['Corn Starch', 'cornstarch'], ['Yellow Cornmeal', 'cornmeal'],
    ['Sugar', 'sugar'], ['Granulated Sugar', 'sugar'], ['Pure Cane Sugar', 'sugar'], ['Turbinado sugar', 'sugar'],
    ['Light Brown Sugar', 'brown-sugar'], ['Dark Brown Sugar', 'brown-sugar'],
    ['Powdered Sugar', 'powdered-sugar'], ["Confectioners' Sugar", 'powdered-sugar'],
    ['Honey', 'honey'], ['Raw Honey', 'honey'], ['Pure Maple Syrup', 'maple-syrup'], ['Maple syrup', 'maple-syrup'],
    ['Agave Nectar', 'agave'], ['Blackstrap Molasses', 'molasses'], ['Light Corn Syrup', 'corn-syrup'],
    ['Strawberry Jam', 'jam'], ['Grape Jelly', 'jam'], ['Orange Marmalade', 'jam'],
    ['Unsweetened Cocoa Powder', 'cocoa'], ['Cocoa powder', 'cocoa'], ['Baking Soda', 'baking-soda'],
    ['Baking Powder', 'baking-powder'], ['Salt', 'salt'], ['Iodized Salt', 'salt'], ['Sea Salt', 'salt'],
    ['Ground Cinnamon', 'cinnamon'], ['Semi-Sweet Chocolate Chips', 'choc-chips'], ['Chocolate chips', 'choc-chips'],
    // condiments
    ['Mayonnaise', 'mayo'], ["Hellmann's Real Mayonnaise", 'mayo'], ['Ketchup', 'ketchup'],
    ['Tomato Ketchup', 'ketchup'], ['Dijon Mustard', 'mustard'], ['Yellow mustard', 'mustard'],
    ['Soy Sauce', 'soy-sauce'], ['Low Sodium Soy Sauce', 'soy-sauce'], ['Tamari', 'soy-sauce'],
    ['Apple Cider Vinegar', 'vinegar'], ['Balsamic Vinegar', 'vinegar'], ['Rice Vinegar', 'vinegar'], ['Lemon Juice', 'citrus-juice'],
    // dairy
    ['Milk', 'milk'], ['Whole Milk', 'milk'], ['2% Reduced Fat Milk', 'milk'], ['Skim milk', 'milk'],
    ['Fairlife Ultra-Filtered Milk', 'milk'], ['Lactose Free Milk', 'milk'], ['Chocolate Milk', 'milk'],
    ['Buttermilk', 'buttermilk'], ['Almond Milk', 'plant-milk'], ['Unsweetened Almond Milk', 'plant-milk'],
    ['Oat Milk', 'plant-milk'], ['Oatly Oat Milk', 'plant-milk'], ['Soy milk', 'plant-milk'], ['Coconut Milk', 'plant-milk'],
    ['Half & Half', 'half-half'], ['Half and half', 'half-half'], ['Heavy Cream', 'cream'],
    ['Heavy Whipping Cream', 'cream'], ['Sour Cream', 'sour-cream'], ['Cream Cheese', 'cream-cheese'],
    ['Philadelphia Original Cream Cheese', 'cream-cheese'], ['Cottage Cheese', 'cottage-cheese'],
    ['Ricotta Cheese', 'ricotta'], ['Plain Greek Yogurt', 'yogurt'], ['Greek Yogurt', 'yogurt'], ['Skyr', 'yogurt'],
    ['Evaporated Milk', 'evap-milk'], ['Sweetened Condensed Milk', 'condensed-milk'],
    ['Grated Parmesan Cheese', 'parmesan'], ['Kraft Grated Parmesan', 'parmesan'],
    ['Shredded Mozzarella', 'shredded-cheese'], ['Shredded Cheddar Cheese', 'shredded-cheese'],
    ['Mexican Blend Shredded Cheese', 'shredded-cheese'], ['Crumbled Feta', 'crumbled-cheese'],
    ['Liquid Egg Whites', 'egg-whites'], ['100% Egg Whites', 'egg-whites'],
    // liquids
    ['Chicken Broth', 'broth'], ['Low Sodium Chicken Broth', 'broth'], ['Beef Stock', 'broth'],
    ['Vegetable Broth', 'broth'], ['Bone Broth', 'broth'], ['Orange Juice', 'juice'], ['Apple juice', 'juice'],
    // grains
    ['Old Fashioned Oats', 'oats'], ['Quaker Old Fashioned Oats', 'oats'], ['Rolled Oats', 'oats'], ['Quick Oats', 'oats'],
    ['Steel Cut Oats', 'steel-cut'], ['Oatmeal, cooked', 'oats-cooked'],
    ['White Rice', 'rice'], ['Jasmine Rice', 'rice'], ['Basmati rice', 'rice'], ['Long Grain White Rice', 'rice'],
    ['Brown Rice', 'brown-rice'], ['Cooked White Rice', 'rice-cooked'], ['Rice, white, cooked', 'rice-cooked'],
    ['Cooked Brown Rice', 'brown-rice-cooked'], ['Uncle Bens Ready Rice Jasmine', 'rice-cooked'],
    ['Quinoa', 'quinoa'], ['Cooked quinoa', 'quinoa-cooked'],
    // nuts & seeds
    ['Chia Seeds', 'chia'], ['Ground Flaxseed', 'flax-ground'], ['Flaxseed Meal', 'flax-ground'], ['Flax seeds', 'flax'],
    ['Hemp Hearts', 'hemp'], ['Sesame Seeds', 'sesame'], ['Sunflower Seeds', 'sunflower-seeds'], ['Pepitas', 'pumpkin-seeds'],
    ['Almonds', 'almonds'], ['Raw Almonds', 'almonds'], ['Sliced Almonds', 'sliced-almonds'], ['Walnuts', 'walnuts'],
    ['Chopped Walnuts', 'walnuts'], ['Pecan Halves', 'pecans'], ['Cashews', 'cashews'], ['Dry Roasted Peanuts', 'peanuts'],
    ['Honey Roasted Peanuts', 'peanuts'], ['Pistachios', 'pistachios'], ['Mixed Nuts', 'mixed-nuts'], ['Raisins', 'raisins'],
    ['Sweetened Shredded Coconut', 'coconut-shreds'],
    ['Silk Unsweetened Almondmilk', 'plant-milk'], ['Oatmilk', 'plant-milk'],
    ['Sugar, brown', 'brown-sugar'], ['Rice, brown, cooked', 'brown-rice-cooked'], ['Rice, brown, long-grain, raw', 'brown-rice'],
    ['Nestle Toll House Semi-Sweet Morsels', 'choc-chips'], ['Ghirardelli 60% Cacao Chips', 'choc-chips'],
    ['Country Crock Plant Butter', 'butter'], ['Kikkoman Soy Sauce', 'soy-sauce'], ['Fairlife 2% Milk', 'milk'],
    // USDA-style word order (modifier last) — from the bundled base-ingredients list
    ['Flaxseed (ground)', 'flax-ground'], ['Peanuts (roasted)', 'peanuts'], ['Oats (dry)', 'oats'],
    ['White Rice (cooked)', 'rice-cooked'], ['Brown Rice (cooked)', 'brown-rice-cooked'], ['Quinoa (cooked)', 'quinoa-cooked'],
    ['Coconut Milk (canned)', 'coconut-milk-canned'], ['Milk (2%)', 'milk'], ['Greek Yogurt (plain, nonfat)', 'yogurt'],
    ['Almond Milk (unsweetened)', 'plant-milk'], ['Greek Yogurt (whole milk)', 'yogurt'], ['Plain Yogurt (whole milk)', 'yogurt'], ['Whole Milk Ricotta', 'ricotta'], ['Sugar (white)', 'sugar'], ['Jam / Preserves', 'jam'],
    // spoon-measured condiments
    ['Hummus', 'hummus'], ['BBQ Sauce', 'bbq-sauce'], ['Ranch Dressing', 'dressing'],
    ['Italian Dressing', 'dressing'], ['Balsamic Vinaigrette', 'dressing'], ['Salsa', 'salsa'], ['Chunky Salsa', 'salsa'],
    ['Marinara Sauce', 'marinara'], ['Pizza Sauce', 'marinara'], ['Tomato Sauce', 'marinara'],
  ])('%s → %s', (name, expected) => {
    expect(id(name)).toBe(expected);
  });
});

describe('densityForName — look-alikes that must NOT match (or match something else)', () => {
  it.each([
    // "butter" in a non-butter
    'Butter Chicken', 'Butter Chicken Curry', 'Peanut Butter Cups', "Reese's Peanut Butter Cups",
    'Peanut Butter Cookies', 'Butter Cookies', 'Apple Butter', 'Cocoa Butter', 'Shea Butter Lotion',
    'Butter Beans', 'Butternut Squash', 'Butterfinger', 'Butterscotch Chips', 'Peanut Butter Crackers',
    'Butter Popcorn', 'Garlic Butter', 'Peanut Butter & Jelly Sandwich', 'Butter Croissant', 'Peanut Butter Pretzels',
    'Bread and Butter Pickles', 'Peanut Butter Protein Bar', 'Butter Lettuce', 'I Cant Believe Its Not Butter Spray',
    // flour / sugar / salt look-alikes
    'Flour Tortillas', 'Flour Tortilla', 'Pancake Mix', 'Cake Mix', 'Sugar Cookies', 'Sugar Free Syrup',
    'Sugar Snap Peas', 'Sugar Free Maple Syrup', 'Monk Fruit Sugar Substitute', 'Coconut Sugar', 'Kosher Salt',
    'Garlic Salt', 'Salted Caramel', 'Salt and Vinegar Chips', 'Himalayan Pink Salt', 'Cinnamon Rolls',
    'Cinnamon Toast Crunch', 'Gluten Free Flour Blend', 'Buckwheat Flour',
    // honey / syrup / jam look-alikes
    'Honey Nut Cheerios', 'Honey Mustard', 'Honey Ham', 'Honey Graham Crackers', 'Honeydew',
    'Jelly Beans', 'Jelly Donut', 'Sugar Free Jello',
    // oil
    'Tuna in Olive Oil', 'Sardines in Olive Oil', 'Fish Oil', 'Cod Liver Oil', 'Olive Oil Cooking Spray', 'Fish Oil Softgels',
    // dairy look-alikes
    'Milk Chocolate', "Hershey's Milk Chocolate Bar", 'Milk Duds', 'Milky Way', 'Chocolate Milk Powder',
    'Powdered Milk', 'Whipped Cream', 'Ice Cream', 'Cream of Mushroom Soup', 'Whipped Cream Cheese',
    'Sour Cream and Onion Chips', 'Frozen Yogurt', 'Yogurt Covered Pretzels', 'Cream Cheese Frosting',
    'Coffee Creamer', 'Cheddar Cheese', 'Mozzarella', 'Parmesan Cheese', 'Cheese Crackers', 'Mac and Cheese',
    'Hard Boiled Egg Whites', 'Egg White Bites', 'Coconut Water',
    // grains / nuts
    'Rice Cakes', 'Rice Krispies', 'Fried Rice', 'Spanish Rice', 'Cauliflower Rice', 'Rice Noodles',
    'Wild Rice', 'Rice Pilaf', 'Rice-A-Roni', 'Chicken and Rice', 'Oatmeal Cookies', 'Oat Bran', 'Granola',
    'Quaker Chewy Granola Bar', 'Almond Joy', 'Chocolate Covered Almonds', 'Pecan Pie', 'Candied Walnuts',
    'Peanut Brittle', 'Raisin Bran', 'Chicken Bouillon Cubes', 'Better Than Bouillon Chicken Base', 'Chicken Noodle Soup',
    'Chia Pudding', 'Hot Cocoa Mix', 'Cocoa Puffs', 'Chocolate Chip Cookies', 'Mayo Chipotle', 'Honey Bunches of Oats',
    // Two ingredients named → ambiguous → no guess (packaged ones fall back to their label measure)
    'Honey BBQ Sauce', 'Planet Oat Extra Creamy Oatmilk', 'Olive Oil Mayo',
    'Butter Toffee Peanuts', 'Whipped Butter', 'Quaker Instant Oatmeal Maple Brown Sugar', 'Maple Brown Sugar Oatmeal',
    'Minute Rice White', 'Overnight Oats', 'Brown Sugar Cinnamon Pop-Tarts', 'Peanut Butter Chocolate Chip Clif Bar',
    'Hummus Chips', 'Salsa Con Queso', 'Ranch Seasoning Mix', 'Pizza', 'Tomato', 'Spaghetti', 'Chicken Breast', 'Banana', 'Egg', 'Apple', '', '   ',
  ])('%s → no density', (name) => {
    expect(densityForName(name)).toBeNull();
  });
});

describe('table sanity', () => {
  it('every density is physically plausible for food (0.05–2 g/ml) and ids are unique', () => {
    const ids = new Set<string>();
    for (const e of __ENTRIES_FOR_TEST) {
      expect(e.gPerMl).toBeGreaterThan(0.05);
      expect(e.gPerMl).toBeLessThan(2);
      expect(ids.has(e.id)).toBe(false);
      ids.add(e.id);
    }
  });
  it('known kitchen references (±3%)', () => {
    const tbsp = 14.7868, cupMl = 236.588;
    const g = (name: string, ml: number) => densityForName(name)!.gPerMl * ml;
    expect(g('Butter', tbsp)).toBeCloseTo(14.2, 0);          // 1 tbsp butter ≈ 14 g; 1 stick (8 tbsp) = 113 g
    expect(g('Butter', tbsp * 8)).toBeGreaterThan(110);
    expect(g('Butter', tbsp * 8)).toBeLessThan(116);
    expect(g('All-Purpose Flour', cupMl)).toBeCloseTo(125, -1); // 120–125 g
    expect(g('Granulated Sugar', cupMl)).toBeCloseTo(200, -1);
    expect(g('Honey', tbsp)).toBeCloseTo(21, 0);
    expect(g('Olive Oil', tbsp)).toBeCloseTo(13.6, 0);
    expect(g('Peanut Butter', tbsp * 2)).toBeCloseTo(32, 0);   // label: 2 tbsp (32 g)
    expect(g('Whole Milk', cupMl)).toBeCloseTo(244, -1);
    expect(g('Rolled Oats', cupMl / 2)).toBeCloseTo(40, 0);    // label: 1/2 cup (40 g)
    expect(g('PB2 Powdered Peanut Butter', tbsp * 2)).toBeCloseTo(12, 0); // label: 2 tbsp (12 g)
  });
});

// ── Integration with the quantity-sheet math ──

const butter: ServingBasis = { name: 'Butter, salted', servingSize: 100, servingUnit: 'g' };
const oil: ServingBasis = { name: 'Extra Virgin Olive Oil', servingSize: 100, servingUnit: 'g' };
const flour: ServingBasis = { name: 'All-Purpose Flour', servingSize: 30, servingUnit: 'g' };
const milk: ServingBasis = { name: 'Whole Milk', servingSize: 240, servingUnit: 'ml' };
const chicken: ServingBasis = { name: 'Chicken Breast', servingSize: 100, servingUnit: 'g' };
// Label says "2 tbsp (32 g)" — the label's own density should beat the table's.
const jif: ServingBasis = { name: 'Jif Creamy Peanut Butter', servingSize: 32, servingUnit: 'g', servingText: '2 tbsp (32 g)' };
const cereal: ServingBasis = { name: 'Honey Nut Cheerios', servingSize: 28, servingUnit: 'g', servingText: '1 cup (28 g)' };

describe('unitsForFood with densities', () => {
  it('butter (solid) gains cup/tbsp/tsp but not ml', () => {
    expect(unitsForFood(butter)).toEqual(['serving', 'g', 'oz', 'lb', 'cup', 'tbsp', 'tsp']);
  });
  it('oil (pourable) also gains ml / fl oz', () => {
    expect(unitsForFood(oil)).toEqual(['serving', 'g', 'oz', 'lb', 'cup', 'tbsp', 'tsp', 'ml', 'fl oz']);
  });
  it('milk (ml) gains g / oz', () => {
    expect(unitsForFood(milk)).toEqual(['serving', 'ml', 'fl oz', 'cup', 'tbsp', 'tsp', 'g', 'oz']);
  });
  it('unknown foods are unchanged', () => {
    expect(unitsForFood(chicken)).toEqual(['serving', 'g', 'oz', 'lb']);
    expect(unitsForFood({ name: 'Butter', servingSize: 1, servingUnit: 'serving' })).toEqual(['serving']); // no grams to convert
  });
  it('label household unit stays right after serving, no duplicates', () => {
    const u = unitsForFood(jif);
    expect(u[0]).toBe('serving');
    expect(u[1]).toBe('tbsp');
    expect(new Set(u).size).toBe(u.length);
    expect(u).toEqual(expect.arrayContaining(['cup', 'tsp', 'g', 'oz']));
  });
  it('a label measure gives any food the other spoon sizes (even if not in the table)', () => {
    expect(densityForName('Honey Nut Cheerios')).toBeNull();
    expect(unitsForFood(cereal)).toEqual(['serving', 'cup', 'g', 'oz', 'lb', 'tbsp', 'tsp']);
  });
});

describe('conversion through density', () => {
  it('1 tbsp butter ≈ 14.2 g → 0.142 of a 100 g serving', () => {
    expect(amountToServings(butter, 1, 'tbsp')).toBeCloseTo(0.1418, 3);
    expect(convertAmount(butter, 1, 'tbsp', 'g')).toBeCloseTo(14.2, 1);
    expect(convertAmount(butter, 14.2, 'g', 'tbsp')).toBeCloseTo(1, 2);
  });
  it('1 cup flour ≈ 125 g = 4.16 servings of 30 g', () => {
    expect(amountToServings(flour, 1, 'cup')).toBeCloseTo(124.9 / 30, 1);
    expect(convertAmount(flour, 0.5, 'cup', 'g')).toBeCloseTo(62.5, 0);
  });
  it('100 g milk ≈ 97 ml', () => {
    expect(convertAmount(milk, 100, 'g', 'ml')).toBeCloseTo(97, 0);
    expect(amountToServings(milk, 244, 'g')).toBeCloseTo(236.6 / 240, 2); // 1 cup by weight
  });
  it('round-trips without drift across every unit, for every density food', () => {
    for (const f of [butter, oil, flour, milk, jif, cereal]) {
      for (const u of unitsForFood(f)) {
        for (const servings of [0.25, 1, 2.5]) {
          expect(amountToServings(f, servingsToAmount(f, servings, u), u)).toBeCloseTo(servings, 9);
        }
      }
    }
  });
  it('the label beats the table (Jif: 2 tbsp = 32 g exactly)', () => {
    expect(foodDensity(jif)?.source).toBe('label');
    expect(amountToServings(jif, 2, 'tbsp')).toBeCloseTo(1, 9);
    expect(convertAmount(jif, 1, 'tsp', 'g')).toBeCloseTo(32 / 6, 1);
    expect(convertAmount(jif, 1, 'cup', 'g')).toBeCloseTo(256, 0);
  });
  it('an implausible label density is ignored in favour of the table', () => {
    // "1 tbsp" text on a food whose serving size was left at 100 g → 6.8 g/ml: nonsense.
    const bad: ServingBasis = { name: 'Butter', servingSize: 100, servingUnit: 'g', servingText: '1 tbsp' };
    expect(foodDensity(bad)?.source).toBe('table');
  });
  it('still refuses to cross without a density (treated as servings, never a silent wrong number)', () => {
    expect(isUnitValidFor(chicken, 'cup')).toBe(false);
    expect(amountToServings(chicken, 2, 'cup')).toBe(2);
    expect(isUnitValidFor('g', 'tbsp')).toBe(false); // string caller: no food to look up
  });
  it('cross units are valid only for density foods', () => {
    expect(isUnitValidFor(butter, 'tbsp')).toBe(true);
    expect(isUnitValidFor(butter, 'Tablespoon')).toBe(true);
    expect(isUnitValidFor(butter, 'ml')).toBe(false); // solid: spoons/cups only
    expect(isUnitValidFor(oil, 'ml')).toBe(true);
    expect(isUnitValidFor(milk, 'g')).toBe(true);
    expect(isUnitValidFor(milk, 'lb')).toBe(false);
  });
});

describe('logged entries in a density unit', () => {
  it('describe + reopen in tbsp', () => {
    const qty = amountToServings(butter, 2, 'tbsp');
    expect(describeLoggedAmount(butter, qty, { amount: 2, unit: 'tbsp' })).toBe('2 tbsp');
    expect(initialSheetEntry(butter, qty, qty, { amount: 2, unit: 'tbsp' })).toEqual({ amount: '2', unit: 'tbsp' });
    expect(resolveUnit(butter, 'tbsp')).toBe('tbsp');
  });
  it('remembered last unit carries to the next add', () => {
    expect(initialSheetEntry({ ...butter, lastAmount: 1, lastUnit: 'tbsp' }, 1, 0)).toEqual({ amount: '1', unit: 'tbsp' });
  });
  it('a renamed food that loses its density falls back gracefully', () => {
    const renamed = { ...butter, name: 'Grandmas spread' };
    const qty = amountToServings(butter, 2, 'tbsp');
    expect(resolveUnit(renamed, 'tbsp')).toBeNull();
    expect(describeLoggedAmount(renamed, qty, { amount: 2, unit: 'tbsp' })).toBe('28.4 g');
  });
});

describe('conversionHint', () => {
  it('explains estimates, stays quiet for exact units', () => {
    expect(conversionHint(butter, 'tbsp')).toBe('1 tbsp ≈ 14.2 g · typical for butter');
    expect(conversionHint(flour, 'cup')).toBe('1 cup ≈ 125 g · typical for flour');
    expect(conversionHint(milk, 'g')).toBe('1 g ≈ 1 ml · typical for milk');
    expect(conversionHint(jif, 'tsp')).toBe('1 tsp ≈ 5.3 g · from the label');
    expect(conversionHint(jif, 'tbsp')).toBeNull(); // the label's own unit — exact
    expect(conversionHint(butter, 'g')).toBeNull();
    expect(conversionHint(butter, 'serving')).toBeNull();
    expect(conversionHint(chicken, 'cup')).toBeNull();
  });
});
