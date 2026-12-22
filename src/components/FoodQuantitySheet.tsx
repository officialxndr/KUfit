import { useEffect, useRef, useState } from 'react';
import { Keyboard, View, StyleSheet, Pressable, ScrollView } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { Check, Star, Scale as ScaleIcon } from 'lucide-react-native';

import { BottomSheet, SheetScroll } from '@/components/BottomSheet';
import { Button, FsText, IconButton } from '@/components/ui';
import { UnitDial } from '@/components/UnitDial';
import { Text, TextInput } from '@/components/ui/Text';
import { FoodBadgeRow, FoodDetailSections } from '@/components/FoodDetails';
import { ScaleWeighBar } from '@/components/ScaleWeighBar';
import { useScale } from '@/lib/scales/useScale';
import type { ScaleDisplayUnit } from '@/lib/scales/types';
import { fromServings, neatAmount, normalUnit, readCount, readMeasure, servingGrams, toServings, unitsFor, type FoodUnit, MASS } from '@/lib/foodUnits';
import { haptic } from '@/lib/haptics';
import { useMotion } from '@/lib/useMotion';
import { EASE } from '@/theme/motion';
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
  /** Worked-out weight of a serving, e.g. a recipe's ingredients added up. */
  estimatedGrams?: number | null;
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

// Selected food unit → the scale's display unit, so its LCD follows the picker (g→g, oz→oz).
// Units the scale can't show (serving/tsp/tbsp/cup/kg/lb/l) fall back to grams.
const SCALE_DISPLAY_UNIT: Record<string, ScaleDisplayUnit> = { g: 'g', oz: 'oz', ml: 'ml', 'fl oz': 'floz' };
// Reverse: the scale's reported display unit → the app's food unit (so a physical unit change on the
// scale updates the picker). lb:oz / unknown have no clean app unit and are ignored.
const APP_UNIT_FROM_SCALE: Record<string, string> = { g: 'g', oz: 'oz', ml: 'ml', 'ml (milk)': 'ml', 'fl oz': 'fl oz' };

