import { db } from '@/lib/db';
import { foodRepo } from '@/lib/repositories/FoodRepo';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { isoLocalDay } from '@/lib/date';
import { waterRepo } from '@/lib/repositories/WaterRepo';
import { useSettingsStore } from '@/stores/settingsStore';
import type { Profile } from '@/stores/settingsStore';

/**
 * Sample-data seeder for the hidden Developer tools — fills ~1 year of realistic
 * food logs, weigh-ins (incl. example DEXA scans), measurements and progressive-overload workouts so every
 * screen looks alive (for the feature tour and App Store screenshots). Idempotent:
 * `loadDemoData` clears logged data first, and demo foods dedupe by a synthetic
 * `demo:` barcode. Not shown to normal users.
 */

const DAY_MS = 86_400_000;
const iso = isoLocalDay;
const dateAgo = (d: number) => iso(new Date(Date.now() - d * DAY_MS));
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
const r1 = (n: number) => Math.round(n * 10) / 10;

// Demo meals are built from the **enriched base foods** (per 100 g, barcode
// `base:<slug>`) so each logged item carries the full Open-Food-Facts-style detail
// — extended micronutrients, Nutri-Score, NOVA group and allergen badges — exactly
// like a scanned product. `key → base slug`:
const BASE_SLUGS: Record<string, string> = {
  oats: 'oats', egg: 'egg', banana: 'banana', greekYogurt: 'greek-yogurt', pb: 'peanut-butter',
  apple: 'apple', bread: 'whole-wheat-bread', chicken: 'chicken-breast', rice: 'white-rice',
  brownrice: 'brown-rice', broccoli: 'broccoli', salmon: 'salmon', sweetpotato: 'sweet-potato',
  spinach: 'spinach', lettuce: 'lettuce', beef: 'ground-beef-90-10', oil: 'olive-oil', almonds: 'almonds',
};

// One branded, processed item to also show the additive / label / nutrient-level
// badges that whole foods (all Nutri-Score A, NOVA 1) don't carry.
const SHAKE = {
  name: 'Whey Protein Shake', brand: 'Demo Nutrition', barcode: 'demo:whey-shake',
  servingSize: 30, servingUnit: 'g', calories: 120, protein: 24, carbs: 3, fat: 1.5,
  fiber: 1, sugar: 2, sodium: 80, saturatedFat: 0.5,
  details: {
    nutriments: [{ key: 'potassium', value: 0.22 }, { key: 'calcium', value: 0.12 }, { key: 'iron', value: 0.004 }],
    nutriScore: 'b', novaGroup: 4, ecoScore: 'c',
    nutrientLevels: { fat: 'low', 'saturated-fat': 'low', sugars: 'low', salt: 'moderate' } as Record<string, 'low' | 'moderate' | 'high'>,
    ingredientsText: 'Whey protein concentrate, cocoa powder, natural flavor, sunflower lecithin, stevia leaf extract.',
    allergens: ['en:milk'], additives: ['en:e322'], labels: ['en:high-protein', 'en:no-added-sugar'],
  },
};

// Meal templates as { key, grams }. `key` is a BASE_SLUGS key, or 'shake'.
type MealItems = { key: string; g: number }[];
const BREAKFASTS: MealItems[] = [
  [{ key: 'oats', g: 80 }, { key: 'egg', g: 100 }, { key: 'banana', g: 120 }],
  [{ key: 'greekYogurt', g: 170 }, { key: 'pb', g: 32 }, { key: 'apple', g: 180 }],
  [{ key: 'egg', g: 150 }, { key: 'bread', g: 56 }, { key: 'banana', g: 120 }],
];
const LUNCHES: MealItems[] = [
  [{ key: 'chicken', g: 150 }, { key: 'rice', g: 180 }, { key: 'broccoli', g: 100 }],
  [{ key: 'salmon', g: 150 }, { key: 'sweetpotato', g: 150 }, { key: 'spinach', g: 60 }],
  [{ key: 'beef', g: 150 }, { key: 'brownrice', g: 180 }, { key: 'broccoli', g: 100 }],
];
const DINNERS: MealItems[] = [
  [{ key: 'salmon', g: 150 }, { key: 'rice', g: 180 }, { key: 'lettuce', g: 80 }, { key: 'oil', g: 14 }],
  [{ key: 'chicken', g: 200 }, { key: 'sweetpotato', g: 150 }, { key: 'broccoli', g: 120 }],
  [{ key: 'beef', g: 170 }, { key: 'rice', g: 180 }, { key: 'spinach', g: 60 }, { key: 'oil', g: 14 }],
];
const SNACKS: MealItems[] = [
  [{ key: 'shake', g: 30 }], [{ key: 'almonds', g: 28 }], [{ key: 'apple', g: 180 }, { key: 'pb', g: 32 }], [{ key: 'greekYogurt', g: 170 }],
];

