import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, FlatList, Alert, Keyboard } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { X, ScanLine, Plus, Star, Pencil, Trash2 } from 'lucide-react-native';

import { FsText, Button, IconButton, Row as ListRow, Segmented } from '@/components/ui';
import { ModalHeader } from '@/components/ModalHeader';
import { SearchField } from '@/components/mono';
import { KebabMenu } from '@/components/KebabMenu';
import { Skeleton } from '@/components/anim/Skeleton';
import { FoodQuantitySheet, type SheetFood } from '@/components/FoodQuantitySheet';
import { searchFood, barcodeLookup, ensureFoodItem, fromLocal, withServing, type FoodCandidate } from '@/lib/foodSearch';
import { recipeServing } from '@/lib/recipeWeight';
import { foodRepo } from '@/lib/repositories/FoodRepo';
import { colors, PAGE_PADDING, space, themedStyles, pageGlow } from '@/theme/tokens';
import type { FoodItem, MealType, Recipe, SavedMeal } from '@/types';
import { todayLocal } from '@/lib/date';

type Tab = 'search' | 'recent' | 'favorites';
const TABS: { key: Tab; label: string }[] = [
  { key: 'search', label: 'Search' },
  { key: 'recent', label: 'Recent' },
  { key: 'favorites', label: 'Favorites' },
];

type Row = { kind: 'savedMeal'; meal: SavedMeal } | { kind: 'recipe'; recipe: Recipe } | { kind: 'food'; food: FoodCandidate };
type FavTarget = { kind: 'food'; candidate: FoodCandidate } | { kind: 'recipe'; recipe: Recipe };

/** Map a stored FoodItem to a search candidate (carries favorite + rich details). */
function toCandidate(fi: FoodItem): FoodCandidate {
  return {
    ...fi, localId: fi.id, barcode: fi.barcode ?? null, brand: fi.brand ?? null,
    fiber: fi.fiber ?? null, sugar: fi.sugar ?? null, sodium: fi.sodium ?? null,
    saturatedFat: fi.saturatedFat ?? null, isFavorite: fi.isFavorite ?? false, details: fi.details ?? null,
  };
}

/** Build a SheetFood for a recipe from its per-serving macros + aggregated ingredient breakdown. */
function recipeToSheetFood(r: Recipe): SheetFood | null {
  if (!r.nutrition) return null;
  const b = foodRepo.getRecipeBreakdown(r.id);
  const n = r.nutrition;
  return {
    name: r.name,
    brand: `Recipe for ${r.servings}`,
    ...recipeServing(r),
    calories: n.perServingCalories, protein: n.perServingProtein, carbs: n.perServingCarbs, fat: n.perServingFat,
    fiber: b?.core.fiber ?? null, sugar: b?.core.sugar ?? null, sodium: b?.core.sodium ?? null,
    saturatedFat: b?.core.saturatedFat ?? null, details: b?.details ?? null,
  };
}

