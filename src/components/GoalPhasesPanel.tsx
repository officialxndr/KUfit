import { useEffect, useState } from 'react';
import { View, StyleSheet, Alert } from 'react-native';
import { Plus } from 'lucide-react-native';

import { Meter } from '@/components/mono';
import { SwipeToDelete } from '@/components/SwipeToDelete';
import { FsText, Button, Segmented } from '@/components/ui';
import { FormPage, NameInput, NumberRow } from '@/components/ui/form';
import { GoalWarning } from '@/components/GoalWarning';
import { DateField } from '@/components/DateField';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { safeRateWarning, MIN_SAFE_CALORIES } from '@/lib/tdee';
import { useSettingsStore } from '@/stores/settingsStore';
import { toKg, formatWeight, UNIT_LABELS } from '@/lib/units';
import { colors, radius, space, themedStyles, cardGlow } from '@/theme/tokens';
import type { GoalPhase, GoalType } from '@/types';
import { parseLocalDay, shortDate, todayLocal } from '@/lib/date';

const GOALS: { key: GoalType; label: string }[] = [{ key: 'LOSE', label: 'Lose' }, { key: 'MAINTAIN', label: 'Hold' }, { key: 'GAIN', label: 'Gain' }];
const daysBetween = (a: string, b: string) => Math.round((parseLocalDay(b).getTime() - parseLocalDay(a).getTime()) / 864e5);
const todayIso = todayLocal;
const isActive = (p: GoalPhase) => {
  const t = todayIso();
  return p.startDate <= t && p.endDate >= t;
};

/**
 * Goal Phases / Cycles editor body. Rendered both as a standalone route
 * (`app/goal-phases.tsx`) and as a sub-page **inside** the Goals modal — so the
 * back arrow returns to wherever it was opened from (`onBack`).
 */
