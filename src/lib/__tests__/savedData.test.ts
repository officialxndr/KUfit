import { beforeEach, expect, jest, test } from '@jest/globals';

/** These run the app's own code against a real (in-memory) SQLite database. */
jest.mock('expo-sqlite', () => {
  const { DatabaseSync } = (process as any).getBuiltinModule('node:sqlite');
  const raw = new DatabaseSync(':memory:');
  const db = {
    execSync: (q: string) => raw.exec(q),
    runSync: (q: string, a: any[] = []) => raw.prepare(q).run(...a),
    getAllSync: (q: string, a: any[] = []) => raw.prepare(q).all(...a),
    getFirstSync: (q: string, a: any[] = []) => raw.prepare(q).get(...a) ?? null,
    withTransactionSync: (f: () => void) => f(),
  };
  return { openDatabaseSync: () => db };
});
jest.mock('expo-crypto', () => ({ randomUUID: () => (globalThis as any).crypto?.randomUUID?.() ?? `id-${Math.random()}` }));
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } }));
jest.mock('expo-notifications', () => ({ getPermissionsAsync: async () => ({ granted: false, canAskAgain: false }), cancelAllScheduledNotificationsAsync: async () => {} }));
jest.mock('@/lib/progressPhoto', () => ({ clearProgressPhotos: () => {} }));

import { restoreActiveWorkout, workoutEndedAt } from '@/lib/activeWorkout';
import { exportData, importData, wipeAllData } from '@/lib/backup';
import { db, getMeta, initDb, setMeta } from '@/lib/db';
import { foodRepo } from '@/lib/repositories/FoodRepo';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { useSessionStore } from '@/stores/sessionStore';

initDb();
const DAY = '2026-12-01';
const session = () => useSessionStore.getState();
/** What a fresh launch sees: nothing in memory, only what's on disk. */
const relaunch = () => {
  const disk = getMeta('activeWorkout') ?? '';
  useSessionStore.setState({ active: false, sessionLocalId: null, name: '', startedAt: null, exercises: [], counter: 0 });
  setMeta('activeWorkout', disk);
};
beforeEach(() => { wipeAllData(); restoreActiveWorkout(); });

const bench = () => {
  db.runSync(`INSERT OR IGNORE INTO exercises (localId, name, muscleGroup, equipment) VALUES ('ex1', 'Bench press', 'Chest', 'Barbell')`);
  return workoutRepo.getExerciseById('ex1')!;
};

test('a workout survives the app being closed, sets and all', () => {
  jest.useFakeTimers();
  session().startEmpty();
  session().addExercise(bench());
  const e = session().exercises[0];
  session().updateSet(e.localId, e.sets[0].localId, { weightKg: 80, reps: 5, done: true });
  jest.advanceTimersByTime(500);
  jest.useRealTimers();
  const id = session().sessionLocalId;
  relaunch();
  expect(restoreActiveWorkout()).toBe(true);
  expect(session().sessionLocalId).toBe(id);
  expect(session().exercises[0].sets[0]).toMatchObject({ weightKg: 80, reps: 5, done: true });
  expect(session().finish()).toBe(id);
  expect(workoutRepo.getSessions(5)).toHaveLength(1);
  relaunch();
  expect(restoreActiveWorkout()).toBe(false);
});

test('a discarded workout stays gone, and a second start keeps the first', () => {
  session().startEmpty();
  const id = session().sessionLocalId;
  session().startEmpty();
  expect(session().sessionLocalId).toBe(id);
  session().discard();
  relaunch();
  expect(restoreActiveWorkout()).toBe(false);
});

test('a workout left overnight ends at its last change', () => {
  session().startEmpty();
  const saved = JSON.parse(getMeta('activeWorkout')!);
  const last = Date.now() - 9 * 3600_000;
  relaunch();
  setMeta('activeWorkout', JSON.stringify({ ...saved, savedAt: last }));
  expect(restoreActiveWorkout()).toBe(true);
  expect(workoutEndedAt().getTime()).toBe(last);
});

const chili = () => {
  const beans = foodRepo.createCustomFoodItem({ name: 'Beans', servingSize: 100, servingUnit: 'g', calories: 120, protein: 8, carbs: 20, fat: 1 } as any);
  return foodRepo.createRecipe({ name: 'Chili', servings: 2, ingredients: [{ foodItemLocalId: beans, quantity: 5 }] });
};

