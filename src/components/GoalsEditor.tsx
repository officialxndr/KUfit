import { useCallback, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Plus, Lock, LockOpen, X } from 'lucide-react-native';

import { FsText, Button, Chip, IconButton, Row, SectionHeader, Segmented } from '@/components/ui';
import { ChoiceRow } from '@/components/ui/form';
import { StatTile, TileGrid } from '@/components/mono';
import { BottomSheet, SheetScroll } from '@/components/BottomSheet';
import { StepperField } from '@/components/StepperField';
import { DateField } from '@/components/DateField';
import { GoalWarning } from '@/components/GoalWarning';
import { SourcesLink } from '@/components/SourcesLink';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { resolveTargets, goalSafetyWarning, ageFromBirthDate, isAdaptiveUsable, deficitAdjustedTarget } from '@/lib/targets';
import { safeRateWarning, calcTDEE, calcBMR, ACTIVITY_DESCRIPTIONS } from '@/lib/tdee';
import { MACRO_PRESETS, presetMacros, rescaleToCalories, rebalanceMacro, activePresetKey, type MacroKey } from '@/lib/macros';
import { targetWeightForBodyFat } from '@/lib/bodyComposition';
import { syncBodyFatGoalWeight, currentLeanMassKg } from '@/lib/goalWeight';
import { useSettingsStore, type NutrientGoal, type Profile } from '@/stores/settingsStore';
import { NUTRIENT_DEFS } from '@/lib/offNutrients';
import { toDisplay, toKg, formatWeight, UNIT_LABELS } from '@/lib/units';
import { isoLocalDay, parseLocalDay, shortDate } from '@/lib/date';
import { colors, space, radius, themedStyles, cardGlow } from '@/theme/tokens';
import { useLayout } from '@/lib/useLayout';
import type { ActivityLevel, GoalMode, GoalPhase, GoalType } from '@/types';

export type GoalTab = 'weight' | 'food' | 'training';

const GOAL_TYPES: { key: GoalType; label: string }[] = [
  { key: 'LOSE', label: 'Lose' },
  { key: 'MAINTAIN', label: 'Hold' },
  { key: 'GAIN', label: 'Gain' },
];
const GOAL_MODES: { key: GoalMode; label: string }[] = [
  { key: 'weight', label: 'As a weight' },
  { key: 'bodyfat', label: 'As body fat' },
];
const ACTIVITIES: ActivityLevel[] = ['SEDENTARY', 'LIGHT', 'MODERATE', 'ACTIVE', 'VERY_ACTIVE'];
const activityLabel = (a: ActivityLevel) => a[0] + a.slice(1).toLowerCase().replace('_', ' ');
const DAY_MS = 86_400_000;
const thousands = (n: number) => Math.round(n).toLocaleString();

// Nutrients the user can add as a custom goal: the four core extras + the OFF catalog.
const CORE_NUTRIENTS = [
  { key: 'fiber', label: 'Fiber', unit: 'g' },
  { key: 'sugar', label: 'Sugar', unit: 'g' },
  { key: 'saturatedFat', label: 'Saturated fat', unit: 'g' },
  { key: 'sodium', label: 'Sodium', unit: 'mg' },
];
const ALL_NUTRIENTS = [
  ...CORE_NUTRIENTS,
  ...Object.entries(NUTRIENT_DEFS).map(([key, d]) => ({ key, label: d.label, unit: d.unit })),
];
const nutrientMeta = (key: string) => ALL_NUTRIENTS.find((n) => n.key === key);

const LIMIT_KEYS = new Set(['sugar', 'saturatedFat', 'sodium', 'trans-fat', 'cholesterol', 'added-sugars', 'alcohol']);
const DEFAULT_TARGET: Record<string, number> = {
  fiber: 30, sugar: 50, saturatedFat: 20, sodium: 2300, cholesterol: 300, 'added-sugars': 25, 'trans-fat': 2,
  potassium: 3500, calcium: 1000, iron: 18, magnesium: 400, zinc: 11, 'vitamin-c': 90, 'vitamin-d': 20,
};
const defaultGoalFor = (key: string): NutrientGoal => ({
  key,
  target: DEFAULT_TARGET[key] ?? 0,
  direction: LIMIT_KEYS.has(key) ? 'limit' : 'goal',
});