/** The caption's serving: "34 g (3 cookies)", or "1 serving, about 240 g" when the weight is worked out. */
function servingLabel(food: SheetFood): string {
  const { grams, about } = servingGrams(food);
  const words = food.servingText?.replace(/\s*\(.*?\)/g, '').trim();
  const known = normalUnit(food.servingUnit) !== 'serving' && food.servingSize > 0;
  const size = known ? `${Math.round(food.servingSize * 10) / 10} ${food.servingUnit}` : `1 serving${about ? `, about ${neatAmount(grams, 'g')} g,` : `, ${neatAmount(grams, 'g')} g,`}`;
  return words && known && readCount(words)?.rest && !readMeasure(words) ? `${size} (${words})` : size;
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
  // The exact amount, kept apart from the rounded number on screen: rolling through every unit and
  // back must land on what you started with. It only changes when the number itself is edited.
  const [servings, setServings] = useState(initialServings);
  const touched = useRef(false);

  // Live weighing (Bluetooth scale): while on, the scale's grams drive the amount field,
  // so the macro + day-projection display below updates as you add/remove food. `sim`
  // runs the simulator (no hardware / works in Expo Go).
  const [weighing, setWeighing] = useState(false);
  const [sim, setSim] = useState(false);
  const scale = useScale({ simulate: sim });

  const scrollRef = useRef<ScrollView>(null);
  // Callers may rebuild the food object on every render, so go by what it is, not by reference.
  const foodKey = food ? `${food.name}|${food.brand}` : null;
  const basis = food ? `${foodKey}|${food.servingSize}${food.servingUnit}` : null;
  const prev = useRef<{ key: string | null; grams: number; servings: number }>({ key: null, grams: 1, servings: 1 });
  useEffect(() => { if (food) { prev.current.grams = servingGrams(food).grams; prev.current.servings = servings; } });

  const show = (qty: number, u: FoodUnit, serving: FoodUnit) => { setServings(qty); setUnit(u.key); setAmount(neatAmount(fromServings(qty, u, serving), u.key)); };

  // Start fresh whenever another food is picked: at what you last logged of it, or one serving.
  // Editing opens in the unit you used, if the amount reads well in it.
  useEffect(() => {
    if (!food) { prev.current.key = null; return; }
    const units = unitsFor(food);
    const serving = units[0];
    const last = units.find((u) => u.key === food.lastUnit);
    if (prev.current.key === foodKey && touched.current) {
      // Same food with better serving info: keep the weight that was typed.
      show((prev.current.servings * prev.current.grams) / serving.grams, units.find((u) => u.key === unit) ?? units.find((u) => u.key === 'g')!, serving);
    } else {
      touched.current = false;
      const clean = (u: FoodUnit) => { const n = fromServings(initialServings, u, serving) * 4; return n > 0.9 && Math.abs(n - Math.round(n)) < 0.04; };
      if (baselineQty === 0 && last && food.lastAmount) show(toServings(food.lastAmount, last, serving), last, serving);
      else if (initialServings !== 1 && last && (last.key === 'g' || clean(last))) show(initialServings, last, serving);
      // "150 g" reads better than "1.5 servings of 100 g" when a serving is nothing but a weight.
      else show(initialServings, clean(serving) && (initialServings === 1 || !!food.servingText || !(normalUnit(food.servingUnit) in MASS)) ? serving : units.find((u) => u.key === 'g')!, serving);
    }
    prev.current.key = foodKey;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basis, initialServings, baselineQty]);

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
    if (mapped && mapped !== unit && unitsFor(food).some((u) => u.key === mapped)) setUnit(mapped);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weighing, scale.reading?.displayUnit]);

  // Live grams drive the amount, shown in whichever unit is picked.
  useEffect(() => {
    if (!weighing || !scale.reading || !food) return;
    const units = unitsFor(food);
    touched.current = true;
    show(scale.reading.grams / units[0].grams, units.find((u) => u.key === unit) ?? units[0], units[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weighing, scale.reading, unit]);

  const type = (text: string) => {
    if (!food) return;
    const units = unitsFor(food);
    touched.current = true;
    setAmount(text);
    setServings(toServings(Number(text.replace(',', '.')) || 0, units.find((u) => u.key === unit) ?? units[0], units[0]));
  };

  const selectUnit = (key: string) => {
    const units = food ? unitsFor(food) : [];
    const next = units.find((u) => u.key === key);
    if (!next || key === unit) return;
    touched.current = true;
    show(servings, next, units[0]);
    // Other direction of the sync: pushing the picker's choice onto the scale's display (g↔oz).
    if (weighing && scale.status === 'connected' && SCALE_DISPLAY_UNIT[key]) scale.setUnit(SCALE_DISPLAY_UNIT[key]);
  };

  // Adding shows a check while the calories split into the macros, then hands the food over.
  // Closing the sheet in that moment still adds it.
  const { animate } = useMotion();
  const [added, setAdded] = useState(false);
  const adding = baselineQty === 0 && !onDelete;
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; go: () => void } | null>(null);
  const split = useSharedValue(0);
  const [row, setRow] = useState({ width: 0, y: 0 });
  useEffect(() => { if (food) { setAdded(false); split.value = 0; } }, [foodKey, !food]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = () => {
    if (!food || !(servings > 0) || pending.current) return;
    const go = () => { pending.current = null; onSubmit(servings, { amount: Number(amount.replace(',', '.')) || 0, unit }); };
    if (!adding || !animate) return go();
    Keyboard.dismiss();
    haptic.success();
    setAdded(true);
    if (!hideDayContext) split.value = withTiming(1, { duration: 620 });
    pending.current = { go, timer: setTimeout(go, hideDayContext ? 320 : 760) };
  };
  const close = () => {
    const p = pending.current;
    if (!p) return onClose();
    clearTimeout(p.timer);
    p.go();
  };

  const lastFood = useRef<SheetFood | null>(null);
  const dayTotals = useRef<ReturnType<typeof foodRepo.getDayTotals> | null>(null);
  if (food) lastFood.current = food;
  const shown = food ?? lastFood.current;

  return (
    <BottomSheet visible={!!food} onClose={close}>
      {shown && (() => {
        const units = unitsFor(shown);
        const picked = units.find((u) => u.key === unit) ?? units[0];
        const qty = servings;
        const typed = Number(amount.replace(',', '.')) || 0;
        const grams = qty * units[0].grams;
        // Grams are exact unless the serving's weight, or this unit's, had to be worked out.
        const about = picked.key === 'g' ? !!units[0].about : !!picked.about;
        const size = amount.length > 6 ? 44 : amount.length > 5 ? 52 : amount.length > 4 ? 60 : amount.length > 3 ? 72 : 84;
        const add = { cal: shown.calories * qty, p: shown.protein * qty, c: shown.carbs * qty, f: shown.fat * qty };
        const targets = resolveTargets(profile);
        // While the sheet slides away, what was just added must not count twice.
        if (food || !dayTotals.current) dayTotals.current = foodRepo.getDayTotals(date);
        const totals = dayTotals.current;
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
                  {[shown.brand, `${servingLabel(shown)} is ${Math.round(shown.calories)} calories`].filter(Boolean).join(', ')}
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
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
                {/* An unseen copy of the number sets the width, so the unit always sits right beside it. */}
                <View style={{ flexShrink: 1 }}>
                  <Text numberOfLines={1} aria-hidden style={[styles.amount, { fontSize: size, opacity: 0, minWidth: 40, paddingRight: 6 }]}>{amount || '0'}</Text>
                  <TextInput
                    value={amount}
                    onChangeText={type}
                    keyboardType="decimal-pad"
                    style={[styles.amount, StyleSheet.absoluteFill, { fontSize: size }]}
                    selectTextOnFocus
                    maxLength={7}
                    placeholder="0"
                    placeholderTextColor={colors.muted}
                    accessibilityLabel="Amount"
                    onFocus={() => requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: 0, animated: true }))}
                  />
                </View>
                <UnitDial units={units.map((u) => ({ key: u.key, label: typed === 1 ? u.one : u.many }))} value={picked.key} onChange={selectUnit} />
                <IconButton icon={ScaleIcon} size={48} tone={weighing ? 'accent' : 'soft'} label="Weigh it on a Bluetooth scale" onPress={() => setWeighing((w) => !w)} style={!weighing && { backgroundColor: colors.surfaceHigh }} />
              </View>
              <FsText variant="caption">
                {picked.key === 'g'
                  ? (about ? 'Its weight isn’t listed, so grams are an estimate' : ' ')
                  : `${about ? 'About ' : ''}${neatAmount(grams, 'g')} g`}
              </FsText>

              {/* Live weigh bar: the scale's grams drive the amount above. */}
              {weighing && <ScaleWeighBar scale={scale} onSimulate={() => setSim(true)} onClose={() => { setWeighing(false); setSim(false); }} />}

              <View style={{ marginTop: space[5] }} onLayout={(e) => { const { width } = e.nativeEvent.layout; setRow((r) => (r.width === width ? r : { ...r, width })); }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                  <FsText variant="display">{Math.round(add.cal)}</FsText>
                  <FsText variant="body" style={{ color: colors.muted, flex: 1 }}>calories</FsText>
                  {goal > 0 && <FsText variant="body">{left >= 0 ? `${left} left after this` : `${-left} over after this`}</FsText>}
                </View>
                {goal > 0 && <DayBar before={base.cal} add={add.cal} goal={goal} height={14} />}
                <View style={{ flexDirection: 'row', gap: 14, marginTop: space[4] }} onLayout={(e) => { const { y } = e.nativeEvent.layout; setRow((r) => (r.y === y ? r : { ...r, y })); }}>
                  {([['Protein', add.p, base.p, targets.proteinTarget], ['Carbs', add.c, base.c, targets.carbsTarget], ['Fat', add.f, base.f, targets.fatTarget]] as const).map(([label, v, before, target]) => (
                    <View key={label} style={{ flex: 1 }}>
                      <FsText variant="caption">{label}</FsText>
                      <FsText variant="h2" style={{ marginBottom: 6 }}>{Math.round(v)} g</FsText>
                      {!hideDayContext && !!target && <Bump t={split} on={added && v >= 0.5}><DayBar before={before} add={v} goal={target} /></Bump>}
                    </View>
                  ))}
                </View>
                {added && !hideDayContext && row.width > 0 && [add.p, add.c, add.f].map((v, i) => v >= 0.5 && (
                  <MacroDot key={i} t={split} i={i} toX={((row.width - 28) / 3 + 14) * i + 16} toY={row.y + 34} />
                ))}
                {goal > 0 && <FsText variant="caption" style={{ marginTop: space[2] }}>The bright part is this food, on top of what you’ve already eaten.</FsText>}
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
              <Button title={added ? 'Added' : submitLabel} icon={added ? Check : undefined} variant={added ? 'accent' : 'primary'} onPress={submit} disabled={!(qty > 0)} style={{ flex: 1 }} />
            </View>
          </>
        );
      })()}
    </BottomSheet>
  );
}