test('deleting a recipe leaves past days alone', () => {
  const id = chili();
  foodRepo.addLog({ date: DAY, meal: 'DINNER', recipeLocalId: id, servingQty: 1 });
  foodRepo.deleteRecipe(id);
  expect(foodRepo.getRecipes()).toHaveLength(0);
  expect(foodRepo.getDayTotals(DAY).calories).toBe(300);
  expect(foodRepo.getDailyCalories(DAY, DAY)[0].calories).toBe(300);
  expect(foodRepo.getLogs(DAY)[0].recipe?.name).toBe('Chili');
});

test('saved meals come back from a backup', () => {
  foodRepo.saveMeal('Usual', [{ recipeLocalId: chili(), servingQty: 1 }]);
  const file = JSON.parse(exportData());
  wipeAllData();
  expect(foodRepo.getSavedMeals()).toHaveLength(0);
  importData(file, 'replace');
  expect(foodRepo.getSavedMeals()).toMatchObject([{ name: 'Usual', itemCount: 1, calories: 300 }]);
});

test('weighing in again keeps the body fat, unless it is cleared', () => {
  const bf = () => healthRepo.getWeightEntryByDate(DAY);
  healthRepo.upsertWeightEntry(DAY, 80, 18);
  healthRepo.upsertWeightEntry(DAY, 79.5);
  expect(bf()).toMatchObject({ weightKg: 79.5, bodyFat: 18 });
  healthRepo.upsertWeightEntry(DAY, 79.5, null);
  expect(bf()?.bodyFat).toBeNull();
  healthRepo.upsertWeightEntry(DAY, 79.5, 17);
  healthRepo.deleteWeightEntry(bf()!.id);
  healthRepo.upsertWeightEntry(DAY, 79);
  expect(bf()?.bodyFat).toBeNull();
});

test('a weighed batch counts what really went in, keeps track of leftovers, and leaves the recipe alone', () => {
  const rice = foodRepo.upsertFoodItem({ name: 'Rice', servingSize: 100, servingUnit: 'g', calories: 130, protein: 3, carbs: 28, fat: 0, source: 'MANUAL', isCustom: true } as never) as unknown as string;
  const id = foodRepo.createRecipe({ name: 'Bowl', servings: 2, ingredients: [{ foodItemLocalId: rice, quantity: 4, whole: true }] });
  const recipe = foodRepo.getRecipes()[0];
  expect(recipe.ingredients[0].whole).toBe(true);

  const batch = foodRepo.createBatch(recipe, { date: DAY, servings: 2, weightG: 800, ingredients: [{ foodItemLocalId: rice, quantity: 5 }] });
  foodRepo.addLog({ date: DAY, meal: 'LUNCH', recipeLocalId: batch, servingQty: 0.5 });
  expect(foodRepo.getDayTotals(DAY).calories).toBeCloseTo(162.5);
  expect(foodRepo.getLogs(DAY)[0].recipe).toMatchObject({ name: 'Bowl', batchOf: id, servingWeightG: 400 });
  expect(foodRepo.getRecipes().map((r) => r.id)).toEqual([id]);
  expect(foodRepo.getRecipes()[0].ingredients[0].quantity).toBe(4);

  expect(foodRepo.getLeftovers(id, DAY)[0]).toMatchObject({ left: 1.5, date: DAY });
  foodRepo.addLog({ date: DAY, meal: 'DINNER', recipeLocalId: batch, servingQty: 1.5 });
  expect(foodRepo.getLeftovers(id, DAY)).toHaveLength(0);
  const copy = exportData();
  wipeAllData();
  importData(JSON.parse(copy), 'replace');
  expect(foodRepo.getDayTotals(DAY).calories).toBeCloseTo(650);
});

test('a food you just made is in the recent list before it is ever logged', () => {
  const food = { name: 'Soup', servingSize: 100, servingUnit: 'g', calories: 60, protein: 2, carbs: 8, fat: 2, source: 'MANUAL', isCustom: true } as never;
  const id = foodRepo.createCustomFoodItem(food);
  expect(foodRepo.getRecentFoodItems(5).map((f) => f.id)).toEqual([id]);
  foodRepo.addLog({ date: DAY, meal: 'LUNCH', foodItemLocalId: id, servingQty: 1 });
  foodRepo.addLog({ date: DAY, meal: 'DINNER', foodItemLocalId: id, servingQty: 1 });
  expect(foodRepo.getRecentFoodItems(5).map((f) => f.id)).toEqual([id]);
});