export function GoalPhasesPanel({ onBack }: { onBack: () => void }) {
  const unit = useSettingsStore((s) => s.profile.unitSystem);
  const [phases, setPhases] = useState<GoalPhase[]>([]);
  const [creating, setCreating] = useState(false);

  // form state
  const [name, setName] = useState('');
  const [goalType, setGoalType] = useState<GoalType>('LOSE');
  const [start, setStart] = useState(todayIso());
  const [end, setEnd] = useState('');
  const [targetWeight, setTargetWeight] = useState('');
  const [calorie, setCalorie] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');

  const refresh = () => setPhases(healthRepo.getGoalPhases());
  useEffect(() => { refresh(); }, []);

  const num = (s: string) => { const n = Number(s.trim().replace(',', '.')); return n > 0 ? n : null; };

  // Live non-blocking safety caution for the phase being created.
  const phaseTargetKg = num(targetWeight) ? toKg(num(targetWeight)!, unit) : null;
  const currentKg = healthRepo.getLatestWeightEntry()?.weightKg ?? null;
  const calVal = num(calorie);
  const phaseWarning =
    (goalType === 'LOSE'
      ? safeRateWarning(currentKg, phaseTargetKg, /^\d{4}-\d{2}-\d{2}$/.test(end) ? end : null, unit)
      : null) ??
    (calVal != null && calVal < MIN_SAFE_CALORIES
      ? `That’s under ${MIN_SAFE_CALORIES} calories a day, which is very low. A smaller cut is safer.`
      : null);

  const resetForm = () => {
    setName(''); setGoalType('LOSE'); setStart(todayIso()); setEnd('');
    setTargetWeight(''); setCalorie(''); setProtein(''); setCarbs(''); setFat('');
  };

  const save = () => {
    if (!name.trim()) return Alert.alert('Name it first', 'A short name is enough, like Spring cut.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
      return Alert.alert('When is it?', 'Pick a start and an end date.');
    }
    if (end < start) return Alert.alert('Check the dates', 'It has to end after it starts.');
    healthRepo.saveGoalPhase({
      name: name.trim(),
      goalType,
      startDate: start,
      endDate: end,
      targetWeightKg: num(targetWeight) ? toKg(num(targetWeight)!, unit) : null,
      targetBodyFat: null,
      weeklyRateKg: null,
      calorieTarget: num(calorie),
      proteinTarget: num(protein),
      carbsTarget: num(carbs),
      fatTarget: num(fat),
      cycleId: null,
    });
    resetForm();
    setCreating(false);
    refresh();
  };


  if (creating) {
    return (
      <FormPage key="new" title="New phase" back onClose={() => { setCreating(false); resetForm(); }} footer={<Button title="Save phase" onPress={save} />}>
        <NameInput value={name} onChangeText={setName} placeholder="Name it" />
        <Segmented value={goalType} onChange={setGoalType} options={GOALS} style={{ marginTop: space[3], marginBottom: space[3] }} />
        <View style={{ flexDirection: 'row', gap: space[2] }}>
          <View style={{ flex: 1 }}><DateField value={start || null} onChange={(v) => setStart(v ?? '')} placeholder="Starts" /></View>
          <View style={{ flex: 1 }}><DateField value={end || null} onChange={(v) => setEnd(v ?? '')} placeholder="Ends" /></View>
        </View>
        <View style={{ marginTop: space[3] }}>
          <NumberRow first label="Weight to reach" note="Optional" value={targetWeight} onChangeText={setTargetWeight} unit={UNIT_LABELS[unit].weight} />
          <NumberRow label="Calories a day" note="Empty works it out for you" value={calorie} onChangeText={setCalorie} placeholder="Auto" />
          <NumberRow label="Protein" value={protein} onChangeText={setProtein} unit="g" placeholder="Auto" />
          <NumberRow label="Carbs" value={carbs} onChangeText={setCarbs} unit="g" placeholder="Auto" />
          <NumberRow label="Fat" value={fat} onChangeText={setFat} unit="g" placeholder="Auto" />
        </View>
        <GoalWarning message={phaseWarning} style={{ marginTop: space[3], marginBottom: 0 }} />
      </FormPage>
    );
  }

  return (
    <FormPage key="list" title="Phases" back onClose={onBack} footer={<Button title="New phase" icon={Plus} onPress={() => setCreating(true)} />}>
      <FsText variant="body" style={{ color: colors.muted, marginBottom: space[4] }}>
        Plan a cut, a bulk or a stretch of holding steady. While a phase is running, its targets replace your usual ones.
      </FsText>
      {phases.map((p) => {
        const today = todayIso();
        const active = isActive(p);
        const total = daysBetween(p.startDate, p.endDate) + 1;
        const done = Math.max(0, Math.min(total, daysBetween(p.startDate, today) + 1));
        const facts = [
          p.targetWeightKg != null && `to ${formatWeight(p.targetWeightKg, unit)}`,
          p.calorieTarget != null && `${p.calorieTarget} calories a day`,
        ].filter(Boolean).join(', ');
        return (
          <SwipeToDelete key={p.id} onDelete={() => { healthRepo.deleteGoalPhase(p.id); refresh(); }} confirmTitle="Delete this phase?" confirmMessage={`“${p.name}” will be removed.`} marginBottom={space[2]}>
            <View style={styles.phase}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <FsText variant="caption">{GOALS.find((g) => g.key === p.goalType)?.label}{facts ? ` ${facts}` : ''}</FsText>
                <FsText variant="caption" style={active && { color: colors.primary }}>{active ? `Day ${done} of ${total}` : p.startDate > today ? 'Coming up' : 'Done'}</FsText>
              </View>
              <FsText variant="h1" style={{ marginBottom: space[2] }}>{p.name}</FsText>
              <Meter value={done / total} tone={active ? 'accent' : 'ink'} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
                <FsText variant="caption">{shortDate(p.startDate)}</FsText>
                <FsText variant="caption">{shortDate(p.endDate)}</FsText>
              </View>
            </View>
          </SwipeToDelete>
        );
      })}
    </FormPage>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  phase: { backgroundColor: colors.surface, ...cardGlow(), borderRadius: radius.lg, padding: 18 },
}));