// Workout splits: [catalog id, base kg (0 = bodyweight), sets, reps]. Missing ids are skipped.
const SPLITS: { name: string; lifts: [string, number, number, number][] }[] = [
  { name: 'Push Day', lifts: [['EIeI8Vf', 60, 4, 8], ['znQUdHY', 35, 4, 8], ['DsgkuIt', 8, 3, 15], ['gAwDzB3', 25, 3, 12]] },
  { name: 'Pull Day', lifts: [['ila4NZS', 100, 3, 5], ['fUBheHs', 62, 4, 8], ['LEprlgG', 50, 3, 10], ['NbVPDMW', 15, 3, 12]] },
  { name: 'Leg Day', lifts: [['qXTaZnJ', 80, 4, 6], ['10Z2DXU', 150, 3, 10], ['17lJ1kr', 40, 3, 12], ['dPmaUaU', 60, 3, 15]] },
];

// Profile fields the demo fills in **only when unset** so the target-driven visuals
// (calorie ring, macro bars — they need weight + height + sex + birth date to resolve a
// calorie/macro target) look complete, plus a goal/training target for Reports. Listed so
// the tour preview can snapshot and restore exactly these. `goalType` is left alone
// (MAINTAIN default already yields a TDEE-based target).
export const DEMO_PROFILE_KEYS = ['heightCm', 'sex', 'birthDate', 'goalWeightKg', 'weeklySessionTarget'] as const;
const DEMO_PROFILE_DEFAULTS: Pick<Profile, (typeof DEMO_PROFILE_KEYS)[number]> = {
  heightCm: 178,
  sex: 'MALE',
  birthDate: '1994-01-01', // ~30 yrs → drives BMR/TDEE so the calorie target resolves
  goalWeightKg: 78,
  weeklySessionTarget: 4,
};

export function clearLoggedData(): void {
  db.withTransactionSync(() => {
    foodRepo.clearAllLogs();
    waterRepo.clearAllWater();
    workoutRepo.clearAllSessions();
    healthRepo.clearAllWeightEntries();
    healthRepo.clearAllMeasurements();
  });
}

/**
 * Seeds `spanDays` of history (default ~1 year for the dev "Load sample data" tool).
 * The tour preview passes a shorter span so its synchronous seed-on-tour-start stays snappy.
 */