/** One of the three drops the calories split into on their way to protein, carbs and fat. */
function MacroDot({ t, i, toX, toY }: { t: SharedValue<number>; i: number; toX: number; toY: number }) {
  const style = useAnimatedStyle(() => {
    const p = Math.max(0, Math.min(1, (t.value - i * 0.1) / 0.75)), e = p * p * (3 - 2 * p);
    return {
      opacity: p <= 0 ? 0 : p > 0.9 ? (1 - p) * 10 : 1,
      transform: [{ translateX: 26 + (toX - 26) * e }, { translateY: 20 + (toY - 20) * e - Math.sin(Math.PI * e) * 26 }, { scale: 1.25 - 0.5 * e }],
    };
  });
  return <Animated.View pointerEvents="none" style={[styles.dot, style]} />;
}

/** The macro's bar jumps as its drop lands. */
function Bump({ t, on, children }: { t: SharedValue<number>; on: boolean; children: React.ReactNode }) {
  const scale = useSharedValue(1);
  useEffect(() => { if (on && t) scale.value = withDelay(430, withSequence(withTiming(2.4, { duration: 90, easing: EASE.out }), withTiming(1, { duration: 200 }))); }, [on, scale, t]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: scale.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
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
  amount: { height: 100, lineHeight: 100, color: colors.text, letterSpacing: -2.5, paddingVertical: 0, paddingHorizontal: 0 },
  dot: { position: 'absolute', left: -9, top: -9, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.primary },
}));
