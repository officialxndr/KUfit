import { useState } from 'react';
import { Alert, View } from 'react-native';
import { useRouter } from 'expo-router';

import { FsText, Button } from '@/components/ui';
import { FormPage, NumberRow, NumberTile } from '@/components/ui/form';
import { DateField } from '@/components/DateField';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { syncBodyFatGoalWeight } from '@/lib/goalWeight';
import { useSettingsStore } from '@/stores/settingsStore';
import { toKg, UNIT_LABELS } from '@/lib/units';
import { haptic } from '@/lib/haptics';
import { colors, space } from '@/theme/tokens';
import { todayLocal } from '@/lib/date';

const today = todayLocal;
const num = (s: string) => Number(s.trim().replace(',', '.'));
const numOrNull = (s: string) => (s.trim() && Number.isFinite(num(s)) ? num(s) : null);

/**
 * Dedicated DEXA-scan entry. A scan reports the full 3-compartment breakdown
 * (fat + lean soft tissue + bone) plus visceral fat and a bone-density T-score —
 * more than a normal weigh-in. We store it as a weigh-in marked source 'DEXA' so the
 * Body subview can anchor accurate composition to it and carry the ~constant values
 * (bone, T-score) forward between scans. Fat / lean mass are derived, not entered.
 */
export default function LogDexa() {
  const router = useRouter();
  const unit = useSettingsStore((s) => s.profile.unitSystem);
  const wLabel = UNIT_LABELS[unit].weight;

  const [date, setDate] = useState<string>(today());
  const [weight, setWeight] = useState('');
  const [bodyFat, setBodyFat] = useState('');
  const [bone, setBone] = useState('');
  const [visceral, setVisceral] = useState('');
  const [tScore, setTScore] = useState('');

  const save = () => {
    const w = num(weight);
    if (!w || w <= 0) return Alert.alert('Enter a weight', 'A scan weight is required.');
    if (!date) return Alert.alert('Pick a date', 'Choose the date of your scan.');
    healthRepo.logDexaScan({
      date,
      weightKg: toKg(w, unit),
      bodyFat: numOrNull(bodyFat),
      boneMassKg: num(bone) > 0 ? toKg(num(bone), unit) : null,
      visceralFatKg: num(visceral) > 0 ? toKg(num(visceral), unit) : null,
      boneTScore: numOrNull(tScore),
    });
    syncBodyFatGoalWeight(); // a DEXA re-baselines body fat → refresh a body-fat-mode goal weight
    haptic.success();
    router.back();
  };

  return (
    <FormPage title="DEXA scan" onClose={() => router.back()} footer={<Button title="Save scan" onPress={save} />}>
      <FsText variant="body" style={{ color: colors.muted, marginBottom: space[4] }}>
        Copy the numbers from your report. Fat and lean mass are worked out for you.
      </FsText>
      <DateField value={date} onChange={(v) => setDate(v ?? today())} placeholder="Scan date" maxYear={new Date().getFullYear()} />
      <View style={{ flexDirection: 'row', gap: space[2], marginTop: space[2], marginBottom: space[3] }}>
        <NumberTile label="Weight" value={weight} onChangeText={setWeight} unit={wLabel} autoFocus />
        <NumberTile label="Body fat" value={bodyFat} onChangeText={setBodyFat} unit="%" />
      </View>
      <NumberRow first label="Bone mass" note="Bone mineral content" value={bone} onChangeText={setBone} unit={wLabel} />
      <NumberRow label="Visceral fat" value={visceral} onChangeText={setVisceral} unit={wLabel} />
      <NumberRow label="Bone density" note="T-score" value={tScore} onChangeText={setTScore} keyboardType="numbers-and-punctuation" />
      <FsText variant="caption" style={{ marginTop: space[3] }}>
        Bone barely changes, so these carry over until your next scan. Between scans, your waist shows which way visceral fat is heading.
      </FsText>
    </FormPage>
  );
}
