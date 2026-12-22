import { useCallback, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { Card, FsText, Row } from '@/components/ui';
import { Bars, Columns, HeatGrid, Hero, MacroRow, StatTile, TileGrid, type Bar } from '@/components/mono';
import { MuscleMap } from '@/components/MuscleMap';
import { DateRangeBar } from '@/components/DateRangeBar';
import { foodRepo } from '@/lib/repositories/FoodRepo';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { resolveBaseTargets, describePace, goalDateStat } from '@/lib/targets';
import { navyBodyFat, estimateBodyFat } from '@/lib/bodyComposition';
import { useDateRange } from '@/lib/useDateRange';
import { formatWeight, formatVolume } from '@/lib/units';
import { useSettingsStore } from '@/stores/settingsStore';
import { useNavStore } from '@/stores/navStore';
import { usePullRefresh } from '@/stores/refreshStore';
import { space, themedStyles } from '@/theme/tokens';
import type { GoalPhase } from '@/types';
import { isoLocalDay, addDays } from '@/lib/date';

const DAY_MS = 86_400_000;
const isoDate = isoLocalDay;
const parse = (iso: string) => new Date(`${iso}T00:00:00`);

interface ReportData {
  loggedDays: number; totalDays: number;
  avgCalories: number; avgProtein: number; avgCarbs: number; avgFat: number; calorieBars: Bar[];
  foodStreak: number; workoutStreak: number;
  workouts: number; totalVolume: number; burned: number; prCount: number;
  recentPRs: { name: string; detail: string; date: string }[];
  muscleCounts: Record<string, number>; weeklyVolume: number[]; daysActive: number;
  currentKg: number | null; windowAvg: number | null; windowChange: number | null;
  goalEta: string | null; goalTargetDate: string | null; pace: { title: string; message: string } | null;
  bf: number | null; leanKg: number | null; fatKg: number | null; bmi: number | null; ffmi: number | null;
  phase: GoalPhase | null; goalProgress: number | null; startKg: number | null; goalKg: number | null;
  scores: Map<string, number>; sets: number;
}

/** Consecutive days ending at `endMs` (the end day may be empty) present in `dayset`. */
function streakFrom(dayset: Set<string>, endMs: number): number {
  let streak = 0;
  for (let i = 0; ; i++) {
    const d = isoDate(new Date(endMs - i * DAY_MS));
    if (dayset.has(d)) streak++;
    else if (i === 0) continue;
    else break;
  }
  return streak;
}

export function DashboardReports() {
  const profile = useSettingsStore((s) => s.profile);
  const unit = profile.unitSystem;
  const setSection = useNavStore((s) => s.setSection);
  const range = useDateRange('week');
  const { fromIso, endIso, days, isCurrent, todayIso } = range;
  const [data, setData] = useState<ReportData | null>(null);

  const refresh = useCallback(() => {
    const endMs = parse(endIso).getTime();
    const fromMs = parse(fromIso).getTime();
    const current = endIso >= todayIso;

    // ── Nutrition ──
    const n = foodRepo.getRangeNutrition(fromIso, endIso);
    const daily = foodRepo.getDailyCalories(fromIso, endIso);
    const byDate = new Map(daily.map((r) => [r.date, r.calories]));
    // One bar a day for a week, otherwise the average of the logged days in each slice.
    const goalKcal = resolveBaseTargets(profile).calorieTarget ?? 0;
    const nB = days <= 7 ? days : days <= 31 ? Math.ceil(days / 3) : 12;
    const calorieBars: Bar[] = Array.from({ length: nB }, (_, b) => {
      const a = Math.floor((b * days) / nB), z = Math.floor(((b + 1) * days) / nB);
      const got: number[] = [];
      for (let i = a; i < z; i++) { const c = byDate.get(addDays(fromIso, i)); if (c) got.push(c); }
      const value = got.length ? got.reduce((x, y) => x + y, 0) / got.length : 0;
      const d = parse(addDays(fromIso, a));
      return {
        label: days <= 7 ? d.toLocaleDateString(undefined, { weekday: 'narrow' }) : days <= 31 ? (b % 2 ? '' : String(d.getDate())) : b % 2 ? '' : d.toLocaleDateString(undefined, { month: 'short' }),
        value, highlight: goalKcal > 0 && value > goalKcal * 1.02,
      };
    });

    // ── Training (within the window) ──
    const sessions = workoutRepo.getSessions(500);
    const inWindow = sessions.filter((s) => {
      const t = new Date(s.startedAt).getTime();
      return t >= fromMs && t < endMs + DAY_MS;
    });
    const workouts = inWindow.length;
    const totalVolume = inWindow.reduce((a, s) => a + (s.totalVolume ?? 0), 0);
    const burned = inWindow.reduce((a, s) => a + (s.caloriesBurned ?? 0), 0);
    let prCount = 0;
    const recentPRs: ReportData['recentPRs'] = [];
    for (const s of inWindow) {
      for (const e of s.exercises) {
        for (const st of e.sets) {
          if (st.isPersonalBest) {
            prCount++;
            if (recentPRs.length < 5) recentPRs.push({
              name: e.exercise.name,
              detail: `${formatWeight(st.weightKg, unit)} × ${st.reps}`,
              date: new Date(s.startedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
            });
          }
        }
      }
    }

    // Muscle balance — sets per group across the whole window; target scaled to the
    // window length in render, so the fade reads the same from a week to a year.
    const muscleCounts: Record<string, number> = {};
    for (const s of inWindow) {
      for (const e of s.exercises) {
        const k = (e.exercise.muscleGroup ?? '').toLowerCase();
        if (k) muscleCounts[k] = (muscleCounts[k] ?? 0) + e.sets.length;
      }
    }

    // Weekly volume, the 8 weeks ending at the window end (oldest → newest).
    const weeks = new Array(8).fill(0);
    const endMid = new Date(endMs); endMid.setHours(0, 0, 0, 0);
    for (const s of sessions) {
      const sDay = new Date(s.startedAt); sDay.setHours(0, 0, 0, 0);
      const wk = Math.floor((endMid.getTime() - sDay.getTime()) / DAY_MS / 7);
      if (wk >= 0 && wk < 8) weeks[wk] += s.totalVolume ?? 0;
    }
    const weeklyVolume = weeks.slice().reverse();

    // ── Streaks + consistency (ending at the window end) ──
    const foodDaysWindow = new Set(daily.filter((r) => r.calories > 0).map((r) => r.date));
    const workoutDays = new Set(sessions.map((s) => isoDate(new Date(s.startedAt))));
    const foodStreak = foodRepo.getLoggingStreak(endIso);
    const workoutStreak = streakFrom(workoutDays, endMs);
    const windowWorkoutDays = new Set(inWindow.map((s) => isoDate(new Date(s.startedAt))));
    const daysActive = new Set([...foodDaysWindow, ...windowWorkoutDays]).size;

    // ── Weight & body composition (as of the window end) ──
    const entriesUpTo = healthRepo.getWeightEntries('1970-01-01', endIso); // ascending
    const currentEntry = entriesUpTo[entriesUpTo.length - 1] ?? null;
    const windowEntries = entriesUpTo.filter((e) => e.date >= fromIso);
    const currentKg = currentEntry?.weightKg ?? null;
    const windowChange = windowEntries.length >= 2 ? windowEntries[windowEntries.length - 1].weightKg - windowEntries[0].weightKg : null;
    const windowAvg = windowEntries.length ? windowEntries.reduce((a, e) => a + e.weightKg, 0) / windowEntries.length : null;

    // ── Per-day activity for the consistency grid: food + weigh-in + workout that day (0–3) ──
    const gridFrom = addDays(endIso, -83);
    const weighed = new Set(entriesUpTo.map((e) => e.date));
    const ate = new Set(foodRepo.getDailyCalories(gridFrom, endIso).filter((r) => r.calories > 0).map((r) => r.date));
    const scores = new Map<string, number>();
    for (let i = 0; i < 84; i++) { const d = addDays(gridFrom, i); scores.set(d, +ate.has(d) + +weighed.has(d) + +workoutDays.has(d)); }

    let goalEta: string | null = null;
    let goalTargetDate: string | null = null;
    let pace: ReportData['pace'] = null;
    if (current) {
      const stats = healthRepo.computeStats(profile.goalWeightKg, healthRepo.getActiveGoalPhase()?.endDate ?? profile.goalDate);
      goalEta = stats.goalEta;
      goalTargetDate = stats.goalTargetDate;
      if (stats.dailyCalorieDelta != null && !stats.onTrack && profile.showCoachingNudges) {
        pace = describePace(stats.dailyCalorieDelta, (stats.requiredWeeklyRate ?? 0) >= 0 ? 'lose' : 'gain');
      }
    }

    const baseline = healthRepo.getLatestBodyFatBaseline();
    const measurement = healthRepo.getLatestMeasurementBySite();
    const navyBf = profile.navyBodyFatEnabled && measurement && profile.heightCm && (profile.sex === 'MALE' || profile.sex === 'FEMALE')
      ? navyBodyFat({ sex: profile.sex, heightCm: profile.heightCm, neckCm: measurement.neck ?? 0, waistCm: measurement.waist ?? 0, hipCm: measurement.hips })
      : null;
    let bf: number | null = null;
    if (currentEntry?.bodyFat != null) bf = currentEntry.bodyFat;
    else if (baseline?.bodyFat != null && currentKg != null) bf = estimateBodyFat(baseline.weightKg, baseline.bodyFat, currentKg);
    else if (navyBf != null) bf = navyBf;

    const fatKg = currentKg != null && bf != null ? (currentKg * bf) / 100 : null;
    const leanKg = currentKg != null && fatKg != null ? currentKg - fatKg : null;
    const hM = profile.heightCm ? profile.heightCm / 100 : null;
    const bmi = currentKg != null && hM ? currentKg / (hM * hM) : null;
    const ffmi = leanKg != null && hM ? leanKg / (hM * hM) : null;

    // ── Goals ──
    const phase = healthRepo.getActiveGoalPhase();
    const goalKg = profile.goalWeightKg;
    const startKg = entriesUpTo.length ? entriesUpTo[0].weightKg : null;
    let goalProgress: number | null = null;
    if (goalKg != null && startKg != null && currentKg != null && startKg !== goalKg) {
      goalProgress = Math.max(0, Math.min(1, (startKg - currentKg) / (startKg - goalKg)));
    }

    setData({
      loggedDays: n.days, totalDays: days, avgCalories: n.avgCalories, avgProtein: n.avgProtein,
      avgCarbs: n.avgCarbs, avgFat: n.avgFat, calorieBars, foodStreak, workoutStreak, workouts,
      totalVolume, burned, prCount, recentPRs, muscleCounts, weeklyVolume, daysActive,
      currentKg, windowAvg, windowChange, goalEta, goalTargetDate, pace, bf, leanKg, fatKg, bmi, ffmi, scores,
      sets: inWindow.reduce((a, x) => a + x.exercises.reduce((b, e) => b + e.sets.length, 0), 0),
      phase, goalProgress, startKg, goalKg,
    });
  }, [fromIso, endIso, days, todayIso, profile.goalWeightKg, profile.goalDate, profile.heightCm, profile.sex, profile.navyBodyFatEnabled, profile.showCoachingNudges, unit]);

  useFocusEffect(refresh);
  usePullRefresh(refresh);

  const targets = resolveBaseTargets(profile); // window target = base (per-day burn isn't a window constant)
  const goalStat = goalDateStat(data, profile.goalDateMode);

  if (!data) return <DateRangeBar range={range} />;
  const goal = targets.calorieTarget ?? 0;
  const diff = Math.round(data.avgCalories - goal);
  const signed = (kg: number) => `${kg < 0 ? '−' : kg > 0 ? '+' : ''}${formatWeight(Math.abs(kg), unit)}`;
  const setsTotal = data.sets;

  const left = (
    <>
      <Hero
        value={data.avgCalories}
        format={(n) => Math.round(n).toLocaleString()}
        caption="kcal a day"
        captionMuted="on average"
        side={goal > 0 && data.loggedDays > 0 ? [{ label: diff <= 0 ? 'Under goal' : 'Over goal', value: Math.abs(diff).toLocaleString(), accent: true }] : undefined}
      />
      <Bars bars={data.calorieBars} height={104} line={goal} onPress={() => setSection('food', 'trends')} />
      <FsText variant="caption" style={{ marginTop: 8, marginBottom: space[4] }}>
        {data.loggedDays} of {data.totalDays} days logged.{goal > 0 ? ` Highlighted bars went over ${goal.toLocaleString()}.` : ''}
      </FsText>
      <MacroRow items={[
        { label: 'Protein', value: data.avgProtein, target: targets.proteinTarget },
        { label: 'Carbs', value: data.avgCarbs, target: targets.carbsTarget },
        { label: 'Fat', value: data.avgFat, target: targets.fatTarget },
      ]} />
      <TileGrid>
        <StatTile label="Workouts" value={String(data.workouts)} sub={`${setsTotal} sets`} onPress={() => setSection('workout', 'stats')} />
        <StatTile label="Weight" value={data.windowChange != null ? signed(data.windowChange) : '–'} sub="this period" accent={data.windowChange != null} onPress={() => setSection('health', 'weight')} />
        <StatTile label="Records" value={String(data.prCount)} sub={data.prCount === 1 ? 'new best' : 'new bests'} />
      </TileGrid>
      <Card style={styles.card}>
        <View style={styles.between}>
          <FsText variant="cardTitle">Days logged</FsText>
          <FsText variant="caption">12 weeks</FsText>
        </View>
        <HeatGrid end={endIso} score={(d) => data.scores.get(d) ?? 0} />
        <FsText variant="caption" style={{ marginTop: space[3] }}>Food, a weigh-in and a workout each make a day brighter.</FsText>
      </Card>
      <TileGrid>
        <StatTile label="Food streak" value={`${data.foodStreak}`} sub={data.foodStreak === 1 ? 'day' : 'days'} />
        <StatTile label="Gym streak" value={`${data.workoutStreak}`} sub={data.workoutStreak === 1 ? 'day' : 'days'} />
        {data.burned > 0 && <StatTile label="Burned" value={Math.round(data.burned).toLocaleString()} sub="kcal" />}
      </TileGrid>
    </>
  );

  const right = (
    <>
      <FsText variant="h2" style={styles.head}>Training</FsText>
      <Card style={styles.card}>
        <View style={styles.between}>
          <FsText variant="cardTitle">{formatVolume(data.totalVolume, unit)}</FsText>
          <FsText variant="caption">volume, last 8 weeks below</FsText>
        </View>
        <Bars bars={data.weeklyVolume.map((v, i) => ({ label: '', value: v, highlight: i === 7 }))} height={72} showLabels={false} />
        {profile.weeklySessionTarget != null && (
          <FsText variant="caption" style={{ marginTop: space[3] }}>
            Your target is {profile.weeklySessionTarget} {profile.weeklySessionTarget === 1 ? 'session' : 'sessions'} a week.
          </FsText>
        )}
        {Object.keys(data.muscleCounts).length > 0 && (
          <View style={{ marginTop: space[4] }}><MuscleMap counts={data.muscleCounts} target={Math.round((12 * days) / 7)} /></View>
        )}
      </Card>
      {data.recentPRs.map((p, i) => <Row key={i} first={i === 0} title={p.name} sub={p.date} value={p.detail} />)}

      <FsText variant="h2" style={styles.head}>Body</FsText>
      <Row first title={isCurrent ? 'Weight now' : `Weight on ${range.fmt(endIso)}`} value={data.currentKg != null ? formatWeight(data.currentKg, unit) : '–'} onPress={() => setSection('health', 'weight')} chevron />
      {data.windowAvg != null && <Row title="Average this period" value={formatWeight(data.windowAvg, unit)} />}
      {isCurrent && goalStat.value !== '–' && <Row title={goalStat.label} value={goalStat.value} />}
      {data.bf != null && <Row title="Body fat" value={`${data.bf.toFixed(1)}%`} />}
      {data.leanKg != null && <Row title="Lean mass" value={formatWeight(data.leanKg, unit)} />}
      {data.fatKg != null && <Row title="Fat mass" value={formatWeight(data.fatKg, unit)} />}
      {data.bmi != null && <Row title="BMI" value={data.bmi.toFixed(1)} />}
      {data.ffmi != null && <Row title="FFMI" sub="Lean mass for your height" value={data.ffmi.toFixed(1)} />}
      {data.pace && <FsText variant="caption" style={{ marginTop: space[3] }}>{data.pace.title}. {data.pace.message}</FsText>}
    </>
  );

  return (
    <>
      <DateRangeBar range={range} />
      <Columns left={left} right={right} />
    </>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  card: { marginBottom: space[3] },
  between: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: space[3] },
  head: { marginTop: space[4], marginBottom: space[2] },
}));
