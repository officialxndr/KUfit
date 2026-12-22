import { useMemo, useState } from 'react';
import { View, StyleSheet, Pressable, Alert, ScrollView } from 'react-native';
import { TextInput } from '@/components/ui/Text';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { Camera } from 'lucide-react-native';

import { FsText, Button, Row } from '@/components/ui';
import { FormPage, NumberRow } from '@/components/ui/form';
import { longDate, shortDate, todayLocal } from '@/lib/date';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { pickProgressPhoto, resolveProgressPhotoUri, deleteProgressPhoto } from '@/lib/progressPhoto';
import { syncBodyFatGoalWeight } from '@/lib/goalWeight';
import { useSettingsStore } from '@/stores/settingsStore';
import { toKg, toDisplay, formatWeight, UNIT_LABELS } from '@/lib/units';
import { haptic } from '@/lib/haptics';
import { colors, radius, space, themedStyles } from '@/theme/tokens';

const today = todayLocal;
const round1 = (n: number) => String(Math.round(n * 10) / 10);

export default function LogWeight() {
  const router = useRouter();
  const unit = useSettingsStore((s) => s.profile.unitSystem);

  // `?date=YYYY-MM-DD` opens an existing weigh-in for editing; no param = log today.
  const params = useLocalSearchParams<{ date?: string }>();
  const editDate = typeof params.date === 'string' ? params.date : null;
  const entry = useMemo(() => (editDate ? healthRepo.getWeightEntryByDate(editDate) : null), [editDate]);
  const editing = !!entry;

  const prefillWeight = entry ? round1(toDisplay(entry.weightKg, unit)) : '';
  const [weight, setWeight] = useState(prefillWeight);
  const [bodyFat, setBodyFat] = useState(() => (entry?.bodyFat != null ? String(entry.bodyFat) : ''));
  const [photoName, setPhotoName] = useState<string | null>(entry?.photoUri ?? null);
  const photoUri = resolveProgressPhotoUri(photoName);

  const latest = healthRepo.getLatestWeightEntry();

  const attachPhoto = async (source: 'camera' | 'library') => {
    if (!entry) return;
    const name = await pickProgressPhoto(source);
    if (!name) return;
    if (photoName) deleteProgressPhoto(photoName); // replace any previous photo
    healthRepo.setWeightPhoto(entry.id, name);
    setPhotoName(name);
    haptic.success();
  };
  const addPhoto = () =>
    Alert.alert('Add progress photo', undefined, [
      { text: 'Take photo', onPress: () => attachPhoto('camera') },
      { text: 'Choose from library', onPress: () => attachPhoto('library') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  const removePhoto = () =>
    Alert.alert('Remove photo?', 'This deletes the progress photo for this weigh-in.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => {
        if (!entry) return;
        deleteProgressPhoto(photoName);
        healthRepo.setWeightPhoto(entry.id, null);
        setPhotoName(null);
      } },
    ]);
  const openPhoto = () => { if (entry) router.push({ pathname: '/photo-compare', params: { date: entry.date } }); };

  const save = () => {
    const val = Number(weight.replace(',', '.'));
    if (!val || val <= 0) return Alert.alert('Enter your weight', 'Type a number to save it.');
    const bf = bodyFat.trim() ? Number(bodyFat.replace(',', '.')) : null;
    if (bf != null && (!Number.isFinite(bf) || bf <= 0 || bf >= 100)) {
      return Alert.alert('Body fat', 'Enter a percentage between 0 and 100, or leave it empty.');
    }
    if (editing && entry) {
      // Preserve DEXA data; clearing the field removes just the body fat. Keep the stored kg at
      // full precision when the weight field wasn't touched (e.g. editing only the body fat).
      const kg = weight === prefillWeight ? entry.weightKg : toKg(val, unit);
      healthRepo.updateWeightEntryValues(entry.id, kg, bf);
    } else {
      healthRepo.upsertWeightEntry(today(), toKg(val, unit), bf ?? undefined);
    }
    syncBodyFatGoalWeight(); // weight/body-fat changed → refresh a body-fat-mode goal weight
    haptic.success();
    router.back();
  };

  const remove = () => {
    if (!entry) return;
    Alert.alert('Delete weigh-in?', `The entry of ${longDate(entry.date)} will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteProgressPhoto(photoName); // remove the attached photo file too (live state, not the stale memoized entry)
          healthRepo.deleteWeightEntry(entry.id);
          syncBodyFatGoalWeight();
          haptic.success();
          router.back();
        },
      },
    ]);
  };

  return (
    <FormPage title={editing ? 'Edit weigh-in' : 'Log weight'} onClose={() => router.back()} footer={<Button title="Save" onPress={save} />}>
      <FsText variant="caption">
        {editing
          ? `${longDate(entry!.date)}${entry!.source === 'HEALTH' ? ', from Health' : entry!.source === 'DEXA' ? ', from a DEXA scan' : entry!.source === 'CALIPER' ? ', with calipers' : ''}`
          : latest ? `Today. Last time ${formatWeight(latest.weightKg, unit)} on ${shortDate(latest.date)}` : 'Today'}
      </FsText>
      <View style={styles.hero}>
        <TextInput
          value={weight}
          onChangeText={setWeight}
          placeholder={latest ? round1(toDisplay(latest.weightKg, unit)) : '0'}
          placeholderTextColor={colors.border}
          keyboardType="decimal-pad"
          autoFocus={!editing}
          accessibilityLabel="Weight"
          maxLength={6}
          style={styles.heroInput}
        />
        <FsText variant="h2" style={{ color: colors.muted }}>{UNIT_LABELS[unit].weight}</FsText>
      </View>
      <NumberRow first label="Body fat" note={editing ? 'Clear it to remove it' : 'Optional'} value={bodyFat} onChangeText={setBodyFat} unit="%" />

      {/* Progress photo (existing weigh-ins only): attach, view/compare, or remove. */}
      {editing && (photoUri ? (
        <View style={{ marginTop: space[4], gap: space[2] }}>
          <Pressable onPress={openPhoto} accessibilityRole="button" accessibilityLabel="Compare photos">
            <Image source={{ uri: photoUri }} style={styles.photo} contentFit="cover" />
          </Pressable>
          <View style={{ flexDirection: 'row', gap: space[2] }}>
            <Button title="Compare" variant="soft" onPress={openPhoto} style={{ flex: 1 }} />
            <Button title="Remove photo" variant="soft" onPress={removePhoto} style={{ flex: 1 }} />
          </View>
        </View>
      ) : (
        <Row title="Progress photo" sub="Stays on your phone" onPress={addPhoto} right={<Camera color={colors.muted} size={20} />} />
      ))}
      {editing && <Button title="Delete weigh-in" variant="ghost" textColor={colors.danger} onPress={remove} style={{ marginTop: space[5] }} />}
    </FormPage>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'baseline', gap: space[2], marginBottom: space[3] },
  heroInput: { flex: 1, minWidth: 0, color: colors.text, fontSize: 100, letterSpacing: -3, paddingVertical: 0, paddingHorizontal: 0 },
  photo: { width: '100%', aspectRatio: 3 / 4, borderRadius: radius.lg, backgroundColor: colors.surfaceHigh },
}));
