import { useEffect, useRef, useState } from 'react';
import {
  View, TextInput, StyleSheet, Pressable, Modal, ScrollView, Dimensions,
  Platform, Animated, PanResponder, Keyboard,
} from 'react-native';
import { ChevronDown, Star, Scale as ScaleIcon } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FsText, Button } from '@/components/ui';
import { MacroBars } from '@/components/MacroBar';
import { FoodBadgeRow, FoodDetailSections } from '@/components/FoodDetails';
import { ScaleWeighBar } from '@/components/ScaleWeighBar';
import { useScale } from '@/lib/scales/useScale';
import type { ScaleDisplayUnit } from '@/lib/scales/types';
import { foodRepo } from '@/lib/repositories/FoodRepo';
import { resolveTargets } from '@/lib/targets';
import { useSettingsStore } from '@/stores/settingsStore';
import { colors, radius, space, shadow, themedStyles } from '@/theme/tokens';
import { useMotion } from '@/lib/useMotion';
import {
  amountToServings, conversionHint, convertAmount, describeServing, formatAmount, initialSheetEntry,
  parseAmount, servingsToAmount, unitLabel, unitsForFood,
} from '@/lib/servingUnits';
import type { FoodDetails } from '@/types';

const SCREEN_H = Dimensions.get('window').height;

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

// Selected food unit → the scale's display unit, so its LCD follows the picker (g→g, oz→oz).
// Units the scale can't show (serving/tsp/tbsp/cup/kg/lb/l) fall back to grams.
const SCALE_DISPLAY_UNIT: Record<string, ScaleDisplayUnit> = { g: 'g', oz: 'oz', ml: 'ml', 'fl oz': 'floz' };
// Reverse: the scale's reported display unit → the app's food unit (so a physical unit change on the
// scale updates the picker). lb:oz / unknown have no clean app unit and are ignored.
const APP_UNIT_FROM_SCALE: Record<string, string> = { g: 'g', oz: 'oz', ml: 'ml', 'ml (milk)': 'ml', 'fl oz': 'fl oz' };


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
  /** Edit mode: the amount + unit the entry was logged in, so it reopens in that unit. */
  initialEntry?: { amount?: number | null; unit?: string | null } | null;
  /** Primary action label (e.g. "Add to Log" / "Save"). */
  submitLabel?: string;
  /** `servings` is the canonical multiplier; `entry` is the raw amount + unit the
   *  user typed (so callers can remember it for next time). */
  onSubmit: (servings: number, entry: { amount: number; unit: string }) => void;
  onClose: () => void;
  /** When provided, a Delete button appears alongside Cancel. */
  onDelete?: () => void;
  /** When provided, a favorite star toggle appears next to the name. */
  favorite?: { active: boolean; onToggle: () => void };
  /** Recipe context: hide the day-total toggle + calorie-goal bar (an ingredient has no "day"). */
  hideDayContext?: boolean;
}

/**
 * Bottom-sheet quantity editor with a live nutrition + day-progress summary.
 * Shared by the add-food flow (mode add) and the Today log editor (mode edit,
 * via `baselineQty` + `onDelete`).
 */
