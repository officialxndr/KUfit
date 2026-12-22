import { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, FlatList, Alert, Keyboard, BackHandler } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, Plus } from 'lucide-react-native';

import { BlockLoader } from '@/components/anim/BlockLoader';
import { ModalHeader } from '@/components/ModalHeader';
import { Hero, MacroRow, SearchField } from '@/components/mono';
import { StepperField } from '@/components/StepperField';
import { SwipeToDelete } from '@/components/SwipeToDelete';
import { FsText, Button, Row, SectionHeader } from '@/components/ui';
import { FormPage, NameInput, NumberRow } from '@/components/ui/form';
import { FoodQuantitySheet, type SheetFood } from '@/components/FoodQuantitySheet';
import { foodRepo } from '@/lib/repositories/FoodRepo';
import { searchFood, ensureFoodItem, fromLocal, withServing, type FoodCandidate } from '@/lib/foodSearch';
import { todayLocal } from '@/lib/date';
import { colors, PAGE_PADDING, space, themedStyles, pageGlow } from '@/theme/tokens';
import type { FoodItem } from '@/types';

interface Ingredient {
  foodItem: FoodItem;
  quantity: number;
  whole?: boolean | null;
}

/** The stored `quantity` is a servings multiplier; show the resolved amount in the food's own unit. */
const fmtAmount = (i: Ingredient) => {
  const n = Math.round(i.quantity * i.foodItem.servingSize * 10) / 10;
  const unit = i.foodItem.servingUnit;
  const plural = unit === 'serving' && n !== 1 ? 's' : ''; // only 'serving' pluralizes cleanly
  return `${Number.isInteger(n) ? n : n.toFixed(1)} ${unit}${plural}`;
};

/** A saved FoodItem (an existing ingredient) → a search candidate, so the sheet takes one shape. */
const toCandidate = (fi: FoodItem): FoodCandidate => ({
  ...fi, localId: fi.id, barcode: fi.barcode ?? null, brand: fi.brand ?? null,
  fiber: fi.fiber ?? null, sugar: fi.sugar ?? null, sodium: fi.sodium ?? null,
  saturatedFat: fi.saturatedFat ?? null, isFavorite: fi.isFavorite ?? false, details: fi.details ?? null,
});

/** Candidate (local OR Open Food Facts) → the sheet's food shape; drop last-logged prefill so a
 *  recipe ingredient opens at its set quantity, not the food's last-logged amount. */
const toSheetFood = (c: FoodCandidate): SheetFood => ({
  name: c.name, brand: c.brand, servingSize: c.servingSize, servingUnit: c.servingUnit,
  servingText: c.servingText, calories: c.calories, protein: c.protein, carbs: c.carbs, fat: c.fat,
  fiber: c.fiber, sugar: c.sugar, sodium: c.sodium, saturatedFat: c.saturatedFat, details: c.details,
  lastAmount: null, lastUnit: null,
});

