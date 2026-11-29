/**
 * Densities (g per ml) for common basic ingredients, so a gram-based food like butter can be
 * logged by the tablespoon and an ml-based one like milk by the gram. Pure + unit-tested.
 *
 * Matching is by food **name** and deliberately conservative: a wrong density silently mis-logs
 * calories, while a missing one just means "log it in grams". So:
 *  - entries are ordered specific → generic, first match wins ("peanut butter" before "butter",
 *    "almond flour" before "flour", "powdered peanut butter" before "peanut butter");
 *  - each entry can exclude look-alikes on the full name ("apple butter", "sugar free"); a rejected
 *    entry falls through to later ones, so "honey roasted peanuts" still lands on peanuts;
 *  - whatever's left of the name after removing the ingredient phrase is checked against a list of
 *    prepared-food words ("butter chicken", "flour tortilla", "peanut butter cups" → no match), and
 *    must not name a *second* ingredient ("butter toffee peanuts" → ambiguous → no match);
 *  - a packaged product's own label measure ("3/4 cup (30 g)") is used before this table anyway
 *    (`servingUnits.foodDensity`), so the table mostly serves generic / hand-entered foods.
 *
 * Values are US-cup weights from USDA FoodData Central / King Arthur's ingredient chart, divided
 * by 236.588 ml. Flour is spooned-and-leveled, brown sugar packed, nuts whole unless noted.
 */

export interface IngredientDensity {
  id: string;
  /** Short human label for the conversion hint ("typical for butter"). */
  label: string;
  /** Grams per millilitre. */
  gPerMl: number;
  /** Pourable — also offer ml / fl oz on a gram-based food (oil, honey, broth). */
  liquid?: boolean;
}

interface Entry extends IngredientDensity {
  match: RegExp;
  /** Must ALSO appear somewhere in the name (e.g. "shredded" for cheese). */
  require?: RegExp;
  /** Tested on the full normalized name; any hit rejects this entry (and stops matching). */
  exclude?: RegExp;
}

const cup = (grams: number) => Math.round((grams / 236.588) * 1000) / 1000;

const E = (id: string, label: string, gPerMl: number, match: RegExp, opts: Partial<Pick<Entry, 'require' | 'exclude' | 'liquid'>> = {}): Entry =>
  ({ id, label, gPerMl, match, ...opts });

// Prepared / composite foods. Checked against the name *minus* the matched ingredient phrase, so
// "chicken broth" (phrase = whole name) passes while "butter chicken" (left: "chicken") doesn't.
const COMPOSITE = new RegExp('\\b(' + [
  'cookies?', 'cakes?', 'cupcakes?', 'brownies?', 'muffins?', 'bars?', 'chips?', 'crisps?', 'crackers?', 'candy', 'candies',
  'cereal', 'granola', 'pies?', 'tarts?', 'pastry', 'pastries', 'croissants?', 'biscuits?', 'pretzels?', 'popcorn',
  'ice cream', 'frosting', 'icing', 'sandwich(es)?', 'pizza', 'toast', 'waffles?', 'pancakes?', 'cheesecake', 'fudge',
  'truffles?', 'smoothies?', 'shakes?', 'latte', 'chicken', 'beef', 'pork', 'turkey', 'shrimp', 'salmon', 'fish', 'tuna',
  'sardines?', 'curry', 'soup', 'pasta', 'noodles?', 'dressing', 'marinade', 'dip', 'bread', 'buns?', 'rolls?', 'bagels?',
  'tortillas?', 'wraps?', 'cones?', 'mix', 'pudding', 'dough', 'gum', 'jerky', 'snacks?', 'bites', 'cups', 'filled',
  'covered', 'coated', 'dipped', 'beans?', 'pickles?', 'cauliflower', 'squash', 'lettuce', 'burgers?', 'patty', 'patties',
  'sausages?', 'meal kit', 'entree', 'dinner', 'lunch', 'bowls?', 'salad', 'tacos?', 'burritos?', 'nuggets?', 'fries',
  'donuts?', 'doughnuts?', 'puffs', 'clusters?', 'balls?', 'drops', 'gummies', 'gummy', 'lollipops?', 'supplement',
  'capsules?', 'softgels?', 'tablets?', 'lotion', 'soap', 'in', 'with',
].join('|') + ')\\b');

