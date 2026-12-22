import { useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { FsText, Button, Segmented } from '@/components/ui';
import { Hero } from '@/components/mono';
import { FormPage, NumberRow } from '@/components/ui/form';
import { DateField } from '@/components/DateField';
import { SourcesLink } from '@/components/SourcesLink';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { syncBodyFatGoalWeight } from '@/lib/goalWeight';
import { useSettingsStore } from '@/stores/settingsStore';
import { ageFromBirthDate } from '@/lib/targets';
import { toKg, toDisplay, UNIT_LABELS } from '@/lib/units';
import {
  SKINFOLD_SITES,
  SKINFOLD_SITE_INFO,
  skinfoldBodyFat,
  type SkinfoldMethod,
  type SkinfoldSex,
  type SkinfoldFolds,
} from '@/lib/skinfold';
import { haptic } from '@/lib/haptics';
import { space } from '@/theme/tokens';
import { todayLocal } from '@/lib/date';

const today = todayLocal;
const num = (s: string) => Number(s.trim().replace(',', '.'));
const round1 = (n: number) => Math.round(n * 10) / 10;

type StoredSkinfold = { method: SkinfoldMethod; sex: SkinfoldSex; folds: SkinfoldFolds };

/**
 * Skinfold-caliper body-fat entry. The user picks a method (Jackson–Pollock 3- or 7-site)
 * + sex, pinches the required sites (mm), and we compute body-fat % (density → Siri). It's
 * saved as a weigh-in marked source 'CALIPER', with the raw folds kept in `skinfoldJson` so
 * the reading can be reopened and edited. Flows through the Body card + goal weight like any
 * measured body-fat value (`computeBodyFatView`), so no resolver change is needed.
 */
export default function LogSkinfold() {
  const router = useRouter();
  const profile = useSettingsStore((s) => s.profile);
  const unit = profile.unitSystem;
  const wLabel = UNIT_LABELS[unit].weight;

  // `?date=YYYY-MM-DD` reopens an existing caliper reading for editing.
  const params = useLocalSearchParams<{ date?: string }>();
  const editDate = typeof params.date === 'string' ? params.date : null;
  const entry = useMemo(() => (editDate ? healthRepo.getWeightEntryByDate(editDate) : null), [editDate]);
  const prefill = useMemo<StoredSkinfold | null>(() => {
    if (!entry?.skinfoldJson) return null;
    try { return JSON.parse(entry.skinfoldJson) as StoredSkinfold; } catch { return null; }
  }, [entry]);
  const editing = !!prefill;

  const profileSex: SkinfoldSex | null =
    profile.sex === 'MALE' || profile.sex === 'FEMALE' ? profile.sex : null;
  const latest = useMemo(() => healthRepo.getLatestWeightEntry(), []);

  const [date, setDate] = useState<string>(editDate ?? today());
  const [method, setMethod] = useState<SkinfoldMethod>(prefill?.method ?? 'JP3');
  const [sex, setSex] = useState<SkinfoldSex | null>(prefill?.sex ?? profileSex);
  const [weight, setWeight] = useState<string>(() => {
    const kg = entry?.weightKg ?? latest?.weightKg ?? null;
    return kg != null ? String(round1(toDisplay(kg, unit))) : '';
  });
  const [folds, setFolds] = useState<Record<string, string>>(() => {
    const o: Record<string, string> = {};
    if (prefill?.folds) for (const [k, v] of Object.entries(prefill.folds)) o[k] = String(v);
    return o;
  });

  // Age drives the JP regression. Prefer the profile's birth date; fall back to a manual field.
  const profileAge = ageFromBirthDate(profile.birthDate);
  const [ageInput, setAgeInput] = useState('');
  const age = profileAge ?? (ageInput.trim() ? num(ageInput) : null);

  const sites = sex ? SKINFOLD_SITES[method][sex] : [];
  const setFold = (site: string, v: string) => setFolds((f) => ({ ...f, [site]: v }));

  const foldsNum = useMemo<SkinfoldFolds>(() => {
    const o: SkinfoldFolds = {};
    for (const site of sites) {
      const v = num(folds[site] ?? '');
      if (folds[site]?.trim() && Number.isFinite(v) && v > 0) o[site] = v;
    }
    return o;
  }, [folds, sites]);

  const foldSumMm = sites.reduce((s, site) => s + (foldsNum[site] ?? 0), 0);
  const bf = sex ? skinfoldBodyFat(method, sex, foldsNum, age) : null;

  const save = () => {
    if (!sex) return Alert.alert('Pick a formula', 'The formula differs between men and women.');
    if (age == null || !(age > 0)) return Alert.alert('Age needed', 'Set your birth date in Settings, or enter your age below.');
    const w = num(weight);
    if (!w || w <= 0) return Alert.alert('Enter a weight', 'A weight is required to log the reading.');
    if (!date) return Alert.alert('Pick a date', 'Choose the date of your measurement.');
    const value = skinfoldBodyFat(method, sex, foldsNum, age);
    if (value == null) {
      return Alert.alert('Fill in every spot', `The formula needs all ${sites.length} folds.`);
    }
    healthRepo.logSkinfold({
      date,
      weightKg: toKg(w, unit),
      bodyFat: round1(value),
      skinfoldJson: JSON.stringify({ method, sex, folds: foldsNum } satisfies StoredSkinfold),
    });
    syncBodyFatGoalWeight(); // a caliper reading is a fresh body-fat baseline → refresh a body-fat-mode goal
    haptic.success();
    router.back();
  };

  return (
    <FormPage title={editing ? 'Edit calipers' : 'Calipers'} onClose={() => router.back()} footer={<Button title={editing ? 'Save' : 'Save body fat'} onPress={save} />}>
      <Hero
        value={bf != null ? round1(bf).toFixed(1) : '–'}
        suffix={bf != null ? '%' : undefined}
        caption="body fat"
        captionMuted={bf == null ? 'Fill in every spot to see it' : 'Give or take 3 to 4%'}
        side={foldSumMm > 0 ? [{ label: 'All folds', value: `${round1(foldSumMm)} mm` }] : undefined}
      />
      <Segmented value={method} onChange={setMethod} options={[{ key: 'JP3', label: '3 spots' }, { key: 'JP7', label: '7 spots' }]} />
      <Segmented value={sex ?? ''} onChange={(k) => setSex(k as SkinfoldSex)} options={[{ key: 'MALE', label: 'Male formula' }, { key: 'FEMALE', label: 'Female formula' }]} style={{ marginTop: space[2] }} />

      <View style={{ marginTop: space[4] }}>
        {sites.length === 0
          ? <FsText variant="body">Pick a formula to see where to pinch.</FsText>
          : sites.map((site, i) => (
            <NumberRow key={site} first={i === 0} label={SKINFOLD_SITE_INFO[site].label} note={SKINFOLD_SITE_INFO[site].hint} value={folds[site] ?? ''} onChangeText={(v) => setFold(site, v)} unit="mm" />
          ))}
        <NumberRow label="Weight" value={weight} onChangeText={setWeight} unit={wLabel} />
        {profileAge == null && <NumberRow label="Age" value={ageInput} onChangeText={setAgeInput} unit="yr" />}
      </View>
      <View style={{ marginTop: space[3] }}>
        <DateField value={date} onChange={(v) => setDate(v ?? today())} placeholder="Pick a date" maxYear={new Date().getFullYear()} />
      </View>
      <FsText variant="caption" style={{ marginTop: space[3] }}>
        Uses the Jackson–Pollock formula{profileAge != null ? ` and your age, ${profileAge}` : ''}. Pinch the same way each time so your numbers compare.
      </FsText>
      <SourcesLink />
    </FormPage>
  );
}
