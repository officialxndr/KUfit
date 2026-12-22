import { useState } from 'react';
import { Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { FsText, Button, Segmented } from '@/components/ui';
import { FormPage, NameInput, NumberTile } from '@/components/ui/form';
import { DateField } from '@/components/DateField';
import { useSettingsStore, type CustomMilestone } from '@/stores/settingsStore';
import { toDisplay, toKg, UNIT_LABELS } from '@/lib/units';
import { colors, space } from '@/theme/tokens';

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const thisYear = () => new Date().getFullYear();

/**
 * Add / edit one custom milestone on the weight-progress card (Health → Weight). A
 * milestone is either a **target weight** (→ the card projects the date you'll reach it)
 * or a **target date/event** like Thanksgiving (→ the card projects the weight you'll be),
 * with an optional label. Persisted on `profile.customMilestones`.
 */
export default function CustomMilestoneEditor() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const profile = useSettingsStore((s) => s.profile);
  const setProfile = useSettingsStore((s) => s.setProfile);
  const unit = profile.unitSystem;
  const wLabel = UNIT_LABELS[unit].weight;
  const list = profile.customMilestones ?? [];
  const existing = list.find((m) => m.id === id);

  const [label, setLabel] = useState(existing?.label ?? '');
  const [kind, setKind] = useState<'weight' | 'date'>(existing?.kind ?? 'weight');
  const seedKg = existing?.kind === 'weight' ? existing.weightKg : (profile.goalWeightKg ?? 75);
  const [weightDisp, setWeightDisp] = useState(() => String(Math.round(toDisplay(seedKg, unit) * 10) / 10));
  const [date, setDate] = useState<string | null>(existing?.kind === 'date' ? existing.date : null);

  const save = () => {
    const w = Number(weightDisp.replace(',', '.'));
    if (kind === 'weight' && !(w > 0)) return Alert.alert('Enter a weight', 'Type the weight you want to reach.');
    if (kind === 'date' && !date) {
      Alert.alert('Pick a date', 'Choose the day you’re aiming for.');
      return;
    }
    const base = { id: existing?.id ?? newId(), label: label.trim() || undefined };
    const milestone: CustomMilestone = kind === 'weight'
      ? { ...base, kind: 'weight', weightKg: toKg(w, unit) }
      : { ...base, kind: 'date', date: date! };
    const next = existing ? list.map((m) => (m.id === milestone.id ? milestone : m)) : [...list, milestone];
    setProfile({ customMilestones: next });
    router.back();
  };

  const remove = () => {
    if (!existing) return;
    Alert.alert('Delete milestone?', 'It will be removed from your progress card.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: () => {
          setProfile({ customMilestones: list.filter((m) => m.id !== existing.id) });
          router.back();
        },
      },
    ]);
  };

  return (
    <FormPage title={existing ? 'Edit milestone' : 'New milestone'} onClose={() => router.back()} right={<Button title="Save" small onPress={save} />}>
      <NameInput value={label} onChangeText={setLabel} placeholder="Name it" />
      <Segmented value={kind} onChange={setKind} options={[{ key: 'weight', label: 'A weight' }, { key: 'date', label: 'A date' }]} style={{ marginTop: space[3] }} />
      <FsText variant="caption" style={{ marginTop: space[2], marginBottom: space[4] }}>
        {kind === 'weight' ? 'You’ll see the day you’re heading to reach it.' : 'A holiday or birthday, for example. You’ll see the weight you’re heading for by then.'}
      </FsText>
      {kind === 'weight'
        ? <NumberTile label="Weight" value={weightDisp} onChangeText={setWeightDisp} unit={wLabel} size={56} style={{ flex: undefined }} />
        : <DateField value={date} onChange={setDate} placeholder="Pick a date" minYear={thisYear()} maxYear={thisYear() + 5} />}
      {existing && <Button title="Delete milestone" variant="ghost" textColor={colors.danger} onPress={remove} style={{ marginTop: space[5] }} />}
    </FormPage>
  );
}
