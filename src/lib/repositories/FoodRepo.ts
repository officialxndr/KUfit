import * as Crypto from 'expo-crypto';
import { db } from '@/lib/db';
import { addDays } from '@/lib/date';
import type { CustomLog, FoodDetails, FoodItem, FoodLog, MealType, Recipe, RecipeIngredient, SavedMeal, SavedMealItem } from '@/types';

/** Safely parse a stored `detailsJson` blob back into FoodDetails (null on absent/bad data). */
function parseDetails(raw: unknown): FoodDetails | null {
  if (typeof raw !== 'string' || !raw) return null;
  try { return JSON.parse(raw) as FoodDetails; } catch { return null; }
}

/** Calories in one logged entry, whatever it points at. */
export const logCalories = (l: FoodLog): number =>
  (l.foodItem ? l.foodItem.calories : l.custom ? l.custom.calories : l.recipe?.nutrition?.perServingCalories ?? 0) * l.servingQty;

/** A day's (or per-serving) nutrient totals. */
export interface DayNutrients {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sugar: number;
  sodium: number;
  saturatedFat: number;
}

// ── Mappers ───────────────────────────────────────────────────────────────────

function mapFoodItem(row: any): FoodItem {
  return {
    id: row.localId,
    barcode: row.barcode ?? null,
    name: row.name,
    brand: row.brand ?? null,
    servingSize: row.servingSize,
    servingUnit: row.servingUnit ?? 'g',
    servingText: row.servingText ?? null,
    calories: row.calories,
    protein: row.protein,
    carbs: row.carbs,
    fat: row.fat,
    fiber: row.fiber ?? null,
    sugar: row.sugar ?? null,
    sodium: row.sodium ?? null,
    saturatedFat: row.saturatedFat ?? null,
    source: row.source ?? 'MANUAL',
    isCustom: !!row.isCustom,
    isFavorite: !!row.isFavorite,
    createdAt: row.updatedAt ?? new Date().toISOString(),
    details: parseDetails(row.detailsJson),
    lastAmount: row.lastAmount ?? null,
    lastUnit: row.lastUnit ?? null,
  };
}

function mapFoodLog(row: any): FoodLog {
  const foodItem: FoodItem | null = row.fi_localId
    ? {
        id: row.fi_localId,
        barcode: row.fi_barcode ?? null,
        name: row.fi_name,
        brand: row.fi_brand ?? null,
        servingSize: row.fi_servingSize,
        servingUnit: row.fi_servingUnit ?? 'g',
        servingText: row.fi_servingText ?? null,
        lastUnit: row.fi_lastUnit ?? null,
        calories: row.fi_calories,
        protein: row.fi_protein,
        carbs: row.fi_carbs,
        fat: row.fi_fat,
        fiber: row.fi_fiber ?? null,
        sugar: row.fi_sugar ?? null,
        sodium: row.fi_sodium ?? null,
        saturatedFat: row.fi_saturatedFat ?? null,
        source: row.fi_source ?? 'MANUAL',
        isCustom: !!row.fi_isCustom,
        createdAt: row.fi_updatedAt ?? new Date().toISOString(),
        details: parseDetails(row.fi_detailsJson),
      }
    : null;

  // Quick-add row: no food item / recipe, just a name + calories (+ optional macros).
  const custom = !foodItem && row.customName != null
    ? {
        name: row.customName,
        calories: row.customCalories ?? 0,
        protein: row.customProtein ?? 0,
        carbs: row.customCarbs ?? 0,
        fat: row.customFat ?? 0,
      }
    : null;

  return {
    id: row.localId,
    date: row.date,
    meal: row.meal as MealType,
    foodItem,
    recipe: null, // recipes loaded separately when needed
    custom,
    servingQty: row.servingQty,
    createdAt: row.updatedAt ?? new Date().toISOString(),
  };
}

function mapRecipe(row: any, ingredients: RecipeIngredient[]): Recipe {
  return {
    id: row.localId,
    userId: 'local',
    name: row.name,
    description: row.description ?? null,
    servings: row.servings ?? 1,
    servingWeightG: row.servingWeightG ?? null,
    batchOf: row.batchOf ?? null,
    isFavorite: !!row.isFavorite,
    ingredients,
    nutrition: undefined,
    createdAt: row.updatedAt ?? new Date().toISOString(),
    updatedAt: row.updatedAt ?? new Date().toISOString(),
  };
}

// ── Repository ────────────────────────────────────────────────────────────────

export class FoodRepo {
  getLogs(date: string): FoodLog[] {
    const rows = db.getAllSync(
      `SELECT
         fl.localId, fl.date, fl.meal, fl.servingQty, fl.updatedAt, fl.recipeLocalId,
         fl.customName, fl.customCalories, fl.customProtein, fl.customCarbs, fl.customFat,
         fi.localId   AS fi_localId,
         fi.barcode   AS fi_barcode,
         fi.name      AS fi_name,
         fi.brand     AS fi_brand,
         fi.servingSize AS fi_servingSize,
         fi.servingUnit AS fi_servingUnit,
         fi.servingText AS fi_servingText,
         fi.lastUnit AS fi_lastUnit,
         fi.calories  AS fi_calories,
         fi.protein   AS fi_protein,
         fi.carbs     AS fi_carbs,
         fi.fat       AS fi_fat,
         fi.fiber     AS fi_fiber,
         fi.sugar     AS fi_sugar,
         fi.sodium    AS fi_sodium,
         fi.saturatedFat AS fi_saturatedFat,
         fi.detailsJson AS fi_detailsJson,
         fi.source    AS fi_source,
         fi.isCustom  AS fi_isCustom,
         fi.updatedAt AS fi_updatedAt
       FROM food_logs fl
       LEFT JOIN food_items fi ON fl.foodItemLocalId = fi.localId
       WHERE fl.date = ? AND fl.deleted = 0
       ORDER BY fl.rowid`,
      [date]
    );
    const logs = (rows as any[]).map(mapFoodLog);
    // Resolve recipe nutrition for any recipe-based logs (loaded lazily).
    if ((rows as any[]).some((r) => r.recipeLocalId)) {
      const recipeMap = this.getRecipesById((rows as any[]).map((r) => r.recipeLocalId).filter(Boolean));
      (rows as any[]).forEach((r, i) => {
        if (r.recipeLocalId) logs[i].recipe = recipeMap.get(r.recipeLocalId) ?? null;
      });
    }
    return logs;
  }