export default function NewRecipe() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editing = !!id;
  const [name, setName] = useState('');
  const [servings, setServings] = useState(1);
  const [servingWeight, setServingWeight] = useState(''); // grams per serving (optional)
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [query, setQuery] = useState('');

  // Load the recipe when editing.
  useEffect(() => {
    if (!id) return;
    const r = foodRepo.getRecipes().find((x) => x.id === id);
    if (r) {
      setName(r.name);
      setServings(r.servings || 1);
      setServingWeight(r.servingWeightG != null ? String(r.servingWeightG) : '');
      setIngredients(r.ingredients.map((ing) => ({ foodItem: ing.foodItem, quantity: ing.quantity, whole: ing.whole })));
    }
  }, [id]);

  const [searchOpen, setSearchOpen] = useState(false);

  // Ingredient search = the same local + Open Food Facts search as normal food logging (so you can
  // pull in e.g. "Great Value breadcrumbs"), debounced. <2 chars shows your recent foods.
  const [results, setResults] = useState<FoodCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const reqId = useRef(0);
  useEffect(() => {
    if (!searchOpen) return;
    const ql = query.trim();
    if (ql.length < 2) {
      setResults(foodRepo.getRecentFoodItems(10).map(toCandidate));
      setLoading(false);
      return;
    }
    setLoading(true);
    const my = ++reqId.current;
    const t = setTimeout(async () => {
      try {
        const page = await searchFood(query, 1);
        if (my === reqId.current) setResults(page.items);
      } catch { if (my === reqId.current) setResults([]); }
      finally { if (my === reqId.current) setLoading(false); }
    }, 350);
    return () => clearTimeout(t);
  }, [query, searchOpen]);

  // Adding/editing an ingredient opens the same quantity sheet as food logging, so the amount can be
  // grams / oz / servings / portions (or the Bluetooth scale) — not just whole servings. The sheet
  // returns a servings multiplier, stored as `quantity`; nutrition scales by it directly.
  const [sheet, setSheet] = useState<FoodCandidate | null>(null);
  // Match a candidate to an already-added ingredient by local id or barcode (OFF picks share barcodes).
  const matchIngredient = (c: FoodCandidate) =>
    ingredients.find((i) => (!!c.localId && i.foodItem.id === c.localId) || (c.barcode != null && i.foodItem.barcode === c.barcode));
  const sheetExisting = sheet ? !!matchIngredient(sheet) : false;
  const sheetQty = sheet ? matchIngredient(sheet)?.quantity : undefined;

  // Open the quantity sheet over the search overlay; drop the keyboard so it doesn't fight the sheet.
  // The overlay stays up underneath, so after adding one you can keep searching for the next.
  const openSheet = (c: FoodCandidate) => {
    Keyboard.dismiss();
    const saved = !c.localId && c.barcode ? foodRepo.getFoodItemByBarcode(c.barcode) : null;
    const food = saved ? fromLocal(saved) : c;
    setSheet(food);
    // Fill in cookies, slices or cans when they turn up, if this food is still open.
    withServing(food).then((full) => { if (full) setSheet((cur) => (cur === food && !(cur.localId && !full.localId) ? full : cur)); });
  };
  const closeSearch = () => { setSearchOpen(false); setQuery(''); };

  // Android: while the search overlay is open, hardware Back should close it — not pop the whole
  // editor and discard the draft (the overlay is a plain View, so unlike a Modal it doesn't intercept
  // back on its own). No-op on iOS (no hardware back button).
  useEffect(() => {
    if (!searchOpen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { closeSearch(); return true; });
    return () => sub.remove();
  }, [searchOpen]);

  const applyQty = (qty: number) => {
    if (!sheet) return;
    // Persist an OFF pick as a FoodItem now (idempotent for locals) so the ingredient has a real id.
    const id = ensureFoodItem(sheet);
    const fi = foodRepo.getFoodItemById(id);
    if (!fi) return;
    // Backfill the picked candidate's localId so re-tapping the same (barcode-less) result edits the
    // ingredient in place rather than creating a duplicate food + row.
    if (!sheet.localId) setResults((rs) => rs.map((r) => (r === sheet ? { ...r, localId: id } : r)));
    setIngredients((list) => (
      list.some((i) => i.foodItem.id === fi.id)
        ? list.map((i) => (i.foodItem.id === fi.id ? { ...i, quantity: qty } : i))
        : [...list, { foodItem: fi, quantity: qty }]
    ));
    setSheet(null);
  };
  const remove = (id: string) => setIngredients((list) => list.filter((i) => i.foodItem.id !== id));

  const total = ingredients.reduce(
    (acc, i) => ({
      cal: acc.cal + i.foodItem.calories * i.quantity,
      p: acc.p + i.foodItem.protein * i.quantity,
      c: acc.c + i.foodItem.carbs * i.quantity,
      f: acc.f + i.foodItem.fat * i.quantity,
    }),
    { cal: 0, p: 0, c: 0, f: 0 }
  );
  const s = servings || 1;

  const save = () => {
    if (!name.trim()) return Alert.alert('Name it first', 'Then you can save it.');
    if (ingredients.length === 0) return Alert.alert('Nothing in it yet', 'Add at least one ingredient.');
    const weightG = Number(servingWeight);
    const payload = {
      name: name.trim(),
      servings: s,
      servingWeightG: servingWeight.trim() && weightG > 0 ? weightG : null,
      ingredients: ingredients.map((i) => ({ foodItemLocalId: i.foodItem.id, quantity: i.quantity, whole: i.whole })),
    };
    if (editing && id) foodRepo.updateRecipe(id, payload);
    else foodRepo.createRecipe(payload);
    router.back();
  };

  const weightG = Number(servingWeight);
  return (
    <View style={styles.screen}>
      {searchOpen ? (
        <>
          {/* The search box stays pinned above the list, so the keyboard never covers it. */}
          <ModalHeader title="Add ingredients" back onClose={closeSearch} right={<Button small title="Done" onPress={closeSearch} />} />
          <View style={[styles.wide, { paddingBottom: space[2] }]}>
            <SearchField value={query} onChangeText={setQuery} placeholder="Search foods" autoFocus />
          </View>
          <FlatList
            data={results}
            keyExtractor={(c, idx) => (c.localId ?? c.barcode ?? c.name) + idx}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[styles.wide, { paddingBottom: 200 }]}
            renderItem={({ item: c, index }) => {
              const inRecipe = !!matchIngredient(c);
              return (
                <Row
                  first={index === 0}
                  title={c.name}
                  sub={[c.brand, `${c.servingSize} ${c.servingUnit}`, inRecipe && 'already in'].filter(Boolean).join(', ')}
                  value={String(Math.round(c.calories))}
                  onPress={() => openSheet(c)}
                  right={inRecipe ? <Check color={colors.primary} size={20} /> : <Plus color={colors.primary} size={20} />}
                />
              );
            }}
            ListHeaderComponent={loading ? <BlockLoader size={48} style={{ marginVertical: space[4], alignSelf: 'center' }} /> : null}
            ListEmptyComponent={loading ? null : (
              <FsText variant="body" style={{ color: colors.muted, marginTop: space[3] }}>
                {query.trim().length >= 2 ? 'No matches. Try fewer words.' : 'Search for anything. Foods you’ve logged show up here.'}
              </FsText>
            )}
            ListFooterComponent={results.length > 0 ? <FsText variant="caption" style={{ textAlign: 'center', marginTop: space[4] }}>Food data from Open Food Facts (ODbL)</FsText> : null}
          />
        </>
      ) : (
        <FormPage title={editing ? 'Edit recipe' : 'New recipe'} onClose={() => router.back()} right={<Button small title="Save" onPress={save} />}>
          <NameInput value={name} onChangeText={setName} placeholder="Name it" />
          {ingredients.length > 0 && (
            <>
              <Hero value={total.cal / s} caption="calories a serving" />
              <MacroRow items={[{ label: 'Protein', value: total.p / s }, { label: 'Carbs', value: total.c / s }, { label: 'Fat', value: total.f / s }]} />
            </>
          )}
          <Row first title="Servings it makes" right={<StepperField value={servings} min={1} max={100} onCommit={setServings} />} />
          <NumberRow
            label="Weight of one serving"
            note={weightG > 0 ? `${Math.round(weightG * s)} g in total` : 'Optional, to log it by weight'}
            value={servingWeight}
            onChangeText={(t) => setServingWeight(t.replace(',', '.').replace(/[^0-9.]/g, ''))}
            unit="g"
          />
          <View style={{ marginTop: space[6] }}>
            <SectionHeader title="Ingredients" action={ingredients.length > 0 ? <Button small variant="soft" icon={Plus} title="Add" onPress={() => setSearchOpen(true)} /> : undefined} />
            {ingredients.length === 0 && <Button title="Add ingredients" icon={Plus} variant="soft" onPress={() => setSearchOpen(true)} />}
            {ingredients.map((i, idx) => (
              <SwipeToDelete key={i.foodItem.id} marginBottom={0} onDelete={() => remove(i.foodItem.id)} confirmTitle="Take it out?" confirmMessage={`“${i.foodItem.name}” will be removed from this recipe.`}>
                <View>
                  <Row first={idx === 0} title={i.foodItem.name} sub={fmtAmount(i)} value={String(Math.round(i.foodItem.calories * i.quantity))} onPress={() => setSheet(toCandidate(i.foodItem))} />
                </View>
              </SwipeToDelete>
            ))}
            {ingredients.length > 0 && <FsText variant="caption" style={{ marginTop: space[2] }}>Tap one to change the amount, swipe left to remove it.</FsText>}
          </View>
        </FormPage>
      )}

      {/* Same quantity sheet as food logging (grams / oz / servings / portions / scale), for recipes. */}
      <FoodQuantitySheet
        food={sheet ? toSheetFood(sheet) : null}
        date={todayLocal()}
        hideDayContext
        initialServings={sheetQty ?? 1}
        submitLabel={sheetExisting ? 'Save' : 'Add to recipe'}
        onSubmit={(servings) => applyQty(servings)}
        onClose={() => setSheet(null)}
        onDelete={sheetExisting ? () => { const m = matchIngredient(sheet!); if (m) remove(m.foodItem.id); setSheet(null); } : undefined}
      />
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, ...pageGlow() },
  wide: { paddingHorizontal: PAGE_PADDING, width: '100%', maxWidth: 720, alignSelf: 'center' },
}));