export function loadDemoData(spanDays = 365): void {
  const SPAN = spanDays; // days of history
  clearLoggedData();

  // Fill in demographics + a goal/training target only where the user hasn't set them
  // (so the calorie ring, macro bars and Reports look complete) — never overwrite real
  // values. Without height/sex/birth date, `resolveTargets` can't compute a calorie
  // target and those visuals render empty ("No goal set").
  const { profile, setProfile } = useSettingsStore.getState();
  const patch: Partial<Profile> = {};
  for (const k of DEMO_PROFILE_KEYS) {
    if (profile[k] == null) (patch as Record<string, unknown>)[k] = DEMO_PROFILE_DEFAULTS[k];
  }
  if (Object.keys(patch).length) setProfile(patch);

  db.withTransactionSync(() => {
    // Resolve key → { localId, servingSize }: enriched base foods (by `base:` barcode,
    // carrying full OFF-style details) + the one branded shake (upserted with details).
    const foods: Record<string, { localId: string; servingSize: number }> = {};
    for (const [key, slug] of Object.entries(BASE_SLUGS)) {
      const item = foodRepo.getFoodItemByBarcode(`base:${slug}`);
      if (item) foods[key] = { localId: item.id, servingSize: item.servingSize || 100 };
    }
    foods.shake = {
      localId: foodRepo.upsertFoodItem({
        name: SHAKE.name, brand: SHAKE.brand, barcode: SHAKE.barcode, servingSize: SHAKE.servingSize,
        servingUnit: SHAKE.servingUnit, calories: SHAKE.calories, protein: SHAKE.protein, carbs: SHAKE.carbs,
        fat: SHAKE.fat, fiber: SHAKE.fiber, sugar: SHAKE.sugar, sodium: SHAKE.sodium, saturatedFat: SHAKE.saturatedFat,
        source: 'OPEN_FOOD_FACTS', isCustom: false, details: SHAKE.details,
      }),
      servingSize: SHAKE.servingSize,
    };
    const logMeal = (date: string, meal: string, items: MealItems) => {
      for (const it of items) {
        const f = foods[it.key];
        if (!f) continue;
        foodRepo.addLog({ date, meal, foodItemLocalId: f.localId, servingQty: Math.round((it.g / f.servingSize) * 100) / 100 });
      }
    };
    for (let d = SPAN; d >= 0; d--) {
      const date = dateAgo(d);
      // Every day logs all three main meals — no empty / 0-calorie days. Snacks vary
      // for some day-to-day texture without ever zeroing out the day's total.
      logMeal(date, 'BREAKFAST', pick(BREAKFASTS));
      logMeal(date, 'LUNCH', pick(LUNCHES));
      logMeal(date, 'DINNER', pick(DINNERS));
      if (Math.random() < 0.8) logMeal(date, 'SNACK', pick(SNACKS));
    }

    // Weight trend: ~84 → ~79.5 kg over the span, with daily noise + weekly body-fat.
    for (let d = SPAN; d >= 0; d--) {
      if (Math.random() < 0.18) continue;
      const t = (SPAN - d) / SPAN; // 0 (oldest) → 1 (today)
      const base = 84 - 4.5 * t;
      const bf = d % 7 === 0 ? r1(18 - 3 * t) : undefined;
      healthRepo.upsertWeightEntry(dateAgo(d), r1(base + rand(-0.35, 0.35)), bf);
    }

    // A DEXA scan or two within the span so the Body subview's 3-compartment view
    // (lean soft tissue / fat / bone) and the DEXA card light up in the tour + demo.
    // Bone mass & T-score are ~constant; visceral fat trends down with the cut. Runs after
    // the weigh-in loop so it upgrades those dates to source 'DEXA' with the extra fields.
    const dexaDays = SPAN >= 180 ? [Math.round(SPAN * 0.7), Math.round(SPAN * 0.25)] : [Math.round(SPAN * 0.6)];
    for (const d of dexaDays) {
      const t = (SPAN - d) / SPAN;
      healthRepo.logDexaScan({
        date: dateAgo(d),
        weightKg: r1(84 - 4.5 * t),
        bodyFat: r1(18 - 3 * t),
        boneMassKg: 3.2,                  // ~constant skeletal mass for a 178 cm male
        visceralFatKg: r1(0.5 - 0.2 * t), // trends down across the cut
        boneTScore: 1.0,
      });
    }

    // Body measurements every ~2 weeks (waist trends down).
    for (let d = SPAN; d >= 0; d -= 14) {
      const t = (SPAN - d) / SPAN;
      healthRepo.addMeasurement({
        date: dateAgo(d), neck: 38, chest: r1(102 - 2 * t), waist: r1(89 - 5 * t),
        hips: r1(101 - 3 * t), leftArm: r1(35 + t), rightArm: r1(35 + t), leftThigh: 59, rightThigh: 59,
      });
    }

    // Workouts: 4/week (Mon/Tue/Thu/Sat) with progressive overload → realistic PRs.
    const findEx = (id: string) => workoutRepo.getExerciseByDbId(id);
    const bestKg: Record<string, number> = {};
    let splitIdx = 0;
    for (let d = SPAN; d >= 1; d--) {
      const day = new Date(Date.now() - d * DAY_MS);
      if (![1, 2, 4, 6].includes(day.getDay())) continue; // Mon, Tue, Thu, Sat
      const progressed = Math.max(0, Math.floor((SPAN - d) / 7)); // weeks elapsed
      const split = SPLITS[splitIdx % SPLITS.length];
      splitIdx++;
      const exPayload: Parameters<typeof workoutRepo.seedFinishedSession>[0]['exercises'] = [];
      let order = 0;
      for (const [key, baseW, sets, reps] of split.lifts) {
        const ex = findEx(key);
        if (!ex) continue;
        // Diminishing-returns overload: fast early gains tapering toward a plateau
        // (cap +50% of base), rounded to 2.5 kg plates — so a full year of training
        // lands on believable PRs instead of a linear blow-up.
        const gainKg = baseW > 0 ? Math.round((baseW * 0.5 * (1 - Math.exp(-progressed / 14))) / 2.5) * 2.5 : 0;
        const w = baseW + gainKg;
        const setArr = [];
        for (let s = 1; s <= sets; s++) {
          const isTop = s === sets;
          const pr = isTop && w > 0 && w > (bestKg[ex.id] ?? 0);
          if (pr) bestKg[ex.id] = w;
          setArr.push({ setNumber: s, weightKg: w, reps, isPersonalBest: pr });
        }
        exPayload.push({ exerciseLocalId: ex.id, order: order++, sets: setArr });
      }
      if (!exPayload.length) continue;
      const startedAt = new Date(day); startedAt.setHours(17, 30, 0, 0);
      const finishedAt = new Date(startedAt.getTime() + 55 * 60_000);
      const id = workoutRepo.seedFinishedSession({
        name: split.name, startedAt: startedAt.toISOString(), finishedAt: finishedAt.toISOString(),
        caloriesBurned: Math.round(rand(280, 460)), exercises: exPayload,
      });
      workoutRepo.setSessionEffort(id, Math.round(rand(5, 9)));
      // A climb, a wave per set, and a cool-down.
      const bpm = Array.from({ length: 56 }, (_, i) => Math.round(96 + 48 * Math.sin((i / 55) * 2.5) + 14 * Math.sin(i * 1.1) + rand(-3, 3)));
      workoutRepo.setSessionHeartRate(id, { avg: Math.round(bpm.reduce((a, b) => a + b, 0) / bpm.length), min: Math.min(...bpm), max: Math.max(...bpm), samples: bpm });
    }
  });
}