export default function AddFoodModal() {
  const router = useRouter();
  const params = useLocalSearchParams<{ meal?: MealType; date?: string; scan?: string }>();
  const meal = (params.meal ?? 'SNACK') as MealType;
  const date = params.date ?? todayLocal();

  const [q, setQ] = useState('');
  const [tab, setTab] = useState<Tab>('search');
  const [foods, setFoods] = useState<FoodCandidate[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [savedMeals, setSavedMeals] = useState<SavedMeal[]>([]);
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [selected, setSelected] = useState<{ food: SheetFood; log: (qty: number, entry: { amount: number; unit: string }) => void; fav: FavTarget } | null>(null);
  const [favActive, setFavActive] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const allRecipes = useRef<Recipe[]>([]);
  useEffect(() => { allRecipes.current = foodRepo.getRecipes(); setRecipes(allRecipes.current); }, []);

  // Load results for the active tab + query.
  const load = useCallback(() => {
    if (debounce.current) clearTimeout(debounce.current);
    allRecipes.current = foodRepo.getRecipes(); // keep favorite flags fresh
    const ql = q.trim().toLowerCase();
    const matchRecipes = ql.length >= 2 ? allRecipes.current.filter((r) => r.name.toLowerCase().includes(ql)) : allRecipes.current;
    const allMeals = foodRepo.getSavedMeals();
    const matchMeals = ql.length >= 2 ? allMeals.filter((m) => m.name.toLowerCase().includes(ql)) : allMeals;

    if (tab === 'favorites') {
      setFoods(foodRepo.getFavoriteFoodItems().map(toCandidate));
      setRecipes(allRecipes.current.filter((r) => r.isFavorite));
      setSavedMeals([]);
      setLoading(false);
      return;
    }
    if (tab === 'recent') {
      setFoods(foodRepo.getRecentFoodItems(15).map(toCandidate));
      setRecipes(matchRecipes);
      setSavedMeals(matchMeals);
      setLoading(false);
      return;
    }
    // search
    setRecipes(matchRecipes);
    setSavedMeals(matchMeals);
    if (ql.length < 2) {
      setFoods(foodRepo.getRecentFoodItems(10).map(toCandidate));
      setLoading(false);
      return;
    }
    setLoading(true);
    debounce.current = setTimeout(async () => {
      setFoods((await searchFood(q, 1)).items);
      setLoading(false);
    }, 350);
  }, [q, tab]);

  useEffect(() => { load(); return () => { if (debounce.current) clearTimeout(debounce.current); }; }, [load]);
  // Refresh when returning from the saved-meal editor so renamed/edited meals update.
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const pickId = useRef(0);
  const rows: Row[] = useMemo(() => [
    ...savedMeals.map((m) => ({ kind: 'savedMeal' as const, meal: m })),
    ...recipes.map((r) => ({ kind: 'recipe' as const, recipe: r })),
    ...foods.map((f) => ({ kind: 'food' as const, food: f })),
  ], [savedMeals, recipes, foods]);

  /** Fan a saved meal out into individual logs for this day/meal, then close. */
  const addSavedMeal = (m: SavedMeal) => {
    foodRepo.addSavedMeal(m.id, date, meal);
    router.back();
  };
  const removeSavedMeal = (m: SavedMeal) =>
    Alert.alert('Delete saved meal?', `“${m.name}” will be removed. What you’ve logged stays.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { foodRepo.deleteSavedMeal(m.id); load(); } },
    ]);

  const pickFood = (picked: FoodCandidate, again = false) => {
    // A result you've saved before uses the saved copy: logs are counted in its serving size.
    const existing = picked.localId
      ? foodRepo.getFoodItemById(picked.localId)
      : picked.barcode ? foodRepo.getFoodItemByBarcode(picked.barcode) : null;
    const c = existing ? fromLocal(existing) : picked;
    if (!again) {
      Keyboard.dismiss();
      setFavActive(!!c.isFavorite);
      // Fill in cookies, slices or cans when they turn up, unless another food was opened meanwhile.
      const mine = ++pickId.current;
      withServing(c).then((full) => { if (full && mine === pickId.current) pickFood(full, true); });
    }
    const food: SheetFood = { ...c, lastAmount: existing?.lastAmount ?? null, lastUnit: existing?.lastUnit ?? null };
    setSelected({
      food,
      fav: { kind: 'food', candidate: c },
      log: (qty, entry) => {
        const id = ensureFoodItem(c);
        foodRepo.addLog({ date, meal, foodItemLocalId: id, servingQty: qty });
        foodRepo.setFoodItemLastEntry(id, entry.amount, entry.unit);
        router.back();
      },
    });
  };
  const pickRecipe = (r: Recipe) => {
    pickId.current++;
    const food = recipeToSheetFood(r);
    if (!food) return;
    Keyboard.dismiss();
    setFavActive(!!r.isFavorite);
    setSelected({ food, fav: { kind: 'recipe', recipe: r }, log: (qty) => { foodRepo.addLog({ date, meal, recipeLocalId: r.id, servingQty: qty }); router.back(); } });
  };
  // Star toggle in the sheet — persists + flips the local flag so the row/list stays in sync.
  const toggleSelectedFav = () => {
    if (!selected) return;
    if (selected.fav.kind === 'recipe') {
      foodRepo.toggleRecipeFavorite(selected.fav.recipe.id);
      selected.fav.recipe.isFavorite = !selected.fav.recipe.isFavorite;
    } else {
      const c = selected.fav.candidate;
      const id = c.localId ?? ensureFoodItem(c);
      c.localId = id;
      foodRepo.toggleFavorite(id);
      c.isFavorite = !c.isFavorite;
    }
    setFavActive((v) => !v);
    load();
  };
  const toggleFav = (c: FoodCandidate) => {
    if (!c.localId) return;
    foodRepo.toggleFavorite(c.localId);
    load();
  };

  const openScanner = async () => {
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) { Alert.alert('Camera needed', 'Allow the camera in your phone’s settings to scan barcodes.'); return; }
    }
    setScanning(true);
  };

  // Launched with ?scan=1 (Quick Actions FAB / Food search tab) → jump straight to the camera.
  useEffect(() => {
    if (params.scan === '1') openScanner();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onScanned = async (r: BarcodeScanningResult) => {
    setScanning(false);
    setLoading(true);
    const found = await barcodeLookup(r.data);
    setLoading(false);
    if (found) pickFood(found);
    else Alert.alert('Not found', 'That product isn’t in the database yet. Try its name, or add it as a new food.');
  };

  if (scanning) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128'] }}
          onBarcodeScanned={onScanned}
        />
        <SafeAreaView style={styles.scanOverlay} edges={['top']}>
          <IconButton icon={X} label="Close the camera" onPress={() => setScanning(false)} style={{ backgroundColor: 'rgba(0,0,0,0.55)' }} />
          <FsText variant="display" style={{ color: '#fff', marginTop: space[4] }}>Point it at a barcode</FsText>
        </SafeAreaView>
      </View>
    );
  }

  const empty = tab === 'favorites' ? 'Tap the star on a food to keep it here.' : q.trim().length < 2 ? 'Foods you’ve logged show up here.' : 'No matches. Try fewer words, or scan the barcode.';
  const wide = { width: '100%', maxWidth: 720, alignSelf: 'center' } as const;
  return (
    <View style={styles.screen}>
      <ModalHeader
        title={`Add to ${meal === 'SNACK' ? 'snacks' : meal.toLowerCase()}`}
        onClose={() => router.back()}
        right={<IconButton icon={ScanLine} label="Scan a barcode" tone="ink" size={44} onPress={openScanner} />}
      />
      <View style={[wide, { paddingHorizontal: PAGE_PADDING, gap: space[2], paddingTop: space[1], paddingBottom: space[2] }]}>
        <SearchField value={q} onChangeText={(t) => { setQ(t); if (tab !== 'search' && t.trim().length >= 2) setTab('search'); }} placeholder="Search foods and recipes" autoFocus />
        <Segmented options={TABS} value={tab} onChange={setTab} />
      </View>

      {loading && (
        <View style={[wide, { paddingHorizontal: PAGE_PADDING, paddingTop: space[3], gap: space[4] }]}>
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} style={{ gap: 6 }}>
              <Skeleton width="62%" height={15} />
              <Skeleton width="42%" height={11} />
            </View>
          ))}
        </View>
      )}

      <FlatList
        data={rows}
        keyExtractor={(item, i) => (item.kind === 'savedMeal' ? `m${item.meal.id}` : item.kind === 'recipe' ? `r${item.recipe.id}` : `f${item.food.localId ?? item.food.barcode ?? item.food.name}`) + i}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[wide, { paddingHorizontal: PAGE_PADDING, paddingBottom: 200 }]}
        ListEmptyComponent={loading ? null : <FsText variant="body" style={{ color: colors.muted, marginVertical: space[4] }}>{empty}</FsText>}
        ListFooterComponent={loading ? null : (
          <View style={{ paddingTop: space[4], gap: space[2] }}>
            <View style={{ flexDirection: 'row', gap: space[2] }}>
              <Button title="Quick add" variant="soft" small style={{ flex: 1 }} onPress={() => router.push({ pathname: '/quick-add', params: { meal, date } })} />
              <Button title="New food" variant="soft" small style={{ flex: 1 }} onPress={() => router.push({ pathname: '/custom-food', params: { meal, date } })} />
            </View>
            <Pressable onPress={() => WebBrowser.openBrowserAsync('https://world.openfoodfacts.org').catch(() => {})} hitSlop={6} style={{ paddingVertical: space[3], alignItems: 'center' }}>
              <FsText variant="caption">Food data from Open Food Facts (ODbL)</FsText>
            </Pressable>
          </View>
        )}
        renderItem={({ item, index }) => item.kind === 'savedMeal' ? (
          <ListRow
            first={index === 0}
            title={item.meal.name}
            sub={`Saved meal, ${item.meal.itemCount} ${item.meal.itemCount === 1 ? 'food' : 'foods'}`}
            value={String(Math.round(item.meal.calories))}
            onPress={() => addSavedMeal(item.meal)}
            right={
              <>
                <KebabMenu
                  size={18}
                  items={[
                    { icon: Pencil, label: 'Edit meal', onPress: () => router.push({ pathname: '/saved-meal', params: { id: item.meal.id } }) },
                    { icon: Trash2, label: 'Delete', danger: true, onPress: () => removeSavedMeal(item.meal) },
                  ]}
                />
                <Plus color={colors.primary} size={20} />
              </>
            }
          />
        ) : item.kind === 'recipe' ? (
          <ListRow
            first={index === 0}
            title={item.recipe.name}
            sub="Recipe, per serving"
            value={item.recipe.nutrition ? String(Math.round(item.recipe.nutrition.perServingCalories)) : null}
            onPress={() => pickRecipe(item.recipe)}
            right={<Plus color={colors.primary} size={20} />}
          />
        ) : (
          <ListRow
            first={index === 0}
            title={item.food.name}
            sub={[item.food.brand, `${item.food.servingSize} ${item.food.servingUnit}`, item.food.isCustom && 'yours'].filter(Boolean).join(', ')}
            value={String(Math.round(item.food.calories))}
            onPress={() => pickFood(item.food)}
            right={
              <>
                {item.food.localId && (
                  <Pressable onPress={() => toggleFav(item.food)} hitSlop={10} accessibilityRole="button" accessibilityLabel={item.food.isFavorite ? 'Remove from favorites' : 'Add to favorites'}>
                    <Star color={item.food.isFavorite ? colors.primary : colors.muted} size={18} strokeWidth={1.8} fill={item.food.isFavorite ? colors.primary : 'transparent'} />
                  </Pressable>
                )}
                <Plus color={colors.primary} size={20} />
              </>
            }
          />
        )}
      />

      {/* Quantity sheet + nutrition summary (shared with Today + recipes) */}
      <FoodQuantitySheet
        food={selected?.food ?? null}
        date={date}
        favorite={selected ? { active: favActive, onToggle: toggleSelectedFav } : undefined}
        onSubmit={(qty, entry) => selected?.log(qty, entry)}
        onClose={() => { pickId.current++; setSelected(null); }}
      />
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, ...pageGlow() },
  scanOverlay: { flex: 1, padding: PAGE_PADDING },
}));