const COOKED = /\b(cooked|steamed|boiled|prepared|ready|microwave|microwavable|leftover)\b/;

const ENTRIES: Entry[] = [
  // ── Nut & seed butters / spreads (before plain "butter") ──
  E('pb-powder', 'powdered peanut butter', 0.41, /\b(powdered peanut butter|peanut butter powder|pb2|pb fit|peanut powder)\b/),
  E('peanut-butter', 'peanut butter', cup(258), /\bpeanut butter\b/),
  E('nut-butter', 'nut butter', cup(256), /\b(almond|cashew|sunflower seed|sunflower|hazelnut|pecan|walnut|pistachio|macadamia|mixed nut|seed|sunbutter) butter\b|\bsunbutter\b/),
  E('tahini', 'tahini', cup(240), /\btahini\b/),
  E('nutella', 'hazelnut spread', cup(296), /\bnutella\b|\b(chocolate )?hazelnut spread\b/),

  // ── Fats ──
  E('ghee', 'ghee', cup(205), /\bghee\b|\bclarified butter\b/),
  E('buttermilk', 'buttermilk', cup(245), /\bbutter ?milk\b/, { liquid: true }),
  E('butter', 'butter', cup(227), /\bbutter\b/, { exclude: /\b(cocoa|shea|apple|pumpkin|body|mango|pear|fruit|lemon|bean|beans|nut|nuts|flavou?red|spray|popcorn|garlic|herb|cookie|cookies|whipped|toffee|brickle)\b/ }),
  E('margarine', 'margarine', cup(227), /\bmargarine\b|\bbuttery (spread|sticks?)\b|\bvegetable spread\b/),
  E('shortening', 'shortening', cup(205), /\b(vegetable )?shortening\b|\blard\b|\btallow\b/),
  E('oil', 'oil', cup(218),
    /\b((extra virgin |light |pure |virgin |refined |unrefined |cold pressed )*(olive|canola|vegetable|avocado|coconut|sesame|toasted sesame|sunflower|safflower|peanut|corn|grapeseed|rapeseed|walnut|flaxseed|flax|soybean|rice bran|mct|cooking|frying|chili|truffle) )oil\b|\bevoo\b/,
    { liquid: true, exclude: /\b(spray|cooking spray|essential|fish oil|cod liver|krill|supplement|capsules?|softgels?|packed|infused tuna)\b/ }),

  // ── Flours & starches ──
  E('almond-flour', 'almond flour', cup(96), /\b(blanched )?almond (flour|meal)\b/),
  E('coconut-flour', 'coconut flour', cup(112), /\bcoconut flour\b/),
  E('oat-flour', 'oat flour', cup(92), /\boat flour\b/),
  E('chickpea-flour', 'chickpea flour', cup(92), /\b(chickpea|garbanzo( bean)?|gram|besan) flour\b/),
  E('rice-flour', 'rice flour', cup(158), /\b(white |brown |sweet |glutinous )?rice flour\b/),
  E('tapioca', 'tapioca flour', cup(120), /\btapioca (flour|starch)\b/),
  E('ww-flour', 'whole wheat flour', cup(120), /\b(whole wheat|whole grain|wholemeal|white whole wheat) flour\b/),
  E('bread-flour', 'bread flour', cup(127), /\bbread flour\b/),
  E('flour', 'flour', cup(125), /\b((all purpose|unbleached|bleached|plain|self rising|self raising|cake|pastry|wheat|enriched) )*flour\b/,
    { exclude: /\b(corn|potato|cassava|buckwheat|rye|spelt|teff|sorghum|millet|banana|cricket|lupin|quinoa|amaranth|arrowroot|blend|gluten free|keto|protein)\b/ }),
  E('cornstarch', 'cornstarch', cup(128), /\bcorn ?starch\b/),
  E('cornmeal', 'cornmeal', cup(157), /\bcorn ?meal\b/),

  // ── Sugars & sweeteners ──
  E('brown-sugar', 'brown sugar (packed)', cup(220), /\b(light |dark |golden )?brown sugar\b|\bsugar (light |dark )?brown\b/, { exclude: /\b(free|substitute|blend|swerve|cinnamon)\b/ }),
  E('powdered-sugar', 'powdered sugar', cup(120), /\b(powdered|confectioners|icing) sugar\b/, { exclude: /\b(free|substitute)\b/ }),
  E('sugar', 'granulated sugar', cup(200), /\b((granulated|white|cane|pure cane|raw cane|organic cane|raw|turbinado|demerara|caster|superfine) )*sugar\b/,
    { exclude: /\b(free|no|zero|reduced|less|low|substitute|alternative|alcohol|snap|snaps|beet pulp|coconut|maple|date|blend|monk|stevia|swerve|erythritol|allulose|cinnamon|lemon|lime|cubes?|added|sanding|pearl)\b/ }),
  E('honey', 'honey', cup(339), /\bhoney\b/,
    { liquid: true, exclude: /\b(nut|roasted|mustard|ham|graham|dew|crisp|bunches|oat|oats|wheat|glazed|bbq|barbecue|sriracha|butter|turkey|garlic|lemon|teriyaki|comb|honeycomb|crunch|smacks)\b/ }),
  E('maple-syrup', 'maple syrup', cup(315), /\b(pure )?maple syrup\b|\b(pancake|waffle|table) syrup\b/, { liquid: true, exclude: /\b(free|light|lite|zero|reduced)\b/ }),
  E('agave', 'agave', cup(331), /\bagave( nectar| syrup)?\b/, { liquid: true, exclude: /\b(tequila|free)\b/ }),
  E('molasses', 'molasses', cup(337), /\b(blackstrap )?molasses\b/, { liquid: true }),
  E('corn-syrup', 'corn syrup', cup(328), /\b(light |dark )?corn syrup\b/, { liquid: true }),
  E('jam', 'jam', cup(320), /\b(jam|jelly|preserves|marmalade|fruit spread)\b/, { exclude: /\b(bean|beans|petroleum|free|filled|donut|roll|gelatin|jello|sugar free|reduced sugar)\b/ }),

  // ── Baking odds & ends ──
  E('cocoa', 'cocoa powder', cup(86), /\b(unsweetened |dutch processed |dutch process |dark |natural )*(cocoa|cacao)( powder)?\b/,
    { exclude: /\b(butter|nibs|mix|hot|drink|beverage|almonds?|krispies|puffs|pebbles|coconut|beans?|bar|bars|nut|hazelnut)\b/ }),
  E('baking-soda', 'baking soda', cup(220), /\bbaking soda\b|\bbicarbonate of soda\b|\bsodium bicarbonate\b/),
  E('baking-powder', 'baking powder', cup(220), /\bbaking powder\b/),
  E('salt', 'table salt', cup(288), /\b((table|iodized|fine sea|fine|sea|plain) )*salt\b/,
    { exclude: /\b(kosher|flake|flaky|flakes|coarse|seasoned|seasoning|garlic|onion|celery|pink|himalayan|smoked|truffle|bath|epsom|rock|grinder|lite|light|substitute|vinegar|caramel|salted|pepper|lime|chili)\b/ }),
  E('cinnamon', 'ground cinnamon', cup(125), /\b(ground )?cinnamon\b/, { exclude: /\b(roll|rolls|toast|stick|sticks|sugar|raisin|apple|crunch|swirl|honey|bun|buns|oatmeal)\b/ }),
  E('choc-chips', 'chocolate chips', cup(170), /\b((semi ?sweet|dark|milk|white|bittersweet|mini) )*(chocolate|choc|cacao) (chips?|morsels)\b|\b(semi ?sweet|baking) (chips|morsels)\b/),

  // ── Condiments ──
  E('mayo', 'mayonnaise', cup(220), /\bmayo(nnaise)?\b/, { exclude: /\b(chipotle|sriracha|garlic|spicy|wasabi|aioli)\b/ }),
  E('ketchup', 'ketchup', cup(272), /\b(tomato )?(ketchup|catsup)\b/),
  E('mustard', 'mustard', cup(240), /\b(yellow |dijon |spicy brown |whole grain |stone ground |brown )?mustard\b/, { exclude: /\b(greens|seeds?|powder|honey|dry|ground)\b/ }),
  E('soy-sauce', 'soy sauce', cup(255), /\b(low sodium |reduced sodium |light |dark )?soy sauce\b|\btamari\b|\bliquid aminos\b/, { liquid: true }),
  E('vinegar', 'vinegar', cup(239), /\b((apple cider|cider|white|distilled|balsamic|red wine|white wine|rice|rice wine|malt|sherry) )?vinegar\b/,
    { liquid: true, exclude: /\b(glaze|reduction|dressing)\b/ }),
  E('hummus', 'hummus', cup(240), /\b(hummus|houmous)\b/, { exclude: /\b(chips|crackers|snack|pretzels?)\b/ }),
  E('bbq-sauce', 'BBQ sauce', cup(272), /\b(bbq|barbecue|bar b q) sauce\b/),
  E('dressing', 'salad dressing', cup(237), /\b((ranch|italian|caesar|blue cheese|bleu cheese|thousand island|french|greek|poppyseed|poppy seed|honey mustard|sesame ginger|creamy|balsamic|light|lite|fat free) )+dressing\b|\b((balsamic|red wine|raspberry|lemon|champagne|greek) )?vinaigrette\b/,
    { liquid: true, exclude: /\b(mix|packet|seasoning|dip)\b/ }),
  E('salsa', 'salsa', cup(248), /\b((mild|medium|hot|chunky|fresh|restaurant style|thick and chunky|verde|roja) )*salsa( verde)?\b/, { exclude: /\b(con queso|queso|chips|mix|seasoning)\b/ }),
  E('marinara', 'marinara', cup(250), /\b(marinara|pasta|spaghetti|tomato|pizza) sauce\b|\bmarinara\b/, { exclude: /\b(mix|packet|seasoning)\b/ }),
  E('citrus-juice', 'lemon juice', cup(244), /\b(lemon|lime) juice\b/, { liquid: true }),

  // ── Dairy & milks ──
  E('evap-milk', 'evaporated milk', cup(252), /\bevaporated (skim |fat free |lowfat )?milk\b/, { liquid: true }),
  E('condensed-milk', 'sweetened condensed milk', cup(306), /\b(sweetened )?condensed milk\b/, { liquid: true }),
  E('coconut-milk-canned', 'canned coconut milk', cup(226), /\bcoconut milk\b/, { require: /\b(canned|full fat|lite|light|culinary|cooking)\b/, liquid: true }),
  E('plant-milk', 'plant milk', cup(243), /\b(almond|oat|soy|soya|rice|cashew|coconut|hemp|pea|flax|macadamia|pistachio) ?(milk|beverage|drink)\b/,
    { liquid: true, exclude: /\b(powder|creamer|chocolate bar)\b/ }),
  E('half-half', 'half and half', cup(242), /\bhalf (and )?half\b/, { liquid: true }),
  E('sour-cream', 'sour cream', cup(230), /\bsour cream\b/, { exclude: /\b(onion|chive|chives)\b/ }),
  E('cream-cheese', 'cream cheese', cup(232), /\bcream cheese\b/, { exclude: /\b(whipped|frosting|spread with|chive|strawberry|honey|garden)\b/ }),
  E('cream', 'heavy cream', cup(238), /\b((heavy|whipping|light|single|double|table|coffee|thickened|pure) )+(whipping )?cream\b/,
    { liquid: true, exclude: /\b(ice|sour|cheese|whipped|creamer|cream of|puff|soda|liqueur|pie|spray|aerosol)\b/ }),
  E('cottage-cheese', 'cottage cheese', cup(226), /\bcottage cheese\b/),
  E('ricotta', 'ricotta', cup(246), /\bricotta( cheese)?\b/),
  E('parmesan', 'grated parmesan', cup(100), /\b(parmesan|parmigiano reggiano|parmigiano|romano|pecorino|asiago|grana padano)( cheese)?\b/,
    { require: /\b(grated|shredded)\b/ }),
  E('crumbled-cheese', 'crumbled cheese', cup(150), /\b(feta|blue|bleu|gorgonzola|goat|queso fresco|cotija)( cheese)?\b/,
    { require: /\b(crumbled|crumbles)\b/ }),
  E('shredded-cheese', 'shredded cheese', cup(113), /\b(cheddar|mozzarella|colby jack|colby|monterey jack|pepper jack|swiss|gouda|provolone|gruyere|fontina|havarti|mexican|italian|fiesta|taco|cheese)( blend)?( cheese)?\b/,
    { require: /\b(shredded|grated|fancy shred|finely shredded)\b/ }),
  E('yogurt', 'yogurt', cup(245), /\b((greek|plain|vanilla|nonfat|non fat|low fat|lowfat|whole milk|icelandic|strained) )*(yogurt|yoghurt|skyr)\b/,
    { exclude: /\b(frozen|raisins|pretzels|drink|drinkable|tube|tubes|go gurt|gogurt|melts|parfait|dressing|powder|chips)\b/ }),
  E('milk', 'milk', cup(244), /\b((whole|skim|fat free|nonfat|non fat|low fat|lowfat|reduced fat|1%|2%|lactose free|ultra filtered|organic|a2|raw|chocolate|strawberry) )*milk\b/,
    { liquid: true, exclude: /\b(milk chocolate|powder|powdered|dry|thistle|of magnesia|duds|way|chocolatey|malted|caramel|chai|tea|coconut|almond|oat|soy|rice|cashew|goat|breast|formula|protein shake)\b/ }),
  E('egg-whites', 'liquid egg whites', cup(243), /\b(liquid |100% |all natural )?egg whites?\b|\begg beaters\b|\bliquid eggs?\b/,
    { liquid: true, exclude: /\b(hard|boiled|cooked|powder|powdered|frittata|omelet|omelette|patty|patties|bites|wrap|wraps|chips|protein bar)\b/ }),

  // ── Liquids ──
  E('broth', 'broth', cup(240), /\b(((low sodium|reduced sodium|unsalted|organic|bone) )*(chicken|beef|vegetable|veggie|turkey|bone|mushroom|pork|fish|seafood|miso|dashi) )?(bone )?(broth|stock)\b/,
    { liquid: true, exclude: /\b(cubes?|granules|powder|paste|base|concentrate|bouillon|cube)\b/ }),
  E('juice', 'juice', cup(248), /\b(orange|apple|grape|cranberry|pineapple|grapefruit|tomato|carrot|pomegranate|cherry|prune|tart cherry|white grape|vegetable) juice\b/,
    { liquid: true, exclude: /\b(frozen|cocktail mix|gummies)\b/ }),

  // ── Grains (dry unless "cooked") ──
  E('oats-cooked', 'cooked oatmeal', cup(234), /\b(oatmeal|oats|porridge)\b/, { require: COOKED }),
  E('steel-cut', 'steel cut oats', cup(160), /\b(steel ?cut|irish) oats?( meal)?\b|\bsteel ?cut oatmeal\b/),
  E('oats', 'rolled oats', cup(81), /\b((old fashioned|rolled|quick|quick cooking|instant|whole grain|gluten free|organic) )*(oats|oat|oatmeal)\b/,
    { exclude: /\b(oat (flour|milk|bran|beverage|drink)|oatmilk|cooked|overnight|bar|bars|cereal|clusters|crisp|squares|cheerios|creamer|honey bunches)\b/ }),
  E('brown-rice-cooked', 'cooked brown rice', cup(202), /\bbrown rice\b|\brice brown\b/, { require: COOKED }),
  E('rice-cooked', 'cooked rice', cup(158), /\b((white|jasmine|basmati|long grain|medium grain|short grain|sushi|arborio|calrose) )*rice\b/,
    { require: COOKED, exclude: /\b(fried|cauliflower|spanish|mexican|dirty|pilaf|seasoned|flavou?red|mix|wild|risotto|pudding|cakes?|noodles?|beans?|sides?|bowls?|cilantro lime|yellow|coconut)\b/ }),
  E('brown-rice', 'uncooked brown rice', cup(190), /\b(long grain |short grain |whole grain |organic )*brown rice\b|\brice brown\b/,
    { exclude: /\b(syrup|cakes?|flour|pasta|noodles?|chips|crackers?|krispies|crispies|cereal|vinegar|protein|milk|bowl|mix|sides?|pilaf|bran)\b/ }),
  E('rice', 'uncooked rice', cup(185), /\b((white|jasmine|basmati|long grain|medium grain|short grain|sushi|arborio|calrose|enriched|parboiled|converted) )*rice\b/,
    { exclude: /\b(instant|minute|cakes?|krispies|crispies|krispie|crispy|milk|vinegar|wine|paper|noodles?|flour|bran|fried|pudding|crackers?|chips|bowls?|pilaf|mix|sides?|spanish|mexican|dirty|seasoned|flavou?red|cauliflower|risotto|wild|beans?|arancini|rolls?|syrup|protein|cereal|chex|thins|puffs?|a roni|roni|coconut|cilantro|yellow|saffron|fried)\b/ }),
  E('quinoa-cooked', 'cooked quinoa', cup(185), /\bquinoa\b/, { require: COOKED }),
  E('quinoa', 'uncooked quinoa', cup(170), /\b((white|red|black|tri color|tricolor|organic) )*quinoa\b/, { exclude: /\b(flour|pasta|chips|crisps|puffs|bowl|blend|salad)\b/ }),

  // ── Nuts, seeds & dried fruit ──
  E('chia', 'chia seeds', cup(192), /\bchia( seeds?)?\b/, { exclude: /\b(pudding|drink|kombucha|squeeze|pouch)\b/ }),
  E('flax-ground', 'ground flaxseed', cup(112), /\b(golden |brown )?(flax|flaxseed|linseed)( seeds?| meal)?\b/, { require: /\b(ground|milled|meal)\b/ }),
  E('flax', 'whole flaxseed', cup(168), /\b(golden |brown )?(flax|flaxseed|linseed)( seeds?)?\b/),
  E('hemp', 'hemp hearts', cup(160), /\bhemp (hearts|seeds?)\b|\bhulled hemp\b/),
  E('sesame', 'sesame seeds', cup(144), /\b(toasted |white |black )?sesame seeds?\b/),
  E('sunflower-seeds', 'sunflower seeds', cup(140), /\bsunflower (seeds?|kernels)\b/),
  E('pumpkin-seeds', 'pumpkin seeds', cup(129), /\b(pumpkin seeds?|pepitas)\b/),
  E('sliced-almonds', 'sliced almonds', cup(92), /\b(sliced|slivered|flaked) almonds?\b/),
  E('almonds', 'almonds', cup(143), /\b((raw|roasted|dry roasted|salted|unsalted|whole|natural|blanched|smoked|toasted) )*almonds?\b/,
    { exclude: /\b(milk|flour|butter|meal|extract|bark|joy|chocolate|covered|coated|candied|honey|cocoa|breeze|beverage)\b/ }),
  E('walnuts', 'walnuts', cup(117), /\b((raw|chopped|halves|english|black|toasted) )*walnuts?( halves| pieces)?\b/, { exclude: /\b(oil|butter|candied|chocolate|honey)\b/ }),
  E('pecans', 'pecans', cup(109), /\b((raw|chopped|toasted) )*pecans?( halves| pieces)?\b/, { exclude: /\b(pie|candied|praline|chocolate|honey|butter)\b/ }),
  E('cashews', 'cashews', cup(137), /\b((raw|roasted|salted|unsalted|whole) )*cashews?\b/, { exclude: /\b(milk|butter|cheese|cream|chocolate|honey)\b/ }),
  E('peanuts', 'peanuts', cup(146), /\b((dry roasted|roasted|raw|salted|unsalted|honey roasted|spanish|blanched) )*peanuts?\b/,
    { exclude: /\b(butter|oil|flour|powder|brittle|chocolate|m ms|m&ms|candy|boiled|toffee)\b/ }),
  E('pistachios', 'pistachios', cup(123), /\bpistachios?\b/, { exclude: /\b(milk|butter|ice|pudding|cream)\b/ }),
  E('hazelnuts', 'hazelnuts', cup(135), /\b(hazelnuts?|filberts?)\b/, { exclude: /\b(spread|butter|milk|chocolate|coffee|creamer)\b/ }),
  E('mixed-nuts', 'mixed nuts', cup(137), /\bmixed nuts\b|\bdeluxe mixed nuts\b/),
  E('raisins', 'raisins', cup(145), /\b(golden )?raisins?\b/, { exclude: /\b(bran|cinnamon|chocolate|yogurt)\b/ }),
  E('coconut-shreds', 'shredded coconut', cup(93), /\bcoconut\b/, { require: /\b(shredded|flaked|flakes|desiccated|grated)\b/ }),
];