/** Says what the tab is for, and keeps its two rows of buttons apart. */
const TITLES: Record<GoalTab, { title: string; sub: string }> = {
  weight: { title: 'Your weight goal', sub: 'Which way do you want it to go?' },
  food: { title: 'Your daily food', sub: 'Calories first, then how they split up.' },
  training: { title: 'Your training week', sub: 'How often do you want to work out?' },
};

/**
 * Every goal in one place, a tab each for weight, food and training. Edits save as you make them
 * and drive the calorie and macro engine.
 */
export function GoalsEditor({ initialTab = 'weight' }: { initialTab?: GoalTab }) {
  const [tab, setTab] = useState<GoalTab>(initialTab);
  const profile = useSettingsStore((s) => s.profile);
  const [currentKg, setCurrentKg] = useState<number | null>(null);
  const [phase, setPhase] = useState<GoalPhase | null>(null);
  useFocusEffect(useCallback(() => {
    setCurrentKg(healthRepo.getLatestWeightEntry()?.weightKg ?? null);
    setPhase(healthRepo.getActiveGoalPhase());
    syncBodyFatGoalWeight(); // body-fat goals follow lean mass, so freshen the weight they work out to
  }, []));

  return (
    <>
      <Segmented value={tab} onChange={setTab} options={[{ key: 'weight', label: 'Weight' }, { key: 'food', label: 'Food' }, { key: 'training', label: 'Training' }]} style={{ marginBottom: space[6] }} />
      <FsText variant="h1">{TITLES[tab].title}</FsText>
      <FsText variant="body" style={{ color: colors.muted, marginTop: 2, marginBottom: space[4] }}>{TITLES[tab].sub}</FsText>
      {tab === 'weight' && <WeightGoal profile={profile} currentKg={currentKg} phase={phase} />}
      {tab === 'food' && <FoodGoal profile={profile} currentKg={currentKg} phase={phase} />}
      {tab === 'training' && <TrainingGoal profile={profile} />}
    </>
  );
}

function PhaseNote({ phase }: { phase: GoalPhase }) {
  const router = useRouter();
  return (
    <View style={styles.phase}>
      <FsText variant="caption">On until {shortDate(phase.endDate)}</FsText>
      <FsText variant="h1" numberOfLines={2}>{phase.name}</FsText>
      <FsText variant="body" style={{ color: colors.muted }}>While this phase runs, its targets are the ones that count.</FsText>
      <Button small variant="soft" title="Change it" onPress={() => router.push('/goal-phases')} style={{ alignSelf: 'flex-start', marginTop: space[2], backgroundColor: colors.surfaceHigh }} />
    </View>
  );
}

