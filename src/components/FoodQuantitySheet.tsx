import { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, ScrollView } from 'react-native';
import { Star, Scale as ScaleIcon } from 'lucide-react-native';

import { BottomSheet, SheetScroll } from '@/components/BottomSheet';
import { Button, Chip, FsText, IconButton } from '@/components/ui';
import { TextInput } from '@/components/ui/Text';
import { FoodBadgeRow, FoodDetailSections } from '@/components/FoodDetails';
import { ScaleWeighBar } from '@/components/ScaleWeighBar';
import { useScale } from '@/lib/scales/useScale';
import type { ScaleDisplayUnit } from '@/lib/scales/types';
import { foodRepo } from '@/lib/repositories/FoodRepo';
import { resolveTargets } from '@/lib/targets';
import { useSettingsStore } from '@/stores/settingsStore';
import { colors, space, themedStyles } from '@/theme/tokens';
import type { FoodDetails } from '@/types';

/** Minimal nutrition shape the sheet needs — satisfied by FoodCandidate, FoodItem, or a recipe serving. */
export interface SheetFood {
  name: string;
  brand?: string | null;
  servingSize: number;
  servingUnit: string;
  /** Household serving descriptor, e.g. "2 cookies" — shown alongside the gram serving. */
  servingText?: string | null;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number | null;
  sugar?: number | null;
  sodium?: number | null;
  saturatedFat?: number | null;
  details?: FoodDetails | null;
  /** Last amount + unit this item was logged at — prefills the quantity field (add mode only). */
  lastAmount?: number | null;
  lastUnit?: string | null;
}

// Conversions to a canonical base (grams for mass, ml for volume).
const UNIT_TO_CANONICAL: Record<string, number> = {
  g: 1, kg: 1000, oz: 28.3495, lb: 453.592,
  ml: 1, l: 1000, tsp: 4.92892, tbsp: 14.7868, cup: 236.588, 'fl oz': 29.5735,
};
const MASS_UNITS = ['g', 'kg', 'oz', 'lb'];
const VOLUME_UNITS = ['ml', 'l', 'tsp', 'tbsp', 'cup', 'fl oz'];

// Selected food unit → the scale's display unit, so its LCD follows the picker (g→g, oz→oz).
// Units the scale can't show (serving/tsp/tbsp/cup/kg/lb/l) fall back to grams.
const SCALE_DISPLAY_UNIT: Record<string, ScaleDisplayUnit> = { g: 'g', oz: 'oz', ml: 'ml', 'fl oz': 'floz' };
// Reverse: the scale's reported display unit → the app's food unit (so a physical unit change on the
// scale updates the picker). lb:oz / unknown have no clean app unit and are ignored.
const APP_UNIT_FROM_SCALE: Record<string, string> = { g: 'g', oz: 'oz', ml: 'ml', 'ml (milk)': 'ml', 'fl oz': 'fl oz' };

/** Units offered for a food, based on whether its serving is a mass or volume. */
function unitsFor(servingUnit: string | undefined): string[] {
  const u = (servingUnit ?? '').toLowerCase();
  if (MASS_UNITS.includes(u)) return ['serving', 'g', 'oz'];
  if (VOLUME_UNITS.includes(u)) return ['serving', 'ml', 'tsp', 'tbsp', 'cup', 'fl oz'];
  return ['serving'];
}

/** Convert an amount (in `unit`) to a servings multiplier for the given food. */
function amountToServings(food: SheetFood, amt: number, unit: string): number {
  if (unit === 'serving') return amt;
  const baseCanon = food.servingSize * (UNIT_TO_CANONICAL[(food.servingUnit ?? '').toLowerCase()] ?? 1);
  const unitCanon = UNIT_TO_CANONICAL[unit] ?? 1;
  return baseCanon > 0 ? (amt * unitCanon) / baseCanon : amt;
}
function servingsToAmount(food: SheetFood, servings: number, unit: string): number {
  if (unit === 'serving') return servings;
  const baseCanon = food.servingSize * (UNIT_TO_CANONICAL[(food.servingUnit ?? '').toLowerCase()] ?? 1);
  const unitCanon = UNIT_TO_CANONICAL[unit] ?? 1;
  return unitCanon > 0 ? (servings * baseCanon) / unitCanon : servings;
}