/** Lower-case, accent-free, punctuation → spaces, "&" → "and", "Reese's" → "reeses". */
export function normalizeFoodName(name: string): string {
  return name
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9%]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The density for a food name, or null when it isn't a recognized basic ingredient. */
// The quantity sheet asks per keystroke; names repeat, so remember answers (bounded).
const cache = new Map<string, IngredientDensity | null>();

export function densityForName(name: string | null | undefined): IngredientDensity | null {
  if (!name) return null;
  const hit = cache.get(name);
  if (hit !== undefined) return hit;
  const r = lookup(name);
  if (cache.size > 500) cache.clear();
  cache.set(name, r);
  return r;
}

function lookup(name: string): IngredientDensity | null {
  const n = normalizeFoodName(name);
  if (!n) return null;
  for (const e of ENTRIES) {
    const m = n.match(e.match);
    if (!m) continue;
    if (e.require && !e.require.test(n)) continue;
    // A rejected entry falls through to later ones ("honey roasted peanuts" isn't honey, but is
    // peanuts). Safe because every later entry runs its own exclude + composite checks.
    if (e.exclude && e.exclude.test(n)) continue;
    // Strip every occurrence of this entry's phrase ("PB2 powdered peanut butter" names it twice).
    const rest = n.replace(new RegExp(e.match.source, 'g'), ' ').replace(/\s+/g, ' ').trim();
    if (COMPOSITE.test(rest)) continue;
    // Two different ingredients in one name ("butter toffee peanuts", "maple brown sugar
    // oatmeal") — which one is it? Ambiguous, so skip rather than guess.
    // "Greek yogurt (whole milk)" / "part skim ricotta": a milk fat level is a descriptor, not a 2nd food.
    const others = rest.replace(/\b(whole|skim|part skim|low fat|lowfat|nonfat|non fat|reduced fat|2%|1%) milk\b/g, ' ').trim();
    if (others && ENTRIES.some((o) => o !== e && o.match.test(others))) continue;
    const { id, label, gPerMl, liquid } = e;
    return { id, label, gPerMl, ...(liquid ? { liquid } : {}) };
  }
  return null;
}

/** Exposed for tests: every entry's density must be physically plausible. */
export const __ENTRIES_FOR_TEST = ENTRIES;