function WeightGoal({ profile, currentKg, phase }: { profile: Profile; currentKg: number | null; phase: GoalPhase | null }) {
  const router = useRouter();
  const setProfile = useSettingsStore((s) => s.setProfile);
  const unit = profile.unitSystem;
  const label = UNIT_LABELS[unit].weight;
  const leanKg = currentLeanMassKg(profile);
  const holding = profile.goalType === 'MAINTAIN';
  const byBodyFat = profile.goalMode === 'bodyfat';
  const goalKg = profile.goalWeightKg;
  const goalDisplay = goalKg != null ? toDisplay(goalKg, unit) : currentKg != null ? toDisplay(currentKg, unit) : unit === 'IMPERIAL' ? 170 : 77;
  const leftKg = goalKg != null && currentKg != null ? currentKg - goalKg : null;
  const goalBf = profile.goalBodyFat;
  const bfKg = goalBf != null && leanKg != null ? targetWeightForBodyFat(leanKg, goalBf) : null;

  const setMode = (mode: GoalMode) => {
    setProfile({ goalMode: mode });
    if (mode === 'bodyfat') syncBodyFatGoalWeight();
  };

  // Picking a pace sets the date it gets you there.
  const paces = unit === 'IMPERIAL' ? [0.5, 1, 1.5, 2] : [0.25, 0.5, 0.75, 1];
  const leftDisplay = leftKg != null ? Math.abs(unit === 'IMPERIAL' ? leftKg * 2.20462 : leftKg) : null;
  const dateFor = (perWeek: number) => isoLocalDay(new Date(Date.now() + Math.round((leftDisplay! / perWeek) * 7) * DAY_MS));
  const weeks = profile.goalDate ? (parseLocalDay(profile.goalDate).getTime() - Date.now()) / (7 * DAY_MS) : null;
  const pace = weeks != null && weeks > 0 && leftDisplay ? leftDisplay / weeks : null;

  const note = holding
    ? profile.goalRangeKg
      ? `Anywhere from ${formatWeight((goalKg ?? toKg(goalDisplay, unit)) - profile.goalRangeKg, unit)} to ${formatWeight((goalKg ?? toKg(goalDisplay, unit)) + profile.goalRangeKg, unit)}`
      : 'Where you want to stay'
    : leftKg != null && Math.abs(leftKg) >= 0.05
      ? `${formatWeight(Math.abs(leftKg), unit)} to ${leftKg > 0 ? 'lose' : 'gain'}`
      : 'Where you want to end up';

  return (
    <>
      {phase ? <PhaseNote phase={phase} /> : (
        <>
          <Segmented options={GOAL_TYPES} value={profile.goalType} onChange={(g) => setProfile({ goalType: g })} />
          <View style={{ marginVertical: space[5] }}>
            {byBodyFat ? (
              <StepperField big value={goalBf ?? 0} unit="%" onCommit={(n) => { setProfile({ goalBodyFat: n > 0 ? n : null }); syncBodyFatGoalWeight(); }} min={0} max={50}
                note={goalBf == null ? 'Your target body fat' : bfKg != null ? `That’s about ${formatWeight(bfKg, unit)} with the muscle you have now` : 'Log your body fat once to see the weight that takes'} />
            ) : (
              <StepperField big value={goalDisplay} unit={label} note={note} onCommit={(n) => setProfile({ goalWeightKg: toKg(n, unit) })} min={unit === 'IMPERIAL' ? 50 : 25} max={600} />
            )}
          </View>
          <Segmented options={GOAL_MODES} value={profile.goalMode} onChange={setMode} />
          {holding ? (
            <View style={{ marginTop: space[3] }}>
              <Row first title="Wiggle room" sub="How far either way is still fine" right={<StepperField value={profile.goalRangeKg != null ? toDisplay(profile.goalRangeKg, unit) : 0} unit={label} min={0} max={50} onCommit={(n) => setProfile({ goalRangeKg: n > 0 ? toKg(n, unit) : null })} />} />
            </View>
          ) : (
            <View style={{ marginTop: space[6] }}>
              <SectionHeader title="By when" />
              <DateField value={profile.goalDate ?? null} onChange={(v) => setProfile({ goalDate: v })} placeholder="Pick a date" minYear={new Date().getFullYear()} clearable />
              {leftDisplay != null && leftDisplay >= 0.5 && (
                <>
                  <FsText variant="caption" style={{ marginTop: space[3], marginBottom: space[2] }}>Or pick a pace, in {label} a week</FsText>
                  <View style={{ flexDirection: 'row', gap: space[2] }}>
                    {paces.map((p) => (
                      <Chip key={p} label={String(p)} selected={pace != null && Math.abs(pace - p) < p * 0.12} onPress={() => setProfile({ goalDate: dateFor(p) })} style={{ flex: 1, alignItems: 'center' }} />
                    ))}
                  </View>
                </>
              )}
              <GoalWarning message={safeRateWarning(currentKg, goalKg, profile.goalDate, unit)} style={{ marginTop: space[3], marginBottom: 0 }} />
            </View>
          )}
        </>
      )}
      <View style={{ marginTop: space[6] }}>
        <Row first title="Plan phases" sub="Cut, bulk or hold for a set stretch, each with its own targets" chevron onPress={() => router.push('/goal-phases')} />
      </View>
    </>
  );
}