  addLog(payload: {
    date: string;
    meal: string;
    foodItemLocalId?: string;
    recipeLocalId?: string;
    servingQty: number;
    /** Quick-add: a bare name + calories (+ optional macros) with no food item / recipe. */
    custom?: { name: string; calories: number; protein?: number; carbs?: number; fat?: number };
  }): void {
    const localId = Crypto.randomUUID();
    const c = payload.custom;
    db.runSync(
      `INSERT INTO food_logs
         (localId, date, meal, foodItemLocalId, recipeLocalId, servingQty,
          customName, customCalories, customProtein, customCarbs, customFat, syncStatus, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`,
      [
        localId,
        payload.date,
        payload.meal,
        payload.foodItemLocalId ?? null,
        payload.recipeLocalId ?? null,
        payload.servingQty,
        c?.name ?? null,
        c?.calories ?? null,
        c?.protein ?? null,
        c?.carbs ?? null,
        c?.fat ?? null,
        new Date().toISOString(),
      ]
    );
  }

  /** Remember the amount + unit a food item was last logged at (for sheet prefill). */
  setFoodItemLastEntry(foodItemLocalId: string, amount: number, unit: string): void {
    db.runSync(
      `UPDATE food_items SET lastAmount = ?, lastUnit = ?, updatedAt = ? WHERE localId = ?`,
      [amount, unit, new Date().toISOString(), foodItemLocalId]
    );
  }

  /** Add the serving in words (and household sizes) to a saved food, leaving its nutrition alone. */
  setFoodItemServing(localId: string, servingText: string | null, details: FoodDetails | null): void {
    db.runSync(
      `UPDATE food_items SET servingText = ?, detailsJson = ?, updatedAt = ? WHERE localId = ?`,
      [servingText, details ? JSON.stringify(details) : null, new Date().toISOString(), localId]
    );
  }

  updateLog(localId: string, servingQty: number): void {
    db.runSync(
      `UPDATE food_logs SET servingQty = ?, syncStatus = 'pending', updatedAt = ? WHERE localId = ?`,
      [servingQty, new Date().toISOString(), localId]
    );
  }

  deleteLog(localId: string): void {
    db.runSync(
      `UPDATE food_logs SET deleted = 1, syncStatus = 'pending', updatedAt = ? WHERE localId = ?`,
      [new Date().toISOString(), localId]
    );
  }

  /** Hard-wipe every food log (used by the demo-data tool). Leaves the food library intact. */
  clearAllLogs(): void {
    db.runSync(`DELETE FROM food_logs`);
  }

  // ── Copy meal / day (A1) ──────────────────────────────────────────────────────
  // Re-log a source day's items into another day via addLog (so food/recipe/quick-add
  // rows all carry over). Returns how many items were copied.
  private _copyLogs(where: string, params: any[], toDate: string, forceMeal: string | null): number {
    const rows = db.getAllSync(
      `SELECT meal, foodItemLocalId, recipeLocalId, servingQty,
              customName, customCalories, customProtein, customCarbs, customFat
       FROM food_logs WHERE ${where} AND deleted = 0 ORDER BY rowid`,
      params
    ) as any[];
    for (const r of rows) {
      this.addLog({
        date: toDate,
        meal: forceMeal ?? r.meal,
        foodItemLocalId: r.foodItemLocalId ?? undefined,
        recipeLocalId: r.recipeLocalId ?? undefined,
        servingQty: r.servingQty,
        custom: r.customName != null
          ? { name: r.customName, calories: r.customCalories ?? 0, protein: r.customProtein ?? 0, carbs: r.customCarbs ?? 0, fat: r.customFat ?? 0 }
          : undefined,
      });
    }
    return rows.length;
  }

  copyMeal(fromDate: string, toDate: string, meal: string): number {
    return this._copyLogs(`date = ? AND meal = ?`, [fromDate, meal], toDate, meal);
  }

  copyDay(fromDate: string, toDate: string): number {
    return this._copyLogs(`date = ?`, [fromDate], toDate, null);
  }

  /** Re-log a chosen subset of source rows (by localId) into `toDate`, preserving each row's
   *  own meal unless `forceMeal` is given. Powers item-level copy. Returns how many copied. */
  copyLogsByLocalIds(localIds: string[], toDate: string, forceMeal: string | null = null): number {
    if (!localIds.length) return 0;
    const placeholders = localIds.map(() => '?').join(',');
    return this._copyLogs(`localId IN (${placeholders})`, localIds, toDate, forceMeal);
  }

  /** Change a logged item's meal (drag-to-meal). */
  updateLogMeal(localId: string, meal: string): void {
    db.runSync(
      `UPDATE food_logs SET meal = ?, syncStatus = 'pending', updatedAt = ? WHERE localId = ?`,
      [meal, new Date().toISOString(), localId]
    );
  }

  // ── OFF serving-size repair (one-time, see lib/offRepair.ts) ──
  /** OFF food items whose stored nutrition sits on a mismatched basis: a gram serving whose
   *  implied energy density exceeds ~9 kcal/g (physically impossible → corrupt import). */
  getBrokenOffFoodItems(): { localId: string; barcode: string; servingSize: number }[] {
    return (db.getAllSync(
      `SELECT localId, barcode, servingSize FROM food_items
       WHERE source = 'OPEN_FOOD_FACTS' AND barcode IS NOT NULL AND deleted = 0
         AND servingUnit = 'g' AND servingSize > 0 AND calories > servingSize * 9`
    ) as any[]).map((r) => ({ localId: r.localId, barcode: r.barcode, servingSize: r.servingSize }));
  }

  /** Rewrite a food item's nutrition in place (repair path — preserves localId + references). */
  updateFoodItemNutrition(localId: string, n: {
    servingSize: number; servingUnit: string; calories: number; protein: number; carbs: number; fat: number;
    fiber?: number | null; sugar?: number | null; sodium?: number | null; saturatedFat?: number | null;
  }): void {
    db.runSync(
      `UPDATE food_items SET servingSize = ?, servingUnit = ?, calories = ?, protein = ?, carbs = ?, fat = ?,
         fiber = ?, sugar = ?, sodium = ?, saturatedFat = ?, syncStatus = 'pending', updatedAt = ? WHERE localId = ?`,
      [n.servingSize, n.servingUnit, n.calories, n.protein, n.carbs, n.fat,
       n.fiber ?? null, n.sugar ?? null, n.sodium ?? null, n.saturatedFat ?? null, new Date().toISOString(), localId]
    );
  }

