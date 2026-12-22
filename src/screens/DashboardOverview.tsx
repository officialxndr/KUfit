import { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Pressable, StyleSheet, Alert } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { AlertTriangle, ChevronRight, Droplet, Plus } from 'lucide-react-native';

import { Button, Card, FsText, IconButton, Row } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { AreaChart, Bars, Blocks, Columns, Hero, LoudPanel, MacroRow, Ticks, type Block } from '@/components/mono';
import { MilestoneProgressCard } from '@/components/MilestoneProgressCard';
import { GoalWarning } from '@/components/GoalWarning';
import { ReminderBanner } from '@/components/ReminderBanner';
import { DonationBanner } from '@/components/DonationBanner';
import { PressableScale } from '@/components/anim/PressableScale';
import { Confetti } from '@/components/anim/Confetti';
import { useMotion } from '@/lib/useMotion';
import { foodRepo } from '@/lib/repositories/FoodRepo';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { resolveTargets, goalSafetyWarning, describePace, activeCaloriesForDisplay, goalDateStat } from '@/lib/targets';
import { topDueReminder } from '@/lib/reminderStatus';
import { syncScheduledNotifications } from '@/lib/reminders';
import { useSettingsStore } from '@/stores/settingsStore';
import { useRemindersStore, type ReminderKey } from '@/stores/remindersStore';
import { useActiveCaloriesStore } from '@/stores/activeCaloriesStore';
import { useNavStore } from '@/stores/navStore';
import { useSessionStore } from '@/stores/sessionStore';
import { usePullRefresh } from '@/stores/refreshStore';
import { formatWeight, toDisplay, mlToDisplay, UNIT_LABELS, FL_OZ_ML } from '@/lib/units';
import { waterRepo } from '@/lib/repositories/WaterRepo';
import { haptic } from '@/lib/haptics';
import { pickUpNext, type UpNext } from '@/lib/upNext';
import { useRoutineStore } from '@/stores/routineStore';
import { type } from '@/theme/text';
import { colors, space, radius, themedStyles, tint } from '@/theme/tokens';
import type { FoodLog, HealthStats, MealType, WorkoutSession } from '@/types';
import { isoLocalDay } from '@/lib/date';

const DAY_MS = 86_400_000;
const WEEKDAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MEALS: { key: MealType; label: string }[] = [
  { key: 'BREAKFAST', label: 'Breakfast' }, { key: 'LUNCH', label: 'Lunch' }, { key: 'DINNER', label: 'Dinner' }, { key: 'SNACK', label: 'Snacks' },
];

const isoDate = isoLocalDay;

