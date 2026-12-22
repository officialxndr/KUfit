import { useCallback, useState } from 'react';
import { View, Alert } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { Card, FsText, Button } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { Bars, Columns, Hero, MacroRow, Meter, type Bar } from '@/components/mono';
import { DateRangeBar } from '@/components/DateRangeBar';
import { foodRepo } from '@/lib/repositories/FoodRepo';
import { resolveBaseTargets, deficitAdjustedTarget } from '@/lib/targets';
import { computeAdaptiveMaintenance, type MaintResult } from '@/lib/adaptiveMaintenance';
import { useDateRange } from '@/lib/useDateRange';
import { usePullRefresh } from '@/stores/refreshStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { type } from '@/theme/text';
import { colors, space } from '@/theme/tokens';
import { addDays, todayLocal } from '@/lib/date';

const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const MAX_BARS = 30; // bucket the calorie bars beyond this so long ranges stay readable
const REF = { fiber: 30, sugar: 50, saturatedFat: 20, sodium: 2300 };

export function FoodTrends() {
  const profile = useSettingsStore((s) => s.profile);
  const setProfile = useSettingsStore((s) => s.setProfile);
  const range = useDateRange('week');
  const { fromIso, endIso, days } = range;
  const [cals, setCals] = useState<number[]>([]);
  const [loggedDays, setLoggedDays] = useState(0);
  const [avgCalories, setAvgCalories] = useState(0);
  const [macroAvg, setMacroAvg] = useState({ protein: 0, carbs: 0, fat: 0 });
  const [nutrientAvg, setNutrientAvg] = useState({ fiber: 0, sugar: 0, saturatedFat: 0, sodium: 0 });
  const [maint, setMaint] = useState<MaintResult | null>(null);

  const refresh = useCallback(() => {
    const n = foodRepo.getRangeNutrition(fromIso, endIso);
    setLoggedDays(n.days);
    setAvgCalories(Math.round(n.avgCalories));
    setMacroAvg({ protein: n.avgProtein, carbs: n.avgCarbs, fat: n.avgFat });
    setNutrientAvg({ fiber: n.avgFiber, sugar: n.avgSugar, saturatedFat: n.avgSaturatedFat, sodium: n.avgSodium });
    setMaint(computeAdaptiveMaintenance(fromIso, endIso));

    // Per-day calories → bars, bucketed (averaged) past MAX_BARS so a year fits.
    const byDate = new Map(foodRepo.getDailyCalories(fromIso, endIso).map((r) => [r.date, r.calories]));
    const per: number[] = [];
    for (let i = 0; i < days; i++) per.push(byDate.get(addDays(fromIso, i)) ?? 0);
    if (days <= MAX_BARS) {
      setCals(per);
    } else {
      const buckets = MAX_BARS;
      const sum = new Array(buckets).fill(0);
      const cnt = new Array(buckets).fill(0);
      per.forEach((v, i) => { if (!v) return; const b = Math.min(buckets - 1, Math.floor((i / days) * buckets)); sum[b] += v; cnt[b] += 1; });
      setCals(sum.map((s, i) => (cnt[i] ? s / cnt[i] : 0)));
    }
  }, [fromIso, endIso, days]);

  useFocusEffect(refresh);
  usePullRefresh(refresh);

  const nutrientGoals = profile.nutrientGoals ?? [];
  const targetFor = (key: string, fallback: number) => nutrientGoals.find((g) => g.key === key)?.target ?? fallback;

  const targets = resolveBaseTargets(profile); // window goal line = base target (burn is per-day, added on the day)
  const goal = targets.calorieTarget ?? 0;

  const imperial = profile.unitSystem === 'IMPERIAL';
  const wUnit = imperial ? 'lb' : 'kg';
  const toWeight = (kg: number) => (imperial ? kg * 2.20462 : kg);
  const fmt1 = (n: number) => (Math.round(n * 10) / 10).toString();
  // The formula TDEE always reflects *today's* weight, so only compare it to the empirical
  // number when the window includes today (else it's an apples-to-oranges historical mismatch).
  const windowHasToday = endIso >= todayLocal();

  // One-time apply: freeze the calculated maintenance (with the goal deficit applied) as the
  // manual calorie goal. Turns off the continuous 'adaptive' basis so the number stays put.
  const applyAsTarget = () => {
    if (!maint || !maint.ok) return;
    const target = deficitAdjustedTarget(profile, maint.maintenance);
    if (target == null) {
      Alert.alert('Add your details first', 'Set your weight, height, sex and birth date so maintenance can become a calorie target.');
      return;
    }
    const diff = maint.maintenance - target;
    const adj = diff === 0 ? '' : ` ${diff > 0 ? '−' : '+'} ${Math.abs(diff).toLocaleString()} for your goal`;
    Alert.alert(
      'Set calorie target?',
      `Your calculated maintenance ${maint.maintenance.toLocaleString()} cal${adj} = ${target.toLocaleString()} cal/day. This replaces your current calorie goal.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Set target', onPress: () => setProfile({ calorieGoal: target, calorieBasis: 'formula' }) },
      ]
    );
  };

  const n = cals.length;
  const bars: Bar[] = cals.map((value, i) => {
    const d = parse(addDays(fromIso, Math.floor((i * days) / n)));
    const every = n <= 7 ? 1 : Math.ceil(n / 6);
    return {
      value, highlight: goal > 0 && value > goal * 1.02,
      label: n <= 7 ? d.toLocaleDateString(undefined, { weekday: 'narrow' }) : i % every ? '' : days <= 60 ? String(d.getDate()) : d.toLocaleDateString(undefined, { month: 'short' }),
    };
  });
  const diff = Math.round(avgCalories - goal);

  const left = (
    <>
      <Hero
        value={avgCalories}
        format={(v) => Math.round(v).toLocaleString()}
        caption="kcal a day"
        captionMuted="on average"
        side={goal > 0 ? [
          { label: 'Goal', value: goal.toLocaleString() },
          ...(avgCalories > 0 ? [{ label: diff <= 0 ? 'Under' : 'Over', value: Math.abs(diff).toLocaleString(), accent: true }] : []),
        ] : undefined}
      />
      <Bars bars={bars} height={120} line={goal} />
      <FsText variant="caption" style={{ marginTop: 8, marginBottom: space[4] }}>
        {loggedDays} of {days} days logged.{goal > 0 ? ' Highlighted bars went over your goal.' : ''}
      </FsText>
      <MacroRow items={[
        { label: 'Protein', value: macroAvg.protein, target: targets.proteinTarget },
        { label: 'Carbs', value: macroAvg.carbs, target: targets.carbsTarget },
        { label: 'Fat', value: macroAvg.fat, target: targets.fatTarget },
      ]} />
    </>
  );

  const right = (
    <>
      {/* Adaptive TDEE from intake vs. weight change */}
      <Card style={{ marginBottom: space[4] }}>
        <FsText variant="caption">What keeps you at the same weight</FsText>
        {maint?.ok ? (
          <>
            <Text style={type.display}>{maint.maintenance.toLocaleString()}<Text style={[type.body, { color: colors.muted }]}> kcal a day</Text></Text>
            {(() => {
              const mag = fmt1(Math.abs(toWeight(maint.deltaKg)));
              const held = mag === '0';
              return (
                <FsText variant="body" style={{ marginTop: 4, color: colors.muted }}>
                  You {held ? 'held steady' : `${maint.deltaKg < 0 ? 'lost' : 'gained'} ${mag} ${wUnit}`} on {Math.round(maint.avgIntake).toLocaleString()} kcal a day over {maint.spanDays} days ({maint.loggedDays} logged).
                  {windowHasToday && targets.tdee != null && (Math.abs(maint.maintenance - targets.tdee) < 25
                    ? ' That matches the formula.'
                    : ` The formula says ${targets.tdee.toLocaleString()}.`)}
                </FsText>
              );
            })()}
            <Button title="Use as my calorie target" variant="soft" onPress={applyAsTarget} style={{ marginTop: space[4] }} />
            <FsText variant="caption" style={{ marginTop: space[3] }}>To keep your target updating from this, turn on Adaptive in Goals.</FsText>
          </>
        ) : (
          <FsText variant="body" style={{ marginTop: 4 }}>
            {maint?.reason ?? 'Log food and weigh-ins for a couple of weeks and Hale works this out from your own data.'}
          </FsText>
        )}
      </Card>

      <FsText variant="h2" style={{ marginBottom: space[3] }}>Other nutrients</FsText>
      <View style={{ gap: space[4] }}>
        <NutrientBar label="Fiber" value={nutrientAvg.fiber} target={targetFor('fiber', REF.fiber)} unit="g" />
        <NutrientBar label="Sugar" value={nutrientAvg.sugar} target={targetFor('sugar', REF.sugar)} unit="g" />
        <NutrientBar label="Saturated fat" value={nutrientAvg.saturatedFat} target={targetFor('saturatedFat', REF.saturatedFat)} unit="g" />
        <NutrientBar label="Sodium" value={nutrientAvg.sodium} target={targetFor('sodium', REF.sodium)} unit="mg" />
      </View>
      <FsText variant="caption" style={{ marginTop: space[3] }}>Daily averages over the days you logged food.</FsText>
    </>
  );

  return (
    <>
      <DateRangeBar range={range} />
      <Columns left={left} right={right} />
    </>
  );
}

function NutrientBar({ label, value, target, unit }: { label: string; value: number; target: number; unit: string }) {
  return (
    <View style={{ gap: 7 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <FsText variant="body">{label}</FsText>
        <FsText variant="body">{Math.round(value).toLocaleString()}<Text style={type.caption}>{` / ${target.toLocaleString()}${unit}`}</Text></FsText>
      </View>
      <Meter value={target > 0 ? value / target : 0} />
    </View>
  );
}