  /** Multiply the stored quantity of every reference to a food item — logs, recipe ingredients,
   *  and saved-meal items — so the grams they represent stay constant when the item's serving size
   *  is corrected by the repair. */
  rescaleItemReferences(foodItemLocalId: string, factor: number): void {
    const now = new Date().toISOString();
    db.runSync(
      `UPDATE food_logs SET servingQty = servingQty * ?, syncStatus = 'pending', updatedAt = ?
       WHERE foodItemLocalId = ? AND deleted = 0`,
      [factor, now, foodItemLocalId]
    );
    db.runSync(`UPDATE recipe_ingredients SET quantity = quantity * ? WHERE foodItemLocalId = ?`, [factor, foodItemLocalId]);
    db.runSync(`UPDATE saved_meal_items SET servingQty = servingQty * ? WHERE foodItemLocalId = ?`, [factor, foodItemLocalId]);
  }

  // ── Saved meals (A5) ──────────────────────────────────────────────────────────
  saveMeal(name: string, items: { foodItemLocalId?: string | null; recipeLocalId?: string | null; servingQty: number; custom?: CustomLog | null }[]): string {
    const id = Crypto.randomUUID();
    const now = new Date().toISOString();
    db.runSync(`INSERT INTO saved_meals (localId, name, syncStatus, updatedAt) VALUES (?, ?, 'pending', ?)`, [id, name, now]);
    for (const it of items) {
      db.runSync(
        `INSERT INTO saved_meal_items
           (localId, savedMealLocalId, foodItemLocalId, recipeLocalId, servingQty,
            customName, customCalories, customProtein, customCarbs, customFat)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [Crypto.randomUUID(), id, it.foodItemLocalId ?? null, it.recipeLocalId ?? null, it.servingQty,
         it.custom?.name ?? null, it.custom?.calories ?? null, it.custom?.protein ?? null, it.custom?.carbs ?? null, it.custom?.fat ?? null]
      );
    }
    return id;
  }

  /** Save a logged day's meal as a reusable saved meal ("Save these as a meal"). */
  saveMealFromLogs(name: string, date: string, meal: string): string | null {
    const rows = db.getAllSync(
      `SELECT foodItemLocalId, recipeLocalId, servingQty, customName, customCalories, customProtein, customCarbs, customFat
       FROM food_logs WHERE date = ? AND meal = ? AND deleted = 0 ORDER BY rowid`,
      [date, meal]
    ) as any[];
    if (!rows.length) return null;
    return this.saveMeal(name, rows.map((r) => ({
      foodItemLocalId: r.foodItemLocalId, recipeLocalId: r.recipeLocalId, servingQty: r.servingQty,
      custom: r.customName != null ? { name: r.customName, calories: r.customCalories ?? 0, protein: r.customProtein ?? 0, carbs: r.customCarbs ?? 0, fat: r.customFat ?? 0 } : null,
    })));
  }

  getSavedMeals(): SavedMeal[] {
    const meals = db.getAllSync(`SELECT localId, name FROM saved_meals WHERE deleted = 0 ORDER BY name`) as any[];
    if (!meals.length) return [];
    const items = db.getAllSync(
      `SELECT smi.savedMealLocalId, smi.servingQty, smi.recipeLocalId, smi.customCalories, fi.calories AS fi_cal
       FROM saved_meal_items smi LEFT JOIN food_items fi ON smi.foodItemLocalId = fi.localId`
    ) as any[];
    const recipeNutri: Map<string, DayNutrients> = items.some((i) => i.recipeLocalId) ? this.getRecipeNutritionMap() : new Map();
    const agg = new Map<string, { count: number; cal: number }>();
    for (const it of items) {
      const a = agg.get(it.savedMealLocalId) ?? { count: 0, cal: 0 };
      a.count += 1;
      const per = it.fi_cal ?? it.customCalories ?? (it.recipeLocalId ? recipeNutri.get(it.recipeLocalId)?.calories ?? 0 : 0);
      a.cal += per * it.servingQty;
      agg.set(it.savedMealLocalId, a);
    }
    return meals.map((m) => ({ id: m.localId, name: m.name, itemCount: agg.get(m.localId)?.count ?? 0, calories: agg.get(m.localId)?.cal ?? 0 }));
  }

  /** Re-log every item of a saved meal into a day's meal (fans out into editable logs). */
  addSavedMeal(savedMealId: string, date: string, meal: string): void {
    const items = db.getAllSync(`SELECT * FROM saved_meal_items WHERE savedMealLocalId = ?`, [savedMealId]) as any[];
    for (const it of items) {
      this.addLog({
        date, meal,
        foodItemLocalId: it.foodItemLocalId ?? undefined,
        recipeLocalId: it.recipeLocalId ?? undefined,
        servingQty: it.servingQty,
        custom: it.customName != null
          ? { name: it.customName, calories: it.customCalories ?? 0, protein: it.customProtein ?? 0, carbs: it.customCarbs ?? 0, fat: it.customFat ?? 0 }
          : undefined,
      });
    }
  }

  deleteSavedMeal(id: string): void {
    db.runSync(`UPDATE saved_meals SET deleted = 1, syncStatus = 'pending', updatedAt = ? WHERE localId = ?`, [new Date().toISOString(), id]);
  }

  // ── Saved-meal editor ─────────────────────────────────────────────────────────
  getSavedMeal(id: string): { id: string; name: string } | null {
    const row = db.getFirstSync(`SELECT localId, name FROM saved_meals WHERE localId = ? AND deleted = 0`, [id]) as any;
    return row ? { id: row.localId, name: row.name } : null;
  }

  /** Resolve a saved meal's items to display rows (name + per-serving calories + servings). */
  getSavedMealItems(savedMealId: string): SavedMealItem[] {
    const rows = db.getAllSync(
      `SELECT smi.localId, smi.servingQty, smi.recipeLocalId, smi.customName, smi.customCalories,
              fi.name AS fi_name, fi.calories AS fi_cal
       FROM saved_meal_items smi LEFT JOIN food_items fi ON smi.foodItemLocalId = fi.localId
       WHERE smi.savedMealLocalId = ? ORDER BY smi.rowid`,
      [savedMealId]
    ) as any[];
    const hasRecipe = rows.some((r) => r.recipeLocalId);
    const recipeMap = hasRecipe ? this.getRecipesById(rows.map((r) => r.recipeLocalId).filter(Boolean)) : new Map<string, Recipe>();
    const recipeNutri: Map<string, DayNutrients> = hasRecipe ? this.getRecipeNutritionMap() : new Map();
    return rows.map((r) => {
      if (r.fi_name != null) return { id: r.localId, name: r.fi_name, calories: r.fi_cal ?? 0, servingQty: r.servingQty };
      if (r.customName != null) return { id: r.localId, name: r.customName, calories: r.customCalories ?? 0, servingQty: r.servingQty };
      if (r.recipeLocalId) return { id: r.localId, name: recipeMap.get(r.recipeLocalId)?.name ?? 'Recipe', calories: recipeNutri.get(r.recipeLocalId)?.calories ?? 0, servingQty: r.servingQty };
      return { id: r.localId, name: 'Item', calories: 0, servingQty: r.servingQty };
    });
  }

  renameSavedMeal(id: string, name: string): void {
    db.runSync(`UPDATE saved_meals SET name = ?, syncStatus = 'pending', updatedAt = ? WHERE localId = ?`, [name, new Date().toISOString(), id]);
  }

  updateSavedMealItem(itemId: string, servingQty: number): void {
    db.runSync(`UPDATE saved_meal_items SET servingQty = ? WHERE localId = ?`, [servingQty, itemId]);
  }

  removeSavedMealItem(itemId: string): void {
    db.runSync(`DELETE FROM saved_meal_items WHERE localId = ?`, [itemId]);
  }

  // ── Favorites ─────────────────────────────────────────────────────────────
  toggleFavorite(localId: string): void {
    db.runSync(
      `UPDATE food_items SET isFavorite = CASE WHEN isFavorite = 1 THEN 0 ELSE 1 END, updatedAt = ? WHERE localId = ?`,
      [new Date().toISOString(), localId]
    );
  }

  getFavoriteFoodItems(): FoodItem[] {
    return (db.getAllSync(
      `SELECT * FROM food_items WHERE isFavorite = 1 AND deleted IS NOT 1 ORDER BY name`
    ) as any[]).map(mapFoodItem);
  }

  toggleRecipeFavorite(localId: string): void {
    db.runSync(
      `UPDATE recipes SET isFavorite = CASE WHEN isFavorite = 1 THEN 0 ELSE 1 END, updatedAt = ? WHERE localId = ?`,
      [new Date().toISOString(), localId]
    );
  }

  /** Last logged first. A food you made counts from when you saved it, so it shows before its first log. */
  getRecentFoodItems(limit = 10): FoodItem[] {
    const rows = db.getAllSync(
      `SELECT fi.* FROM food_items fi
       LEFT JOIN food_logs fl ON fl.foodItemLocalId = fi.localId AND fl.deleted = 0
       WHERE fl.localId IS NOT NULL OR (fi.isCustom = 1 AND fi.deleted IS NOT 1)
       GROUP BY fi.localId
       ORDER BY MAX(COALESCE(fl.updatedAt, fi.updatedAt)) DESC
       LIMIT ?`,
      [limit]
    ) as any[];
    return rows.map(mapFoodItem);
  }

  // ── Food Item search ────────────────────────────────────────────────────────

  searchFoodItems(q: string): FoodItem[] {
    const rows = db.getAllSync(
      `SELECT * FROM food_items WHERE name LIKE ? AND deleted IS NOT 1 LIMIT 40`,
      [`%${q}%`]
    );
    return (rows as any[]).map(mapFoodItem);
  }

  getFoodItemByBarcode(barcode: string): FoodItem | null {
    const row = db.getFirstSync(`SELECT * FROM food_items WHERE barcode = ?`, [barcode]);
    return row ? mapFoodItem(row as any) : null;
  }

  getFoodItemById(localId: string): FoodItem | null {
    const row = db.getFirstSync(`SELECT * FROM food_items WHERE localId = ?`, [localId]);
    return row ? mapFoodItem(row as any) : null;
  }

  upsertFoodItem(item: {
    name: string;
    brand?: string | null;
    barcode?: string | null;
    servingSize: number;
    servingUnit?: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number | null;
    sugar?: number | null;
    sodium?: number | null;
    saturatedFat?: number | null;
    details?: FoodDetails | null;
    source?: string;
    isCustom?: boolean;
    serverId?: string | null;
    servingText?: string | null;
  }): string {
    // Dedup by barcode
    if (item.barcode) {
      const existing = db.getFirstSync(
        `SELECT localId FROM food_items WHERE barcode = ?`,
        [item.barcode]
      ) as any;
      if (existing) return existing.localId;
    }
    // Dedup by serverId
    if (item.serverId) {
      const existing = db.getFirstSync(
        `SELECT localId FROM food_items WHERE serverId = ?`,
        [item.serverId]
      ) as any;
      if (existing) return existing.localId;
    }
    const localId = Crypto.randomUUID();
    db.runSync(
      `INSERT OR IGNORE INTO food_items
         (localId, serverId, name, brand, barcode, servingSize, servingUnit, servingText,
          calories, protein, carbs, fat, fiber, sugar, sodium, saturatedFat, detailsJson, source, isCustom, syncStatus, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?)`,
      [
        localId,
        item.serverId ?? null,
        item.name,
        item.brand ?? null,
        item.barcode ?? null,
        item.servingSize,
        item.servingUnit ?? 'g',
        item.servingText ?? null,
        item.calories,
        item.protein,
        item.carbs,
        item.fat,
        item.fiber ?? null,
        item.sugar ?? null,
        item.sodium ?? null,
        item.saturatedFat ?? null,
        item.details ? JSON.stringify(item.details) : null,
        item.source ?? 'MANUAL',
        item.isCustom ? 1 : 0,
        new Date().toISOString(),
      ]
    );
    return localId;
  }

  /**
   * Insert or **update-in-place** a bundled base ingredient (keyed by its
   * `base:<slug>` barcode). Unlike `upsertFoodItem` (insert-or-ignore), this
   * refreshes existing rows with new nutrition/details when the seed is bumped —
   * without deleting them, so existing food logs/recipes keep referencing them.
   */
  upsertBaseFood(item: {
    name: string;
    barcode: string;
    servingSize: number;
    servingUnit: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number | null;
    sugar?: number | null;
    sodium?: number | null;
    saturatedFat?: number | null;
    details?: FoodDetails | null;
  }): void {
    const detailsJson = item.details ? JSON.stringify(item.details) : null;
    const now = new Date().toISOString();
    const res = db.runSync(
      `UPDATE food_items SET
         name = ?, servingSize = ?, servingUnit = ?, calories = ?, protein = ?, carbs = ?, fat = ?,
         fiber = ?, sugar = ?, sodium = ?, saturatedFat = ?, detailsJson = ?,
         source = 'BASE', isCustom = 0, updatedAt = ?
       WHERE barcode = ?`,
      [
        item.name, item.servingSize, item.servingUnit, item.calories, item.protein, item.carbs, item.fat,
        item.fiber ?? null, item.sugar ?? null, item.sodium ?? null, item.saturatedFat ?? null, detailsJson,
        now, item.barcode,
      ]
    );
    if (res.changes > 0) return;
    db.runSync(
      `INSERT INTO food_items
         (localId, barcode, name, servingSize, servingUnit, calories, protein, carbs, fat,
          fiber, sugar, sodium, saturatedFat, detailsJson, source, isCustom, syncStatus, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'BASE', 0, 'synced', ?)`,
      [
        Crypto.randomUUID(), item.barcode, item.name, item.servingSize, item.servingUnit,
        item.calories, item.protein, item.carbs, item.fat,
        item.fiber ?? null, item.sugar ?? null, item.sodium ?? null, item.saturatedFat ?? null,
        detailsJson, now,
      ]
    );
  }

  createCustomFoodItem(item: Omit<FoodItem, 'id' | 'createdAt'>): string {
    const localId = Crypto.randomUUID();
    db.runSync(
      `INSERT INTO food_items
         (localId, name, brand, barcode, servingSize, servingUnit, servingText,
          calories, protein, carbs, fat, fiber, sugar, sodium, saturatedFat, detailsJson, source, isCustom, syncStatus, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'MANUAL', 1, 'pending', ?)`,
      [
        localId,
        item.name,
        item.brand ?? null,
        item.barcode ?? null,
        item.servingSize,
        item.servingUnit ?? 'g',
        item.servingText ?? null,
        item.calories,
        item.protein,
        item.carbs,
        item.fat,
        item.fiber ?? null,
        item.sugar ?? null,
        item.sodium ?? null,
        item.saturatedFat ?? null,
        item.details ? JSON.stringify(item.details) : null,
        new Date().toISOString(),
      ]
    );
    return localId;
  }

  /** Days in a row with food logged, ending at `today` (today may still be empty). */
  getLoggingStreak(today: string): number {
    const days = new Set((db.getAllSync(
      `SELECT DISTINCT date FROM food_logs WHERE deleted = 0 AND date <= ? ORDER BY date DESC LIMIT 1000`, [today]
    ) as { date: string }[]).map((r) => r.date));
    let day = days.has(today) ? today : addDays(today, -1);
    let n = 0;
    while (days.has(day)) { n++; day = addDays(day, -1); }
    return n;
  }

  // ── Daily stats ─────────────────────────────────────────────────────────────

  getDailyCalories(from: string, to: string): { date: string; calories: number }[] {
    // Food-item logs, summed per day. Recipe logs carry no food item, so they're folded
    // in below — otherwise recipe-only days read as 0 calories, which made the Dashboard
    // calorie trend (and food streaks / calendar marks) under-report. Mirrors
    // getDayTotals / getRangeNutrition so every calorie surface agrees.
    const rows = db.getAllSync(
      `SELECT fl.date,
              COALESCE(SUM(COALESCE(fi.calories, fl.customCalories, 0) * fl.servingQty), 0) AS calories
       FROM food_logs fl
       LEFT JOIN food_items fi ON fl.foodItemLocalId = fi.localId
       WHERE fl.date >= ? AND fl.date <= ? AND fl.deleted = 0
             AND (fl.foodItemLocalId IS NOT NULL OR fl.customCalories IS NOT NULL)
       GROUP BY fl.date`,
      [from, to]
    ) as { date: string; calories: number }[];
    const byDate = new Map<string, number>();
    for (const r of rows) byDate.set(r.date, r.calories);

    const recipeLogs = db.getAllSync(
      `SELECT date, recipeLocalId, servingQty FROM food_logs
       WHERE date >= ? AND date <= ? AND deleted = 0 AND recipeLocalId IS NOT NULL`,
      [from, to]
    ) as { date: string; recipeLocalId: string; servingQty: number }[];
    if (recipeLogs.length) {
      const nutri = this.getRecipeNutritionMap();
      for (const rl of recipeLogs) {
        const n = nutri.get(rl.recipeLocalId);
        if (!n) continue;
        byDate.set(rl.date, (byDate.get(rl.date) ?? 0) + n.calories * rl.servingQty);
      }
    }

    return [...byDate.entries()]
      .map(([date, calories]) => ({ date, calories }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  /**
   * Average daily nutrition over a date range, across **logged days only** (so a
   * gap day doesn't drag the average down). Mirrors `getDailyCalories`'s grouped
   * join for food-item macros, then folds recipe logs in via `getRecipeNutritionMap`
   * — bounded queries regardless of window size. Used by the Dashboard Reports page.
   */
  getRangeNutrition(from: string, to: string): { days: number; avgCalories: number; avgProtein: number; avgCarbs: number; avgFat: number; avgFiber: number; avgSugar: number; avgSodium: number; avgSaturatedFat: number } {
    type Acc = { cal: number; pro: number; carb: number; fat: number; fib: number; sug: number; sod: number; sat: number };
    const empty = (): Acc => ({ cal: 0, pro: 0, carb: 0, fat: 0, fib: 0, sug: 0, sod: 0, sat: 0 });
    const rows = db.getAllSync(
      `SELECT fl.date,
              COALESCE(SUM(COALESCE(fi.calories, fl.customCalories, 0) * fl.servingQty), 0) AS cal,
              COALESCE(SUM(COALESCE(fi.protein,  fl.customProtein,  0) * fl.servingQty), 0) AS pro,
              COALESCE(SUM(COALESCE(fi.carbs,    fl.customCarbs,    0) * fl.servingQty), 0) AS carb,
              COALESCE(SUM(COALESCE(fi.fat,      fl.customFat,      0) * fl.servingQty), 0) AS fat,
              COALESCE(SUM(fi.fiber    * fl.servingQty), 0) AS fib,
              COALESCE(SUM(fi.sugar    * fl.servingQty), 0) AS sug,
              COALESCE(SUM(fi.sodium   * fl.servingQty), 0) AS sod,
              COALESCE(SUM(fi.saturatedFat * fl.servingQty), 0) AS sat
       FROM food_logs fl
       LEFT JOIN food_items fi ON fl.foodItemLocalId = fi.localId
       WHERE fl.date >= ? AND fl.date <= ? AND fl.deleted = 0
             AND (fl.foodItemLocalId IS NOT NULL OR fl.customCalories IS NOT NULL)
       GROUP BY fl.date`,
      [from, to]
    ) as any[];
    const byDate = new Map<string, Acc>();
    for (const r of rows) byDate.set(r.date, { cal: r.cal, pro: r.pro, carb: r.carb, fat: r.fat, fib: r.fib, sug: r.sug, sod: r.sod, sat: r.sat });

    const recipeLogs = db.getAllSync(
      `SELECT date, recipeLocalId, servingQty FROM food_logs
       WHERE date >= ? AND date <= ? AND deleted = 0 AND recipeLocalId IS NOT NULL`,
      [from, to]
    ) as any[];
    if (recipeLogs.length) {
      const nutri = this.getRecipeNutritionMap();
      for (const rl of recipeLogs) {
        const n = nutri.get(rl.recipeLocalId);
        if (!n) continue;
        const cur = byDate.get(rl.date) ?? empty();
        cur.cal += n.calories * rl.servingQty; cur.pro += n.protein * rl.servingQty;
        cur.carb += n.carbs * rl.servingQty; cur.fat += n.fat * rl.servingQty;
        cur.fib += n.fiber * rl.servingQty; cur.sug += n.sugar * rl.servingQty;
        cur.sod += n.sodium * rl.servingQty; cur.sat += n.saturatedFat * rl.servingQty;
        byDate.set(rl.date, cur);
      }
    }

    const days = byDate.size;
    if (!days) return { days: 0, avgCalories: 0, avgProtein: 0, avgCarbs: 0, avgFat: 0, avgFiber: 0, avgSugar: 0, avgSodium: 0, avgSaturatedFat: 0 };
    const t = empty();
    for (const v of byDate.values()) { t.cal += v.cal; t.pro += v.pro; t.carb += v.carb; t.fat += v.fat; t.fib += v.fib; t.sug += v.sug; t.sod += v.sod; t.sat += v.sat; }
    return {
      days, avgCalories: t.cal / days, avgProtein: t.pro / days, avgCarbs: t.carb / days, avgFat: t.fat / days,
      avgFiber: t.fib / days, avgSugar: t.sug / days, avgSodium: t.sod / days, avgSaturatedFat: t.sat / days,
    };
  }

  getDayTotals(date: string): DayNutrients {
    const row = db.getFirstSync(
      `SELECT
         COALESCE(SUM(COALESCE(fi.calories, fl.customCalories, 0) * fl.servingQty), 0) AS calories,
         COALESCE(SUM(COALESCE(fi.protein,  fl.customProtein,  0) * fl.servingQty), 0) AS protein,
         COALESCE(SUM(COALESCE(fi.carbs,    fl.customCarbs,    0) * fl.servingQty), 0) AS carbs,
         COALESCE(SUM(COALESCE(fi.fat,      fl.customFat,      0) * fl.servingQty), 0) AS fat,
         COALESCE(SUM(fi.fiber    * fl.servingQty), 0) AS fiber,
         COALESCE(SUM(fi.sugar    * fl.servingQty), 0) AS sugar,
         COALESCE(SUM(fi.sodium   * fl.servingQty), 0) AS sodium,
         COALESCE(SUM(fi.saturatedFat * fl.servingQty), 0) AS saturatedFat
       FROM food_logs fl
       LEFT JOIN food_items fi ON fl.foodItemLocalId = fi.localId
       WHERE fl.date = ? AND fl.deleted = 0`,
      [date]
    ) as any;
    const totals: DayNutrients = {
      calories: row?.calories ?? 0,
      protein: row?.protein ?? 0,
      carbs: row?.carbs ?? 0,
      fat: row?.fat ?? 0,
      fiber: row?.fiber ?? 0,
      sugar: row?.sugar ?? 0,
      sodium: row?.sodium ?? 0,
      saturatedFat: row?.saturatedFat ?? 0,
    };
    // Add recipe-based logs (per-serving nutrition × servings logged).
    const recipeLogs = db.getAllSync(
      `SELECT recipeLocalId, servingQty FROM food_logs
       WHERE date = ? AND deleted = 0 AND recipeLocalId IS NOT NULL`,
      [date]
    ) as any[];
    if (recipeLogs.length) {
      const nutri = this.getRecipeNutritionMap();
      for (const r of recipeLogs) {
        const n = nutri.get(r.recipeLocalId);
        if (!n) continue;
        totals.calories += n.calories * r.servingQty;
        totals.protein += n.protein * r.servingQty;
        totals.carbs += n.carbs * r.servingQty;
        totals.fat += n.fat * r.servingQty;
        totals.fiber += n.fiber * r.servingQty;
        totals.sugar += n.sugar * r.servingQty;
        totals.sodium += n.sodium * r.servingQty;
        totals.saturatedFat += n.saturatedFat * r.servingQty;
      }
    }
    return totals;
  }

  /** Per-serving nutrition for every recipe, in one query. Deleted ones count too: past days still use them. */
  getRecipeNutritionMap(): Map<string, DayNutrients> {
    const rows = db.getAllSync(
      `SELECT r.localId AS rid, r.servings AS servings,
              COALESCE(SUM(fi.calories * ri.quantity), 0) AS cal,
              COALESCE(SUM(fi.protein  * ri.quantity), 0) AS p,
              COALESCE(SUM(fi.carbs    * ri.quantity), 0) AS c,
              COALESCE(SUM(fi.fat      * ri.quantity), 0) AS f,
              COALESCE(SUM(fi.fiber    * ri.quantity), 0) AS fib,
              COALESCE(SUM(fi.sugar    * ri.quantity), 0) AS sug,
              COALESCE(SUM(fi.sodium   * ri.quantity), 0) AS sod,
              COALESCE(SUM(fi.saturatedFat * ri.quantity), 0) AS satf
       FROM recipes r
       LEFT JOIN recipe_ingredients ri ON ri.recipeLocalId = r.localId
       LEFT JOIN food_items fi ON ri.foodItemLocalId = fi.localId
       GROUP BY r.localId`
    ) as any[];
    const map = new Map<string, DayNutrients>();
    for (const row of rows) {
      const s = row.servings || 1;
      map.set(row.rid, {
        calories: row.cal / s, protein: row.p / s, carbs: row.c / s, fat: row.f / s,
        fiber: row.fib / s, sugar: row.sug / s, sodium: row.sod / s, saturatedFat: row.satf / s,
      });
    }
    return map;
  }

  /**
   * Aggregate a recipe's full nutrition **per serving** from its ingredients:
   * core extras (fiber/sugar/sodium/sat-fat) + extended nutriments (grams) summed
   * × ingredient quantity ÷ servings, plus the union of ingredient allergens/additives.
   * Lets a recipe render in the rich `FoodQuantitySheet` like any scanned food.
   */
  getRecipeBreakdown(recipeLocalId: string): {
    core: { fiber: number | null; sugar: number | null; sodium: number | null; saturatedFat: number | null };
    details: FoodDetails | null;
  } | null {
    const recipe = db.getFirstSync(
      `SELECT servings FROM recipes WHERE localId = ?`, [recipeLocalId]
    ) as any;
    if (!recipe) return null;
    const servings = recipe.servings || 1;
    const rows = db.getAllSync(
      `SELECT ri.quantity AS qty, fi.name AS name, fi.fiber, fi.sugar, fi.sodium, fi.saturatedFat, fi.detailsJson
       FROM recipe_ingredients ri
       JOIN food_items fi ON ri.foodItemLocalId = fi.localId
       WHERE ri.recipeLocalId = ?`,
      [recipeLocalId]
    ) as any[];
    // Human-readable ingredient list (shown in the sheet's "Ingredients" section).
    const ingredientsText = rows.length
      ? rows.map((r) => `${r.name}${r.qty && r.qty !== 1 ? ` ×${+r.qty.toFixed(2)}` : ''}`).join(', ')
      : null;

    const acc = { fiber: 0, sugar: 0, sodium: 0, saturatedFat: 0 };
    const has = { fiber: false, sugar: false, sodium: false, saturatedFat: false };
    const nutriSum = new Map<string, number>();
    const allergens = new Set<string>();
    const additives = new Set<string>();

    for (const r of rows) {
      const q = r.qty || 0;
      (['fiber', 'sugar', 'sodium', 'saturatedFat'] as const).forEach((k) => {
        if (r[k] != null) { acc[k] += r[k] * q; has[k] = true; }
      });
      const d = parseDetails(r.detailsJson);
      d?.nutriments?.forEach((n) => nutriSum.set(n.key, (nutriSum.get(n.key) ?? 0) + n.value * q));
      d?.allergens?.forEach((a) => allergens.add(a));
      d?.additives?.forEach((a) => additives.add(a));
    }

    const perServing = (v: number) => v / servings;
    const nutriments = [...nutriSum].map(([key, value]) => ({ key, value: perServing(value) }));
    const details: FoodDetails = {
      nutriments,
      nutriScore: null, novaGroup: null, ecoScore: null, nutrientLevels: null, ingredientsText,
      allergens: allergens.size ? [...allergens] : null,
      additives: additives.size ? [...additives] : null,
      labels: null, // diet labels need AND across ingredients — omit to avoid false positives
    };
    return {
      core: {
        fiber: has.fiber ? perServing(acc.fiber) : null,
        sugar: has.sugar ? perServing(acc.sugar) : null,
        sodium: has.sodium ? perServing(acc.sodium) : null,
        saturatedFat: has.saturatedFat ? perServing(acc.saturatedFat) : null,
      },
      details: nutriments.length || details.allergens || details.additives || ingredientsText ? details : null,
    };
  }

  // ── Recipes ─────────────────────────────────────────────────────────────────

  /** `withDeleted` is for anything already logged: a deleted recipe leaves the list, not your history. */
  getRecipes(withDeleted = false): Recipe[] {
    return this._loadRecipes(withDeleted ? '1 = 1' : 'deleted = 0', []);
  }

  /** Just these recipes, deleted ones and weighed batches included. */
  getRecipesById(ids: string[]): Map<string, Recipe> {
    const want = [...new Set(ids)];
    if (!want.length) return new Map();
    return new Map(this._loadRecipes(`localId IN (${want.map(() => '?').join(',')})`, want).map((r) => [r.id, r]));
  }

  private _loadRecipes(where: string, params: any[]): Recipe[] {
    const rows = db.getAllSync(`SELECT * FROM recipes WHERE ${where} ORDER BY name`, params) as any[];
    return rows.map((row) => {
      const ingRows = db.getAllSync(
        `SELECT ri.*, fi.localId AS fi_localId, fi.name AS fi_name,
                fi.servingSize AS fi_servingSize, fi.servingUnit AS fi_servingUnit, fi.servingText AS fi_servingText,
                fi.calories AS fi_calories, fi.protein AS fi_protein,
                fi.carbs AS fi_carbs, fi.fat AS fi_fat,
                fi.brand AS fi_brand, fi.barcode AS fi_barcode,
                fi.source AS fi_source, fi.isCustom AS fi_isCustom,
                fi.fiber AS fi_fiber, fi.sugar AS fi_sugar, fi.sodium AS fi_sodium,
                fi.saturatedFat AS fi_saturatedFat, fi.detailsJson AS fi_detailsJson,
                fi.updatedAt AS fi_updatedAt
         FROM recipe_ingredients ri
         JOIN food_items fi ON ri.foodItemLocalId = fi.localId
         WHERE ri.recipeLocalId = ? ORDER BY ri.rowid`,
        [row.localId]
      ) as any[];
      const ingredients: RecipeIngredient[] = ingRows.map((ir) => ({
        id: ir.localId,
        foodItem: mapFoodItem({ ...ir, localId: ir.fi_localId, name: ir.fi_name, servingSize: ir.fi_servingSize, servingUnit: ir.fi_servingUnit, servingText: ir.fi_servingText, detailsJson: ir.fi_detailsJson, calories: ir.fi_calories, protein: ir.fi_protein, carbs: ir.fi_carbs, fat: ir.fi_fat, brand: ir.fi_brand, barcode: ir.fi_barcode, source: ir.fi_source, isCustom: ir.fi_isCustom, fiber: ir.fi_fiber, sugar: ir.fi_sugar, sodium: ir.fi_sodium, saturatedFat: ir.fi_saturatedFat, updatedAt: ir.fi_updatedAt }),
        quantity: ir.quantity,
        whole: ir.whole == null ? null : !!ir.whole,
      }));
      const recipe = mapRecipe(row, ingredients);
      // Compute nutrition
      const total = ingredients.reduce(
        (acc, ing) => ({
          cal: acc.cal + ing.foodItem.calories * ing.quantity,
          p: acc.p + ing.foodItem.protein * ing.quantity,
          c: acc.c + ing.foodItem.carbs * ing.quantity,
          f: acc.f + ing.foodItem.fat * ing.quantity,
        }),
        { cal: 0, p: 0, c: 0, f: 0 }
      );
      const s = recipe.servings || 1;
      recipe.nutrition = {
        totalCalories: total.cal,
        totalProtein: total.p,
        totalCarbs: total.c,
        totalFat: total.f,
        perServingCalories: total.cal / s,
        perServingProtein: total.p / s,
        perServingCarbs: total.c / s,
        perServingFat: total.f / s,
      };
      return recipe;
    });
  }

  createRecipe(input: {
    name: string;
    description?: string | null;
    servings: number;
    servingWeightG?: number | null;
    ingredients: Array<{ foodItemLocalId: string; quantity: number; whole?: boolean | null }>;
  }): string {
    const localId = Crypto.randomUUID();
    db.runSync(
      `INSERT INTO recipes (localId, name, description, servings, servingWeightG, syncStatus, updatedAt)
       VALUES (?, ?, ?, ?, ?, 'pending', ?)`,
      [localId, input.name, input.description ?? null, input.servings, input.servingWeightG ?? null, new Date().toISOString()]
    );
    for (const ing of input.ingredients) {
      db.runSync(
        `INSERT INTO recipe_ingredients (localId, recipeLocalId, foodItemLocalId, quantity, whole)
         VALUES (?, ?, ?, ?, ?)`,
        [Crypto.randomUUID(), localId, ing.foodItemLocalId, ing.quantity, ing.whole == null ? null : ing.whole ? 1 : 0]
      );
    }
    return localId;
  }

  updateRecipe(localId: string, input: {
    name: string;
    description?: string | null;
    servings: number;
    servingWeightG?: number | null;
    ingredients: Array<{ foodItemLocalId: string; quantity: number; whole?: boolean | null }>;
  }): void {
    db.runSync(
      `UPDATE recipes SET name = ?, description = ?, servings = ?, servingWeightG = ?, syncStatus = 'pending', updatedAt = ? WHERE localId = ?`,
      [input.name, input.description ?? null, input.servings, input.servingWeightG ?? null, new Date().toISOString(), localId]
    );
    db.runSync(`DELETE FROM recipe_ingredients WHERE recipeLocalId = ?`, [localId]);
    for (const ing of input.ingredients) {
      db.runSync(
        `INSERT INTO recipe_ingredients (localId, recipeLocalId, foodItemLocalId, quantity, whole)
         VALUES (?, ?, ?, ?, ?)`,
        [Crypto.randomUUID(), localId, ing.foodItemLocalId, ing.quantity, ing.whole == null ? null : ing.whole ? 1 : 0]
      );
    }
  }

  // ── Weighed batches ─────────────────────────────────────────────────────────

  /** Keep one making of a recipe with what really went in. The recipe itself stays as it is.
   *  `weightG` is the finished pot, so a bowl can be weighed out of it later. Returns its id. */
  createBatch(recipe: Recipe, input: { date: string; servings: number; weightG?: number | null; ingredients: { foodItemLocalId: string; quantity: number }[] }): string {
    let id = '';
    db.withTransactionSync(() => {
      id = this.createRecipe({
        name: recipe.name, description: recipe.description, servings: input.servings,
        servingWeightG: input.weightG ? input.weightG / input.servings : null, ingredients: input.ingredients,
      });
      db.runSync(`UPDATE recipes SET deleted = 1, batchOf = ?, batchDate = ? WHERE localId = ?`, [recipe.batchOf ?? recipe.id, input.date, id]);
    });
    return id;
  }

  /** Batches of a recipe with something left in them, newest first. What's left comes from the log. */
  getLeftovers(recipeId: string, since: string): { recipe: Recipe; date: string; left: number }[] {
    const rows = db.getAllSync(
      `SELECT r.localId, r.batchDate, r.servings,
              (SELECT COALESCE(SUM(fl.servingQty), 0) FROM food_logs fl WHERE fl.recipeLocalId = r.localId AND fl.deleted = 0) AS eaten
       FROM recipes r WHERE r.batchOf = ? AND r.batchDate >= ? ORDER BY r.batchDate DESC, r.rowid DESC`,
      [recipeId, since]
    ) as { localId: string; batchDate: string; servings: number; eaten: number }[];
    const open = rows.filter((r) => r.servings - r.eaten > 0.05);
    const recipes = this.getRecipesById(open.map((r) => r.localId));
    return open.map((r) => ({ recipe: recipes.get(r.localId)!, date: r.batchDate, left: r.servings - r.eaten }));
  }

  /** The rest is gone: stop offering it. Anything logged from it stays. */
  finishBatch(id: string): void {
    db.runSync(`UPDATE recipes SET batchDate = NULL, syncStatus = 'pending', updatedAt = ? WHERE localId = ?`, [new Date().toISOString(), id]);
  }

  /** Weigh a batch after it was saved: what one serving of it weighs. */
  setBatchServingWeight(id: string, grams: number): void {
    db.runSync(`UPDATE recipes SET servingWeightG = ?, syncStatus = 'pending', updatedAt = ? WHERE localId = ?`, [grams, new Date().toISOString(), id]);
  }

  setIngredientWhole(ingredientId: string, whole: boolean): void {
    db.runSync(`UPDATE recipe_ingredients SET whole = ? WHERE localId = ?`, [whole ? 1 : 0, ingredientId]);
  }

  deleteRecipe(localId: string): void {
    db.runSync(
      `UPDATE recipes SET deleted = 1, syncStatus = 'pending', updatedAt = ? WHERE localId = ?`,
      [new Date().toISOString(), localId]
    );
  }

  upsertRecipeFromServer(recipe: Recipe): string {
    const existing = recipe.id
      ? (db.getFirstSync(`SELECT localId FROM recipes WHERE serverId = ?`, [recipe.id]) as any)
      : null;
    const localId = existing?.localId ?? Crypto.randomUUID();
    db.runSync(
      `INSERT OR REPLACE INTO recipes (localId, serverId, name, description, servings, syncStatus, updatedAt)
       VALUES (?, ?, ?, ?, ?, 'synced', ?)`,
      [localId, recipe.id, recipe.name, recipe.description ?? null, recipe.servings, recipe.updatedAt]
    );
    return localId;
  }

  // Upsert food items from a server sync response (bulk)
  upsertManyFoodItems(items: FoodItem[]): void {
    for (const item of items) {
      this.upsertFoodItem({
        ...item,
        serverId: item.id,
      });
    }
  }
}

export const foodRepo = new FoodRepo();