function FoodGoal({ profile, currentKg, phase }: { profile: Profile; currentKg: number | null; phase: GoalPhase | null }) {
  const { tiny } = useLayout();
  const setProfile = useSettingsStore((s) => s.setProfile);
  const targets = resolveTargets(profile);
  const cal = profile.calorieGoal ?? targets.calorieTarget ?? 2000;
  const protein = profile.proteinTarget ?? targets.proteinTarget ?? 150;
  const carbs = profile.carbsTarget ?? targets.carbsTarget ?? 200;
  const fat = profile.fatTarget ?? targets.fatTarget ?? 65;
  const macros = { protein, carbs, fat };
  const locked = profile.lockedMacro;
  const toTargets = (m: { protein: number; carbs: number; fat: number }) => ({ proteinTarget: m.protein, carbsTarget: m.carbs, fatTarget: m.fat });
  // Calories come first: changing them rescales the macros, and changing one macro moves the other
  // two (never a locked one). Typing a number yourself leaves the adaptive basis, or it would
  // quietly override what you typed.
  const setCalories = (n: number) => setProfile({ calorieGoal: n, calorieBasis: 'formula', ...toTargets(rescaleToCalories(n, macros, locked)) });
  const setMacro = (field: MacroKey, n: number) => setProfile(toTargets(rebalanceMacro(cal, field, n, macros, locked)));

  const total = protein * 4 + carbs * 4 + fat * 9;
  const share = (kcal: number) => (total ? Math.round((kcal / total) * 100) : 0);
  const rows: { key: MacroKey; label: string; value: number; pct: number; color: string; step: number; max: number }[] = [
    { key: 'protein', label: 'Protein', value: protein, pct: share(protein * 4), color: colors.macroProtein, step: 5, max: 400 },
    { key: 'carbs', label: 'Carbs', value: carbs, pct: share(carbs * 4), color: colors.macroCarbs, step: 5, max: 600 },
    { key: 'fat', label: 'Fat', value: fat, pct: share(fat * 9), color: colors.macroFat, step: 2, max: 250 },
  ];
  const preset = activePresetKey(macros);

  return (
    <>
      {phase && <PhaseNote phase={phase} />}
      <StepperField big value={cal} note="calories a day" onCommit={setCalories} step={50} min={1000} max={5000} />
      <GoalWarning message={goalSafetyWarning(profile, null)} style={{ marginTop: space[4], marginBottom: 0 }} />

      <View style={{ marginTop: space[6] }}>
        <View style={styles.split}>
          {rows.map((m) => <View key={m.key} style={{ flex: Math.max(m.pct, 1), backgroundColor: m.color, borderRadius: 7 }} />)}
        </View>
        {rows.map((m, i) => (
          <Row
            key={m.key}
            first={i === 0}
            left={tiny ? undefined : <View style={[styles.dot, { backgroundColor: m.color }]} />}
            title={m.label}
            sub={locked === m.key ? 'Locked' : `${m.pct}%`}
            right={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
                <Pressable onPress={() => setProfile({ lockedMacro: locked === m.key ? null : m.key })} hitSlop={8} style={{ padding: 6 }} accessibilityRole="button" accessibilityLabel={locked === m.key ? `Unlock ${m.label}` : `Lock ${m.label}`}>
                  {locked === m.key ? <Lock color={colors.primary} size={17} /> : <LockOpen color={colors.muted} size={17} />}
                </Pressable>
                <StepperField value={m.value} unit="g" onCommit={(n) => setMacro(m.key, n)} step={m.step} min={0} max={m.max} />
              </View>
            }
          />
        ))}
        <View style={styles.chips}>
          {MACRO_PRESETS.map((r) => <Chip key={r.key} label={r.label} selected={preset === r.key} onPress={() => setProfile(toTargets(presetMacros(cal, r, macros, locked)))} />)}
        </View>
      </View>

      <Burn profile={profile} currentKg={currentKg} />
      <Nutrients profile={profile} />
    </>
  );
}