interface Props {
  /** The food to log/edit; `null` keeps the sheet closed. */
  food: SheetFood | null;
  /** Day the log belongs to — drives the "after" projection against day totals. */
  date: string;
  /** Servings the sheet opens at (defaults to 1). */
  initialServings?: number;
  /** Servings of this item already counted in the day's totals (edit mode) so the
   *  projection replaces rather than stacks on the existing entry. */
  baselineQty?: number;
  /** Primary action label (e.g. "Add" / "Save"). */
  submitLabel?: string;
  /** `servings` is the canonical multiplier; `entry` is the raw amount + unit the
   *  user typed (so callers can remember it for next time). */
  onSubmit: (servings: number, entry: { amount: number; unit: string }) => void;
  onClose: () => void;
  /** When provided, a Delete button appears alongside Cancel. */
  onDelete?: () => void;
  /** When provided, a favorite star toggle appears next to the name. */
  favorite?: { active: boolean; onToggle: () => void };
  /** Recipe context: hide the day's progress bars (an ingredient has no "day"). */
  hideDayContext?: boolean;
}

/**
 * Bottom-sheet quantity editor with a live nutrition + day-progress summary.
 * Shared by the add-food flow (mode add) and the Today log editor (mode edit,
 * via `baselineQty` + `onDelete`).
 */