export function FoodQuantitySheet({
  food, date, initialServings = 1, baselineQty = 0, initialEntry, submitLabel = 'Add to Log', onSubmit, onClose, onDelete, favorite,
  hideDayContext = false,
}: Props) {
  const profile = useSettingsStore((s) => s.profile);
  const insets = useSafeAreaInsets();
  const [amount, setAmount] = useState(String(initialServings));
  const [unit, setUnit] = useState('serving');
  const [unitMenuOpen, setUnitMenuOpen] = useState(false);
  const [kbHeight, setKbHeight] = useState(0);
  // Nutrition summary shows just this food (default) or the day's total with it added.
  const [preview, setPreview] = useState<'food' | 'day'>('food');

  // Live weighing (Bluetooth scale): while on, the scale's grams drive the amount field,
  // so the macro + day-projection display below updates as you add/remove food. `sim`
  // runs the simulator (no hardware / works in Expo Go).
  const [weighing, setWeighing] = useState(false);
  const [sim, setSim] = useState(false);
  const scale = useScale({ simulate: sim });

  // Track keyboard height so the sheet can shrink to stay fully on-screen while
  // typing. The KeyboardAvoidingView lifts the sheet above the keyboard; without
  // also capping the height, a tall sheet (lots of food details) gets pushed off
  // the top and hides the amount field being edited.
  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvt, (e) => setKbHeight(e.endCoordinates?.height ?? 0));
    const hide = Keyboard.addListener(hideEvt, () => setKbHeight(0));
    return () => { show.remove(); hide.remove(); };
  }, []);

  // Cap the whole sheet so its top edge stays a clear gap below the notch/camera
  // cutout (and above the keyboard when open), then bound the inner ScrollView
  // (absolute points) so it reliably scrolls. Reserving chrome (grabber + title +
  // pinned actions + paddings) keeps the action buttons pinned and tall content
  // scrollable.
  const sheetMaxHeight = SCREEN_H - insets.top - 24 - kbHeight;
  const scrollMaxHeight = sheetMaxHeight - (kbHeight > 0 ? 0 : insets.bottom) - 180;

  // Drag-to-dismiss: the sheet rides a translateY driver. The handle region owns a
  // PanResponder for the swipe-down gesture; the content ScrollView (no longer
  // wrapped in a Pressable) scrolls independently.
  const translateY = useRef(new Animated.Value(SCREEN_H)).current;
  const scrollRef = useRef<ScrollView>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // Reduce Motion / in-app animations toggle: open + close snap instead of sliding. A ref so the
  // open effect (keyed on `food`) reads the current value without re-running on toggle.
  const { animate } = useMotion();
  const animateRef = useRef(animate);
  animateRef.current = animate;
  // Full-screen dim fades in as the sheet slides up (and lightens as you drag down).
  const backdropOpacity = translateY.interpolate({
    inputRange: [0, SCREEN_H],
    outputRange: [0.55, 0],
    extrapolate: 'clamp',
  });

  // Reset + slide in whenever a new food is selected. In add mode (no baseline),
  // prefill the last amount + unit this item was logged at, if we have one and it's
  // valid for this food; otherwise fall back to the default serving entry.
  useEffect(() => {
    if (food) {
      const start = initialSheetEntry(food, initialServings, baselineQty, initialEntry);
      setAmount(start.amount);
      setUnit(start.unit);
      setUnitMenuOpen(false);
      if (!animateRef.current) translateY.setValue(0);
      else {
        translateY.setValue(SCREEN_H);
        Animated.spring(translateY, { toValue: 0, useNativeDriver: true, bounciness: 3, speed: 14 }).start();
      }
    }
    // initialEntry is read only when a new food opens (keyed on `food`), not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [food, initialServings, baselineQty, translateY]);

  // Don't carry weigh mode across foods (or into a closed sheet).
  useEffect(() => { setWeighing(false); setSim(false); }, [food]);

  // Connect/disconnect the scale with weigh mode (restart when toggling the simulator).
  useEffect(() => {
    if (!weighing) return;
    scale.start();
    return () => scale.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weighing, sim]);

  // Close the unit menu when weigh mode turns on; the unit then follows the scale (below).
  useEffect(() => { if (weighing) setUnitMenuOpen(false); }, [weighing]);

  // Reflect the scale's *physical* display unit into the app picker: switching g↔oz on the scale
  // itself updates the selected unit here (and the first reading adopts whatever the scale is set to).
  // Keyed on the unit *value*, so it fires only on an actual change — not every reading — leaving the
  // user free to pick a different app unit (e.g. servings) the scale can't show. Picker→scale is driven
  // from `selectUnit` instead, so the two directions don't fight. Ignored if invalid for this food.
  useEffect(() => {
    if (!weighing || !food) return;
    const mapped = APP_UNIT_FROM_SCALE[scale.reading?.displayUnit ?? ''];
    if (mapped && mapped !== unit && unitsForFood(food).includes(mapped)) setUnit(mapped);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weighing, scale.reading?.displayUnit]);

  // Live grams drive the amount field, shown in the currently-selected unit. Macros resolve the
  // amount back to grams (the unit factor cancels), so they stay correct regardless of display unit.
  useEffect(() => {
    if (!weighing || !scale.reading || !food) return;
    // Grams → servings → the selected unit (works for g/oz/lb, servings, and household units
    // like "cookie"; the scale button only appears for gram-based foods).
    const g = scale.reading.grams;
    setAmount(formatAmount(servingsToAmount(food, amountToServings(food, g, 'g'), unit), unit));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weighing, scale.reading, unit]);

  const animateClose = () => {
    if (!animateRef.current) { closeRef.current(); return; }
    Animated.timing(translateY, { toValue: SCREEN_H, duration: 220, useNativeDriver: true })
      .start(() => closeRef.current());
  };

  const handlePan = useRef(
    PanResponder.create({
      // The grab strip has no tappable children, so claim the touch immediately —
      // press the bar and drag down to dismiss; a short drag springs back.
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => translateY.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_e, g) => {
        if (g.dy > 110 || g.vy > 0.5) {
          Animated.timing(translateY, { toValue: SCREEN_H, duration: 200, useNativeDriver: true })
            .start(() => closeRef.current());
        } else {
          Animated.spring(translateY, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(translateY, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
      },
    })
  ).current;

  const selectUnit = (u: string) => {
    setUnitMenuOpen(false);
    if (!food || u === unit) return;
    // Keep the same physical quantity when switching units (an empty/invalid field stays empty).
    const typed = parseAmount(amount);
    if (typed != null) setAmount(String(convertAmount(food, typed, unit, u)));
    setUnit(u);
    // Other direction of the sync: pushing the picker's choice onto the scale's display (g↔oz).
    if (weighing && scale.status === 'connected' && SCALE_DISPLAY_UNIT[u]) scale.setUnit(SCALE_DISPLAY_UNIT[u]);
  };

  const submit = () => {
    if (!food) return;
    const amt = parseAmount(amount);
    if (amt == null) return;
    const qty = amountToServings(food, amt, unit);
    if (!(qty > 0)) return;
    onSubmit(qty, { amount: amt, unit });
  };

  return (
    <Modal visible={!!food} transparent animationType="none" statusBarTranslucent onRequestClose={animateClose}>
      <View style={{ flex: 1 }}>
        {/* Dim backdrop (fades with the sheet's travel) + transparent tap layer. */}
        <Animated.View style={[styles.modalBackdrop, { opacity: backdropOpacity }]} pointerEvents="none" />
        <Pressable style={styles.backdropTouch} onPress={animateClose} />
        <View style={[styles.sheetWrap, { paddingBottom: kbHeight }]} pointerEvents="box-none">
            <Animated.View style={[styles.sheet, { maxHeight: sheetMaxHeight, paddingBottom: (kbHeight > 0 ? space[4] : insets.bottom + space[4]), transform: [{ translateY }] }]}>
              {food && (() => {
              const availableUnits = unitsForFood(food);
              const typedAmount = parseAmount(amount);
              const qty = typedAmount != null ? amountToServings(food, typedAmount, unit) : 0;
              const add = {
                cal: food.calories * qty,
                p: food.protein * qty,
                c: food.carbs * qty,
                f: food.fat * qty,
              };
              const targets = resolveTargets(profile);
              const totals = foodRepo.getDayTotals(date);
              // Strip the existing entry's contribution so edits replace it.
              const baseCal = totals.calories - food.calories * baselineQty;
              const baseP = totals.protein - food.protein * baselineQty;
              const baseC = totals.carbs - food.carbs * baselineQty;
              const baseF = totals.fat - food.fat * baselineQty;
              const goal = targets.calorieTarget ?? 0;
              const after = baseCal + add.cal;
              const remaining = goal - after;
              const calPct = goal > 0 ? Math.min(after / goal, 1) : 0;
              const over = goal > 0 && after > goal;
              // Toggle between "just this food" and "the day's total with it added".
              const showDay = !hideDayContext && preview === 'day';
              const sumCal = showDay ? after : add.cal;
              const sumP = showDay ? baseP + add.p : add.p;
              const sumC = showDay ? baseC + add.c : add.c;
              const sumF = showDay ? baseF + add.f : add.f;
              const calFill = goal > 0 ? Math.min(sumCal / goal, 1) : 0;
              const calOver = goal > 0 && sumCal > goal;
              return (
                <>
                  {/* Drag strip — grab the bar and swipe down to dismiss. */}
                  <View style={styles.grabStrip} {...handlePan.panHandlers}>
                    <View style={styles.grabber} />
                  </View>
                  <View style={styles.handleText}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                      <FsText variant="cardTitle" numberOfLines={1} style={{ flex: 1 }}>{food.name}</FsText>
                      {favorite && (
                        <Pressable onPress={favorite.onToggle} hitSlop={10}>
                          <Star color={favorite.active ? colors.warning : colors.muted} size={22} fill={favorite.active ? colors.warning : 'transparent'} />
                        </Pressable>
                      )}
                    </View>
                    <FsText variant="caption" style={{ marginTop: 2 }}>
                      {food.brand ? `${food.brand} · ` : ''}{Math.round(food.calories)} kcal per {describeServing(food)}{food.servingText ? ` · ${food.servingText}` : ''}
                    </FsText>
                  </View>

                  <ScrollView
                    ref={scrollRef}
                    style={{ maxHeight: scrollMaxHeight }}
                    showsVerticalScrollIndicator
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={{ paddingTop: space[3], paddingBottom: space[2] }}
                  >
                  <FoodBadgeRow details={food.details} />

                  <View style={styles.qtyRow}>
                    <View style={styles.qtyField}>
                      <TextInput
                        value={amount}
                        onChangeText={setAmount}
                        keyboardType="decimal-pad"
                        style={[styles.input, { textAlign: 'center' }]}
                        selectTextOnFocus
                        onFocus={() => requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: 0, animated: true }))}
                      />
                    </View>
                    {availableUnits.length > 1 ? (
                      <View style={{ flex: 1 }}>
                        <Pressable style={styles.unitSelect} onPress={() => setUnitMenuOpen((o) => !o)}>
                          <FsText variant="bodyMedium">{unitLabel(unit, typedAmount ?? 0, food)}</FsText>
                          <ChevronDown color={colors.muted} size={16} />
                        </Pressable>
                        {unitMenuOpen && (
                          <View style={styles.unitMenu}>
                            {/* Density foods can offer up to ~9 units — scroll rather than run off the sheet. */}
                            <ScrollView style={{ maxHeight: 258 }} nestedScrollEnabled bounces={false} keyboardShouldPersistTaps="handled">
                              {availableUnits.map((u) => (
                                <Pressable key={u} style={styles.unitMenuItem} onPress={() => selectUnit(u)}>
                                  <FsText variant="bodyMedium" style={{ color: u === unit ? colors.primary : colors.text }}>
                                    {unitLabel(u, 1, food)}
                                  </FsText>
                                </Pressable>
                              ))}
                            </ScrollView>
                          </View>
                        )}
                      </View>
                    ) : (
                      <FsText variant="caption" style={{ flex: 1 }}>{unitLabel('serving', typedAmount ?? 0)}</FsText>
                    )}
                    {availableUnits.includes('g') && (
                      <Pressable
                        style={[styles.scaleBtn, weighing && styles.scaleBtnOn]}
                        onPress={() => setWeighing((w) => !w)}
                        accessibilityLabel="Weigh on Bluetooth scale"
                      >
                        <ScaleIcon color={weighing ? colors.white : colors.primary} size={18} />
                      </Pressable>
                    )}
                  </View>

                  {/* Spoon/cup on a gram food (or grams on an ml food) is a density estimate — say so. */}
                  {(() => {
                    const hint = conversionHint(food, unit);
                    return hint ? <FsText variant="caption" style={styles.convHint}>{hint}</FsText> : null;
                  })()}

                  {/* Live weigh bar — Bluetooth scale drives the grams above (macros update live). */}
                  {weighing && (
                    <View style={{ marginBottom: space[3] }}>
                      <ScaleWeighBar scale={scale} onSimulate={() => setSim(true)} onClose={() => { setWeighing(false); setSim(false); }} />
                    </View>
                  )}

                  {/* Quick portions — USDA household sizes (discrete base foods). Tap to fill grams. */}
                  {food.details?.portions?.length && availableUnits.includes('g') ? (
                    <View style={styles.portionWrap}>
                      <FsText variant="overline" style={{ marginBottom: space[2] }}>Quick portions</FsText>
                      <View style={styles.portionRow}>
                        {food.details.portions.map((p) => {
                          const active = unit === 'g' && typedAmount === p.grams;
                          return (
                            <Pressable
                              key={p.label}
                              style={[styles.portionChip, active && styles.portionChipActive]}
                              onPress={() => { setUnitMenuOpen(false); setUnit('g'); setAmount(String(p.grams)); }}
                            >
                              <FsText variant="caption" style={{ color: active ? '#fff' : colors.text }}>
                                {p.label} {p.grams}g
                              </FsText>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  ) : null}

                  {/* Nutrition summary — toggle: just this food (default), or the day total with it */}
                  <View style={styles.summary}>
                    {!hideDayContext && (
                      <View style={styles.previewToggle}>
                        {(['food', 'day'] as const).map((m) => (
                          <Pressable key={m} onPress={() => setPreview(m)} style={[styles.previewSeg, preview === m && styles.previewSegOn]}>
                            <FsText variant="caption" style={{ color: preview === m ? colors.white : colors.muted, fontWeight: '600' }}>
                              {m === 'food' ? 'This food' : 'Day total'}
                            </FsText>
                          </Pressable>
                        ))}
                      </View>
                    )}

                    <View style={styles.summaryTop}>
                      <View>
                        <FsText variant="overline">{showDay ? 'Day total' : 'This food adds'}</FsText>
                        <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                          <FsText variant="stat">{Math.round(sumCal)}</FsText>
                          <FsText variant="caption"> kcal</FsText>
                        </View>
                      </View>
                      <View style={styles.macroRow}>
                        <Macro label="P" v={sumP} c={colors.macroProtein} />
                        <Macro label="C" v={sumC} c={colors.macroCarbs} />
                        <Macro label="F" v={sumF} c={colors.macroFat} />
                      </View>
                    </View>

                    {!hideDayContext && goal > 0 && (
                      <View style={{ marginTop: space[3] }}>
                        <View style={styles.barHead}>
                          <FsText variant="caption">Calories</FsText>
                          <FsText variant="caption" style={{ fontVariant: ['tabular-nums'] }}>
                            {showDay
                              ? `${Math.round(after)} / ${goal} · ${remaining < 0 ? `${Math.abs(Math.round(remaining))} over` : `${Math.round(remaining)} left`}`
                              : `${Math.round(add.cal)} / ${goal} · ${Math.round((add.cal / goal) * 100)}% of day`}
                          </FsText>
                        </View>
                        <View style={styles.track}>
                          <View style={{ width: `${calFill * 100}%`, height: '100%', borderRadius: radius.full, backgroundColor: calOver ? colors.danger : colors.success }} />
                        </View>
                      </View>
                    )}

                    <View style={{ marginTop: space[3] }}>
                      <FsText variant="caption" style={{ marginBottom: space[2] }}>{showDay ? 'Macros · day total' : 'Macros · this food'}</FsText>
                      <MacroBars
                        protein={sumP}
                        carbs={sumC}
                        fat={sumF}
                        proteinTarget={targets.proteinTarget}
                        carbsTarget={targets.carbsTarget}
                        fatTarget={targets.fatTarget}
                      />
                    </View>
                  </View>

                  <FoodDetailSections
                    core={{ fiber: food.fiber, sugar: food.sugar, saturatedFat: food.saturatedFat, sodium: food.sodium }}
                    details={food.details}
                    qty={qty}
                  />
                  </ScrollView>

                  <View style={[styles.actions, { flexDirection: 'row', gap: space[2] }]}>
                    {onDelete ? (
                      <View style={{ flex: 1 }}>
                        <Button title="Delete" variant="ghost" onPress={onDelete} />
                      </View>
                    ) : (
                      <View style={{ flex: 1 }}>
                        <Button title="Cancel" variant="ghost" onPress={animateClose} />
                      </View>
                    )}
                    <View style={{ flex: 2 }}>
                      <Button title={submitLabel} onPress={submit} disabled={!(qty > 0)} />
                    </View>
                  </View>
                </>
              );
            })()}
            </Animated.View>
        </View>
      </View>
    </Modal>
  );
}

function Macro({ label, v, c }: { label: string; v: number; c: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
      <View style={{ width: 6, height: 6, borderRadius: 2, backgroundColor: c }} />
      <FsText variant="caption">{label} {Math.round(v)}g</FsText>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  unitSelect: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: colors.surfaceHigh, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 11,
  },
  unitMenu: {
    position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 4,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    overflow: 'hidden', zIndex: 20, ...shadow.pop,
  },
  unitMenuItem: { paddingHorizontal: 14, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.border },
  summary: {
    backgroundColor: colors.surfaceHigh, borderRadius: radius.md, padding: space[3],
    marginBottom: space[3], gap: space[2],
  },
  previewToggle: { flexDirection: 'row', alignSelf: 'flex-start', backgroundColor: colors.surface, borderRadius: radius.md, padding: 2, gap: 2, marginBottom: space[3] },
  previewSeg: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.sm },
  previewSegOn: { backgroundColor: colors.primary },
  summaryTop: { flexDirection: 'row', alignItems: 'baseline' },
  macroRow: { flexDirection: 'row', gap: space[3], marginLeft: 'auto', alignItems: 'center' },
  modalBackdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000' },
  backdropTouch: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  sheetWrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl,
    padding: space[4], paddingBottom: space[8],
  },
  // Generous hit area so the grabber is easy to grab and pull down.
  grabStrip: { alignItems: 'center', paddingTop: space[1], paddingBottom: space[3] },
  handleText: { paddingBottom: space[1] },
  grabber: {
    width: 44, height: 5, borderRadius: radius.full, backgroundColor: colors.border,
  },
  actions: { paddingTop: space[2] },
  // zIndex lifts the whole row (not just the menu) so the open unit dropdown draws over the
  // summary card below — a child's zIndex only orders it among its own siblings.
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginBottom: space[3], zIndex: 10, elevation: 10 },
  convHint: { marginTop: -space[2], marginBottom: space[3], color: colors.muted },
  portionWrap: { marginBottom: space[3] },
  portionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  portionChip: {
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: radius.full,
    backgroundColor: colors.surfaceHigh, borderWidth: 1, borderColor: colors.border,
  },
  portionChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  qtyField: {
    backgroundColor: colors.surfaceHigh, borderRadius: radius.md, width: 80, paddingHorizontal: 8,
  },
  scaleBtn: {
    width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surfaceHigh, borderWidth: 1, borderColor: colors.border,
  },
  scaleBtnOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  barHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space[1] },
  track: { height: 8, borderRadius: radius.full, backgroundColor: colors.surfaceHigh, overflow: 'hidden' },
  input: { flex: 1, color: colors.text, paddingVertical: 12, fontSize: 14 },
}));