/** Where the calorie number comes from: the formula, or what your own logs show. */
function Burn({ profile, currentKg }: { profile: Profile; currentKg: number | null }) {
  const router = useRouter();
  const setProfile = useSettingsStore((s) => s.setProfile);
  const unit = profile.unitSystem;
  const age = ageFromBirthDate(profile.birthDate);
  const header = <SectionHeader title="What you burn" />;

  if (currentKg == null || profile.heightCm == null || profile.sex == null || age == null) {
    const missing = [currentKg == null && 'a weigh-in', profile.heightCm == null && 'your height', profile.sex == null && 'your sex', age == null && 'your birthday'].filter(Boolean) as string[];
    const list = missing.length > 1 ? `${missing.slice(0, -1).join(', ')} and ${missing[missing.length - 1]}` : missing[0];
    const onlyWeight = missing.length === 1 && currentKg == null;
    return (
      <View style={{ marginTop: space[6] }}>
        {header}
        <FsText variant="body" style={{ color: colors.muted, marginBottom: space[3] }}>Add {list} and this works out how much you burn, then suggests a target.</FsText>
        <Button variant="soft" title={onlyWeight ? 'Log your weight' : 'Fill it in'} onPress={() => router.push(onlyWeight ? '/log-weight' : { pathname: '/settings/[page]', params: { page: 'you' } })} />
      </View>
    );
  }

  const inputs = { weightKg: currentKg, heightCm: profile.heightCm, ageYears: age, sex: profile.sex, activityLevel: profile.activityLevel };
  const result = calcTDEE(inputs);
  // The unrounded BMR, so this gate agrees exactly with resolveBaseTargets at the edge.
  const adaptiveKcal = profile.adaptiveMaintenanceKcal;
  const usable = adaptiveKcal != null && isAdaptiveUsable(profile, calcBMR(inputs));
  const basis = profile.calorieBasis ?? 'formula';
  const rate = (lb: number) => (unit === 'IMPERIAL' ? `${lb} lb` : `${(lb * 0.4536).toFixed(2)} kg`);
  const options = [
    { label: `Lose ${rate(1)} a week`, value: result.targets.moderateLoss },
    { label: `Lose ${rate(0.5)} a week`, value: result.targets.mildLoss },
    { label: 'Hold steady', value: result.targets.maintain },
    { label: `Gain ${rate(0.5)} a week`, value: result.targets.mildGain },
    { label: `Gain ${rate(1)} a week`, value: result.targets.moderateGain },
  ];

  return (
    <View style={{ marginTop: space[6] }}>
      {header}
      <Segmented
        options={[{ key: 'formula', label: 'By formula' }, { key: 'adaptive', label: 'From your logs' }]}
        value={basis}
        onChange={(key) => setProfile(key === 'adaptive' ? { calorieBasis: 'adaptive', calorieGoal: null } : { calorieBasis: 'formula' })}
        style={{ marginBottom: space[3] }}
      />
      {basis === 'formula' ? (
        <>
          <TileGrid>
            <StatTile label="On a normal day" value={thousands(result.tdee)} accent />
            <StatTile label="Lying still" value={thousands(result.bmr)} />
          </TileGrid>
          <FsText variant="caption" style={{ marginTop: space[2], marginBottom: space[2] }}>How active are you? {ACTIVITY_DESCRIPTIONS[profile.activityLevel]}</FsText>
          <View style={styles.chips}>
            {ACTIVITIES.map((a) => <Chip key={a} label={activityLabel(a)} selected={profile.activityLevel === a} onPress={() => setProfile({ activityLevel: a })} />)}
          </View>
          <View style={{ marginTop: space[4] }}>
            {options.map((o, i) => (
              <ChoiceRow key={o.label} first={i === 0} title={o.label} selected={profile.calorieGoal === o.value} onPress={() => setProfile({ calorieGoal: o.value })}
                action={<FsText variant="body" style={{ color: colors.muted }}>{thousands(o.value)}</FsText>} />
            ))}
          </View>
        </>
      ) : usable ? (
        <>
          <TileGrid>
            <StatTile label="You really burn" value={thousands(adaptiveKcal!)} accent />
            <StatTile label="So eat" value={thousands(deficitAdjustedTarget(profile, adaptiveKcal!) ?? adaptiveKcal!)} />
          </TileGrid>
          <FsText variant="body" style={{ color: colors.muted, marginTop: space[2] }}>
            Worked out from {profile.adaptiveMaintenanceLoggedDays ?? 0} days of your food and weigh-ins. It keeps itself up to date. The formula says {thousands(result.tdee)}.
          </FsText>
        </>
      ) : (
        <FsText variant="body" style={{ color: colors.muted }}>
          After two to four weeks of logging food and weight, this uses what your body really does. Until then it goes by the formula, {thousands(result.tdee)} a day.
        </FsText>
      )}
      <SourcesLink style={{ marginTop: space[3] }} />
    </View>
  );
}