export function FoodQuantitySheet({
  food, date, initialServings = 1, baselineQty = 0, submitLabel = 'Add', onSubmit, onClose, onDelete, favorite,
  hideDayContext = false,
}: Props) {
  const profile = useSettingsStore((s) => s.profile);
  const [amount, setAmount] = useState(String(initialServings));
  const [unit, setUnit] = useState('serving');
  const amountNum = Number(amount.replace(',', '.')) || 0;

  // Live weighing (Bluetooth scale): while on, the scale's grams drive the amount field,
  // so the macro + day-projection display below updates as you add/remove food. `sim`
  // runs the simulator (no hardware / works in Expo Go).
  const [weighing, setWeighing] = useState(false);
  const [sim, setSim] = useState(false);
  const scale = useScale({ simulate: sim });

  const scrollRef = useRef<ScrollView>(null);
  // Callers may rebuild the food object on every render, so go by what it is, not by reference.
  const foodKey = food ? `${food.name}|${food.brand}|${food.servingSize}${food.servingUnit}` : null;

  // Reset whenever a new food is selected. In add mode (no baseline),
  // prefill the last amount + unit this item was logged at, if we have one and it's
  // valid for this food; otherwise fall back to the default serving entry.
  useEffect(() => {
    if (food) {
      const validUnits = unitsFor(food.servingUnit);
      const remembered = baselineQty === 0 && food.lastAmount != null && food.lastUnit && validUnits.includes(food.lastUnit);
      if (remembered) {
        setAmount(String(food.lastAmount));
        setUnit(food.lastUnit!);
      } else {
        setAmount(String(initialServings));
        setUnit('serving');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foodKey, initialServings, baselineQty]);

  // Don't carry weigh mode across foods (or into a closed sheet).
  useEffect(() => { setWeighing(false); setSim(false); }, [foodKey]);

  // Connect/disconnect the scale with weigh mode (restart when toggling the simulator).
  useEffect(() => {
    if (!weighing) return;
    scale.start();
    return () => scale.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weighing, sim]);

  // Reflect the scale's *physical* display unit into the app picker: switching g↔oz on the scale
  // itself updates the selected unit here (and the first reading adopts whatever the scale is set to).
  // Keyed on the unit *value*, so it fires only on an actual change — not every reading — leaving the
  // user free to pick a different app unit (e.g. servings) the scale can't show. Picker→scale is driven
  // from `selectUnit` instead, so the two directions don't fight. Ignored if invalid for this food.
  useEffect(() => {
    if (!weighing || !food) return;
    const mapped = APP_UNIT_FROM_SCALE[scale.reading?.displayUnit ?? ''];
    if (mapped && mapped !== unit && unitsFor(food.servingUnit).includes(mapped)) setUnit(mapped);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weighing, scale.reading?.displayUnit]);

  // Live grams drive the amount field, shown in the currently-selected unit. Macros resolve the
  // amount back to grams (the unit factor cancels), so they stay correct regardless of display unit.
  useEffect(() => {
    if (!weighing || !scale.reading || !food) return;
    const g = scale.reading.grams;
    if (unit === 'serving') { setAmount(String(Math.round(amountToServings(food, g, 'g') * 100) / 100)); return; }
    const canon = UNIT_TO_CANONICAL[unit];
    setAmount(String(canon ? Math.round((g / canon) * 100) / 100 : g));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weighing, scale.reading, unit]);

  const selectUnit = (u: string) => {
    if (!food || u === unit) return;
    // Keep the same physical quantity when switching units.
    const servings = amountToServings(food, amountNum, unit);
    setAmount(String(Math.round(servingsToAmount(food, servings, u) * 100) / 100));
    setUnit(u);
    // Other direction of the sync: pushing the picker's choice onto the scale's display (g↔oz).
    if (weighing && scale.status === 'connected' && SCALE_DISPLAY_UNIT[u]) scale.setUnit(SCALE_DISPLAY_UNIT[u]);
  };

  const submit = () => {
    if (!food) return;
    const qty = amountToServings(food, amountNum, unit);
    if (!qty || qty <= 0) return;
    onSubmit(qty, { amount: amountNum, unit });
  };

  const lastFood = useRef<SheetFood | null>(null);
  if (food) lastFood.current = food;
  const shown = food ?? lastFood.current;

  return (
    <BottomSheet visible={!!food} onClose={onClose}>
      {shown && (() => {
        const units = unitsFor(shown.servingUnit);
        const qty = amountToServings(shown, amountNum, unit);
        const add = { cal: shown.calories * qty, p: shown.protein * qty, c: shown.carbs * qty, f: shown.fat * qty };
        const targets = resolveTargets(profile);
        const totals = foodRepo.getDayTotals(date);
        // Strip the existing entry's contribution so edits replace it.
        const base = {
          cal: totals.calories - shown.calories * baselineQty,
          p: totals.protein - shown.protein * baselineQty,
          c: totals.carbs - shown.carbs * baselineQty,
          f: totals.fat - shown.fat * baselineQty,
        };
        const goal = hideDayContext ? 0 : targets.calorieTarget ?? 0;
        const left = Math.round(goal - base.cal - add.cal);
        return (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[3] }}>
              <View style={{ flex: 1 }}>
                <FsText variant="h1" numberOfLines={2}>{shown.name}</FsText>
                <FsText variant="caption">
                  {[shown.brand, `${shown.servingSize} ${shown.servingUnit}${shown.servingText ? ` (${shown.servingText})` : ''} is ${Math.round(shown.calories)} calories`].filter(Boolean).join(', ')}
                </FsText>
              </View>
              {favorite && (
                <Pressable onPress={favorite.onToggle} hitSlop={12} accessibilityRole="button" accessibilityLabel={favorite.active ? 'Remove from favorites' : 'Add to favorites'} style={{ paddingTop: 4 }}>
                  <Star color={favorite.active ? colors.primary : colors.muted} size={22} strokeWidth={1.8} fill={favorite.active ? colors.primary : 'transparent'} />
                </Pressable>
              )}
            </View>

            <SheetScroll
              ref={scrollRef}
              style={{ flexShrink: 1 }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingTop: space[2], paddingBottom: space[2] }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                <TextInput
                  value={amount}
                  onChangeText={setAmount}
                  keyboardType="decimal-pad"
                  style={styles.amount}
                  selectTextOnFocus
                  maxLength={7}
                  accessibilityLabel="Amount"
                  onFocus={() => requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: 0, animated: true }))}
                />
                {units.includes('g') && (
                  <IconButton icon={ScaleIcon} size={48} tone={weighing ? 'accent' : 'soft'} label="Weigh it on a Bluetooth scale" onPress={() => setWeighing((w) => !w)} style={!weighing && { backgroundColor: colors.surfaceHigh }} />
                )}
              </View>
              <View style={styles.wrap}>
                {units.map((u) => <Chip key={u} label={u === 'serving' ? (amountNum === 1 ? 'serving' : 'servings') : u} selected={u === unit} onPress={() => selectUnit(u)} />)}
              </View>
              {/* USDA household sizes. Tap to fill in the grams. */}
              {!!shown.details?.portions?.length && units.includes('g') && (
                <View style={[styles.wrap, { marginTop: space[2] }]}>
                  {shown.details.portions.map((p) => (
                    <Chip
                      key={p.label}
                      label={`${p.label}, ${p.grams} g`}
                      selected={unit === 'g' && amountNum === p.grams}
                      onPress={() => { setUnit('g'); setAmount(String(p.grams)); }}
                    />
                  ))}
                </View>
              )}

              {/* Live weigh bar: the scale's grams drive the amount above. */}
              {weighing && <ScaleWeighBar scale={scale} onSimulate={() => setSim(true)} onClose={() => { setWeighing(false); setSim(false); }} />}

              <View style={{ marginTop: space[5] }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                  <FsText variant="display">{Math.round(add.cal)}</FsText>
                  <FsText variant="body" style={{ color: colors.muted, flex: 1 }}>calories</FsText>
                  {goal > 0 && <FsText variant="body">{left >= 0 ? `${left} left after this` : `${-left} over after this`}</FsText>}
                </View>
                {goal > 0 && <DayBar before={base.cal} add={add.cal} goal={goal} height={14} />}
                <View style={{ flexDirection: 'row', gap: 14, marginTop: space[4] }}>
                  {([['Protein', add.p, base.p, targets.proteinTarget], ['Carbs', add.c, base.c, targets.carbsTarget], ['Fat', add.f, base.f, targets.fatTarget]] as const).map(([label, v, before, target]) => (
                    <View key={label} style={{ flex: 1 }}>
                      <FsText variant="caption">{label}</FsText>
                      <FsText variant="h2" style={{ marginBottom: 6 }}>{Math.round(v)} g</FsText>
                      {!hideDayContext && !!target && <DayBar before={before} add={v} goal={target} />}
                    </View>
                  ))}
                </View>
                {goal > 0 && <FsText variant="caption" style={{ marginTop: space[2] }}>Blue is this food, on top of what you’ve already eaten.</FsText>}
              </View>

              <View style={{ marginTop: space[5] }}>
                <FoodBadgeRow details={shown.details} />
                <FoodDetailSections
                  core={{ fiber: shown.fiber, sugar: shown.sugar, saturatedFat: shown.saturatedFat, sodium: shown.sodium }}
                  details={shown.details}
                  qty={qty}
                />
              </View>
            </SheetScroll>

            <View style={{ flexDirection: 'row', gap: space[2], paddingTop: space[3] }}>
              {onDelete && <Button title="Delete" variant="soft" textColor={colors.danger} onPress={onDelete} />}
              <Button title={submitLabel} onPress={submit} disabled={!(qty > 0)} style={{ flex: 1 }} />
            </View>
          </>
        );
      })()}
    </BottomSheet>
  );
}

/** What you've had today, then what this adds, out of the day's target. */
function DayBar({ before, add, goal, height = 5 }: { before: number; add: number; goal: number; height?: number }) {
  const full = Math.max(goal, before + add, 1);
  return (
    <View style={{ height, borderRadius: height, overflow: 'hidden', flexDirection: 'row', gap: 2, backgroundColor: colors.border }}>
      {before > 0 && <View style={{ width: `${(before / full) * 100}%`, backgroundColor: colors.block3 }} />}
      {add > 0 && <View style={{ width: `${(add / full) * 100}%`, backgroundColor: colors.primary }} />}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  amount: { flex: 1, minWidth: 0, color: colors.text, fontSize: 84, letterSpacing: -2.5, paddingVertical: 0, paddingHorizontal: 0 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
}));