function fmtAge(iso: string): string {
  const days = Math.round((Date.now() - new Date(iso).getTime()) / DAY_MS);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${days}d ago`;
}

interface WeekBar {
  label: string;
  calories: number;
}

export function DashboardOverview() {
  const profile = useSettingsStore((s) => s.profile);
  const setProfile = useSettingsStore((s) => s.setProfile);
  const setSection = useNavStore((s) => s.setSection);
  const session = useSessionStore();
  const router = useRouter();
  // Subscribe so the budget re-renders when the async active-calorie value lands.
  useActiveCaloriesStore((s) => s.kcal);

  const [totals, setTotals] = useState({ calories: 0, protein: 0, carbs: 0, fat: 0 });
  const [stats, setStats] = useState<HealthStats | null>(null);
  const [logs, setLogs] = useState<FoodLog[]>([]);
  const [waterMl, setWaterMl] = useState(0);
  const [weights, setWeights] = useState<number[]>([]);
  const [upNext, setUpNext] = useState<UpNext | null>(null);
  const [week, setWeek] = useState<WeekBar[]>([]);
  const [recent, setRecent] = useState<WorkoutSession[]>([]);
  const [dueReminder, setDueReminder] = useState<ReminderKey | null>(null);
  const [celebrate, setCelebrate] = useState(false);
  const { confetti } = useMotion();

  const refresh = useCallback(() => {
    const today = new Date();
    const todayIso = isoDate(today);
    const dayTotals = foodRepo.getDayTotals(todayIso);
    const sessions = workoutRepo.getSessions(3);
    setTotals(dayTotals);
    setLogs(foodRepo.getLogs(todayIso));
    setWaterMl(waterRepo.getWaterTotal(todayIso));
    setWeights(healthRepo.getWeightTrend(30));
    setUpNext(pickUpNext());
    setStats(healthRepo.computeStats(profile.goalWeightKg, healthRepo.getActiveGoalPhase()?.endDate ?? profile.goalDate));
    setRecent(sessions);

    // Pick the top "due" reminder for the Dashboard banner from current settings.
    setDueReminder(topDueReminder(useRemindersStore.getState().reminders, {
      today: todayIso,
      todayWeekday: today.getDay(),
      nowMinutes: today.getHours() * 60 + today.getMinutes(),
      lastWeightDate: healthRepo.getLatestWeightEntry()?.date ?? null,
      lastMeasurementDate: healthRepo.getMeasurements()[0]?.date ?? null,
      lastWorkoutDate: sessions[0]?.startedAt?.slice(0, 10) ?? null,
      caloriesToday: dayTotals.calories,
    }));
    // Reconcile scheduled reminders against today's state (e.g. a "smart" food reminder
    // cancels itself once something's been logged). Safe here — the Dashboard isn't focused
    // mid-workout, so this won't cancel the rest-timer's background notification.
    syncScheduledNotifications(useRemindersStore.getState().reminders);

    // Last 7 days of calories (oldest → today), filling gaps with 0.
    const from = isoDate(new Date(today.getTime() - 6 * DAY_MS));
    const byDate = new Map(foodRepo.getDailyCalories(from, todayIso).map((r) => [r.date, r.calories]));
    const bars: WeekBar[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today.getTime() - i * DAY_MS);
      bars.push({ label: WEEKDAY[d.getDay()], calories: byDate.get(isoDate(d)) ?? 0 });
    }
    setWeek(bars);

    useNavStore.getState().setStreak(foodRepo.getLoggingStreak(todayIso));
    useActiveCaloriesStore.getState().refresh(profile.activeCalorieSource);
  }, [profile.goalWeightKg, profile.goalDate, profile.activeCalorieSource]);

  useFocusEffect(refresh);
  usePullRefresh(refresh);

  // One-time nudge to switch to maintain once the 7-day average reaches the goal.
  // Gated on the trend avg (not a single weigh-in), no active phase, and a per-goal
  // flag so it never nags or re-fires unless a new goal weight is set.
  useEffect(() => {
    const gw = profile.goalWeightKg;
    const avg = stats?.avg7;
    if (gw == null || avg == null) return;
    if (profile.goalType !== 'LOSE' && profile.goalType !== 'GAIN') return;
    if (profile.maintainPromptedFor === gw) return;
    if (healthRepo.getActiveGoalPhase()) return;
    const reached = profile.goalType === 'LOSE' ? avg <= gw : avg >= gw;
    if (!reached) return;
    const showPrompt = () => Alert.alert(
      'Goal weight reached 🎉',
      `Your 7-day average (${formatWeight(avg, profile.unitSystem)}) is at your goal. Switch to maintain to hold it here?`,
      [
        { text: 'Keep going', onPress: () => setProfile({ maintainPromptedFor: gw }) },
        { text: 'Switch to maintain', onPress: () => setProfile({ goalType: 'MAINTAIN', maintainPromptedFor: gw }) },
      ]
    );
    // Big win — let the confetti land before the prompt interrupts it.
    if (confetti) { setCelebrate(true); setTimeout(showPrompt, 700); }
    else showPrompt();
  }, [stats]);

  const targets = resolveTargets(profile);
  const goalStat = goalDateStat(stats, profile.goalDateMode);
  const goal = targets.calorieTarget ?? 0;
  const left = Math.round(goal - totals.calories);
  const system = profile.unitSystem;

  // The day as blocks: what each meal took, then the open slot for what is left.
  const mealCals = (k: MealType) => logs.filter((l) => l.meal === k).reduce((s, l) => s + logCalories(l), 0);
  const nextMeal = nextMealOf(logs);
  const blocks: Block[] = [
    ...MEALS.map((m) => ({ key: m.key as string, label: m.label, value: mealCals(m.key) })),
    ...(goal > 0 && left > 0
      ? [{ key: 'ADD', label: MEALS.find((m) => m.key === nextMeal)!.label, value: left, open: true }]
      : [{ key: 'ADD', label: 'Add food', value: Math.max(totals.calories * 0.25, 1), display: ' ', open: true }]),
  ];
  const onBlock = (k: string) => {
    if (k === 'ADD') router.push({ pathname: '/add-food', params: { meal: nextMeal, date: isoDate(new Date()) } });
    else setSection('food', 'today');
  };
  const cup = system === 'IMPERIAL' ? 8 * FL_OZ_ML : 250;
  const addWater = () => { waterRepo.addWater(isoDate(new Date()), cup); haptic.tap(); setWaterMl(waterRepo.getWaterTotal(isoDate(new Date()))); };
  const startNext = () => {
    if (session.active) { router.push('/session'); return; }
    if (!upNext) { session.startEmpty(); router.push('/session'); return; }
    if (upNext.routineId) useRoutineStore.getState().markDone(upNext.routineId, upNext.template.id);
    session.startFromTemplate(upNext.template.id, upNext.template.name);
    router.push('/session');
  };

  const weeklyChange = stats?.weeklyChange ?? null;
  const showPace = stats?.dailyCalorieDelta != null && !stats.onTrack && profile.showCoachingNudges;
  const pace = showPace
    ? describePace(stats!.dailyCalorieDelta!, (stats!.requiredWeeklyRate ?? 0) >= 0 ? 'lose' : 'gain')
    : null;
  const safetyWarning = goalSafetyWarning(profile, stats?.current?.weightKg ?? null);

  const onReminderPress = () => {
    switch (dueReminder) {
      case 'measurements': router.push('/measurements'); break;
      case 'weight': router.push('/log-weight'); break;
      case 'food': setSection('food', 'today'); break;
      case 'workout': session.startEmpty(); router.push('/session'); break;
    }
  };
  const onReminderDismiss = () => {
    if (!dueReminder) return;
    useRemindersStore.getState().dismissBanner(dueReminder, isoDate(new Date()));
    setDueReminder(null);
  };

  const food = (
    <>
      {goal > 0 ? (
        <Hero
          value={Math.abs(left)}
          format={(n) => Math.round(n).toLocaleString()}
          caption={left >= 0 ? 'kcal left' : 'kcal over'}
          side={[
            { label: 'Eaten', value: Math.round(totals.calories).toLocaleString() },
            { label: activeCaloriesForDisplay(profile) > 0 ? 'Goal + burned' : 'Goal', value: Math.round(goal).toLocaleString() },
          ]}
        />
      ) : (
        <Hero value={totals.calories} format={(n) => Math.round(n).toLocaleString()} caption="kcal eaten today" />
      )}
      <Blocks blocks={blocks} onPress={onBlock} />
      <MacroRow items={[
        { label: 'Protein', value: totals.protein, target: targets.proteinTarget },
        { label: 'Carbs', value: totals.carbs, target: targets.carbsTarget },
        { label: 'Fat', value: totals.fat, target: targets.fatTarget },
      ]} />
      {profile.trackWater && (
        <Card style={styles.water}>
          <Droplet color={colors.primary} size={18} />
          <Text style={type.body}>
            {mlToDisplay(waterMl, system)}
            <Text style={[type.body, { color: colors.muted }]}>{` of ${mlToDisplay(profile.waterGoalMl, system)} ${UNIT_LABELS[system].volume}`}</Text>
          </Text>
          <Ticks value={profile.waterGoalMl > 0 ? waterMl / profile.waterGoalMl : 0} count={10} style={{ flex: 1 }} />
          <IconButton icon={Plus} label="Add a cup of water" onPress={addWater} size={36} style={{ backgroundColor: colors.surfaceHigh }} />
        </Card>
      )}
    </>
  );

  const rest = (
    <>
      <LoudPanel>
        <Text style={[type.body, styles.onLoud]}>{session.active ? 'In progress' : upNext ? 'Up next' : 'Ready when you are'}</Text>
        <Text numberOfLines={2} style={[type.display, styles.onLoud, { marginTop: 2, marginBottom: 10 }]}>
          {session.active ? session.name || 'Workout' : upNext ? upNext.template.name : 'Train'}
        </Text>
        {!session.active && upNext?.lines.map((l) => (
          <View key={l.name} style={styles.loudRow}>
            <Text numberOfLines={1} style={[type.body, styles.onLoud, { flex: 1 }]}>{l.name}</Text>
            <Text style={[type.body, styles.onLoud]}>{l.sets}</Text>
          </View>
        ))}
        {!session.active && !upNext && (
          <Text style={[type.body, styles.onLoud]}>Start an empty workout, or save a template and it will wait for you here.</Text>
        )}
        <Button
          title={session.active ? 'Continue' : 'Start'}
          onPress={startNext}
          style={{ marginTop: 18, backgroundColor: colors.onPrimary }}
          textColor={colors.primary}
        />
      </LoudPanel>

      <View style={styles.pair}>
        <PressableScale style={{ flex: 1 }} onPress={() => setSection('health', 'weight')}>
          <Card style={styles.tile}>
            <FsText variant="caption">Weight</FsText>
            <Text numberOfLines={1} adjustsFontSizeToFit style={type.h1}>
              {stats?.current ? toDisplay(stats.current.weightKg, system) : '–'}
              {weeklyChange != null && Math.abs(weeklyChange) >= 0.05 && (
                <Text style={[type.caption, { color: colors.primary }]}>{`  ${weeklyChange > 0 ? '+' : '−'}${toDisplay(Math.abs(weeklyChange), system)}`}</Text>
              )}
            </Text>
            <View style={{ flex: 1, justifyContent: 'flex-end' }}>
              {weights.length > 1
                ? <AreaChart points={weights.map((y) => ({ y }))} height={48} fill={false} strokeWidth={2.5} />
                : <FsText variant="caption">Log a weigh-in to start your trend.</FsText>}
            </View>
          </Card>
        </PressableScale>
        <PressableScale style={{ flex: 1 }} onPress={() => setSection('food', 'trends')}>
          <Card style={styles.tile}>
            <FsText variant="caption" style={{ marginBottom: 8 }}>Last 7 days</FsText>
            <View style={{ flex: 1, justifyContent: 'flex-end' }}>
              <Bars bars={week.map((b, i) => ({ label: b.label, value: b.calories, highlight: i === week.length - 1 }))} height={62} line={goal} />
            </View>
          </Card>
        </PressableScale>
      </View>

      <MilestoneProgressCard compact />
      <GoalWarning message={safetyWarning} />

      {pace && (
        <Pressable onPress={() => setSection('health', 'weight')}>
          <Card style={{ marginBottom: space[3] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], marginBottom: 4 }}>
              <AlertTriangle color={colors.warning} size={17} />
              <FsText variant="bodyMedium" style={{ flex: 1 }}>{pace.title}</FsText>
              <ChevronRight color={colors.muted} size={18} />
            </View>
            <FsText variant="caption">{pace.message}</FsText>
          </Card>
        </Pressable>
      )}

      {recent.length > 0 && (
        <View style={{ marginTop: space[2] }}>
          <View style={styles.listHead}>
            <FsText variant="cardTitle">Recent workouts</FsText>
            <Pressable onPress={() => setSection('workout', 'history')} hitSlop={10}>
              <FsText variant="body" style={{ color: colors.primary }}>See all</FsText>
            </Pressable>
          </View>
          {recent.map((w, i) => <Row key={w.id} first={i === 0} title={w.name} right={<FsText variant="caption">{fmtAge(w.startedAt)}</FsText>} />)}
        </View>
      )}
      {goalStat.value !== '—' && (
        <Row title={goalStat.label} value={goalStat.value} first={recent.length === 0} onPress={() => setSection('health', 'weight')} />
      )}
    </>
  );

  return (
    <>
      {celebrate && confetti && <Confetti onDone={() => setCelebrate(false)} />}
      {dueReminder && (
        <ReminderBanner reminderKey={dueReminder} onPress={onReminderPress} onDismiss={onReminderDismiss} />
      )}
      <Columns left={food} right={rest} />
      <DonationBanner />
    </>
  );
}

const logCalories = (l: FoodLog) =>
  (l.foodItem ? l.foodItem.calories : l.custom ? l.custom.calories : l.recipe?.nutrition?.perServingCalories ?? 0) * l.servingQty;

/** The meal you'd most likely log next: the first empty one that fits the time of day. */
function nextMealOf(logs: FoodLog[]): MealType {
  const has = (m: MealType) => logs.some((l) => l.meal === m);
  const h = new Date().getHours();
  if (h < 11 && !has('BREAKFAST')) return 'BREAKFAST';
  if (h < 16 && !has('LUNCH')) return 'LUNCH';
  if (h >= 16 && !has('DINNER')) return 'DINNER';
  return 'SNACK';
}

const styles = themedStyles(() => StyleSheet.create({
  onLoud: { color: colors.onPrimary },
  loudRow: { flexDirection: 'row', gap: space[3], paddingVertical: 4 },
  water: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingLeft: 16, paddingRight: 10, marginBottom: space[3] },
  pair: { flexDirection: 'row', gap: 10, marginBottom: space[3] },
  tile: { flex: 1, minHeight: 142, padding: 16 },
  listHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
}));