function Nutrients({ profile }: { profile: Profile }) {
  const setProfile = useSettingsStore((s) => s.setProfile);
  const [open, setOpen] = useState(false);
  const goals = profile.nutrientGoals ?? [];
  const add = (key: string) => { setOpen(false); if (!goals.some((g) => g.key === key)) setProfile({ nutrientGoals: [...goals, defaultGoalFor(key)] }); };
  const patch = (key: string, p: Partial<NutrientGoal>) => setProfile({ nutrientGoals: goals.map((g) => (g.key === key ? { ...g, ...p } : g)) });
  const remove = (key: string) => setProfile({ nutrientGoals: goals.filter((g) => g.key !== key) });
  return (
    <View style={{ marginTop: space[6] }}>
      <SectionHeader title="Other nutrients" action={<Button small variant="soft" icon={Plus} title="Add" onPress={() => setOpen(true)} />} />
      {goals.length === 0 && <FsText variant="body" style={{ color: colors.muted }}>Keep an eye on fiber, sodium, vitamins or anything else.</FsText>}
      {goals.map((g, i) => {
        const meta = nutrientMeta(g.key);
        return (
          <Row
            key={g.key}
            first={i === 0}
            title={meta?.label ?? g.key}
            sub={g.direction === 'limit' ? 'At most (tap to switch)' : 'At least (tap to switch)'}
            onPress={() => patch(g.key, { direction: g.direction === 'limit' ? 'goal' : 'limit' })}
            right={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                <StepperField value={g.target} unit={meta?.unit ?? ''} onCommit={(n) => patch(g.key, { target: n })} step={meta?.unit === 'mg' ? 50 : meta?.unit === 'µg' ? 10 : 1} min={0} max={100000} />
                <Pressable onPress={() => remove(g.key)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove ${meta?.label ?? g.key}`}><X color={colors.muted} size={17} /></Pressable>
              </View>
            }
          />
        );
      })}
      <BottomSheet visible={open} onClose={() => setOpen(false)}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space[2] }}>
          <FsText variant="h1" style={{ flex: 1 }}>Add a nutrient</FsText>
          <IconButton icon={X} label="Close" onPress={() => setOpen(false)} />
        </View>
        <SheetScroll style={{ flexShrink: 1 }} showsVerticalScrollIndicator={false}>
          {ALL_NUTRIENTS.filter((n) => !goals.some((g) => g.key === n.key)).map((n, i) => (
            <Row key={n.key} first={i === 0} title={n.label} right={<FsText variant="caption">{n.unit}</FsText>} onPress={() => add(n.key)} />
          ))}
        </SheetScroll>
      </BottomSheet>
    </View>
  );
}

function TrainingGoal({ profile }: { profile: Profile }) {
  const setProfile = useSettingsStore((s) => s.setProfile);
  const n = profile.weeklySessionTarget ?? 4;
  return (
    <>
      <StepperField big value={n} note={n === 1 ? 'workout a week' : 'workouts a week'} onCommit={(v) => setProfile({ weeklySessionTarget: v })} min={1} max={7} />
      <View style={styles.days}>
        {Array.from({ length: 7 }, (_, i) => (
          <Pressable key={i} onPress={() => setProfile({ weeklySessionTarget: i + 1 })} accessibilityRole="button" accessibilityLabel={`${i + 1} a week`} style={[styles.day, i < n && { backgroundColor: colors.primary }]} />
        ))}
      </View>
      <FsText variant="body" style={{ color: colors.muted, textAlign: 'center' }}>
        {n >= 6 ? 'That’s a lot. Make sure a few of them are easy ones.' : n >= 3 ? 'Enough to hit every muscle about twice.' : 'Full body workouts get the most out of fewer days.'}
      </FsText>
    </>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  phase: { backgroundColor: colors.surface, ...cardGlow(), borderRadius: radius.lg, padding: 18, gap: 4, marginBottom: space[5] },
  split: { flexDirection: 'row', height: 40, gap: 3, marginBottom: space[2] },
  dot: { width: 10, height: 10, borderRadius: 5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginTop: space[2] },
  days: { flexDirection: 'row', gap: 6, marginVertical: space[5] },
  day: { flex: 1, height: 56, borderRadius: radius.md, backgroundColor: colors.surface },
}));
