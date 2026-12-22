import { useCallback, useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView, Alert } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Bluetooth } from 'lucide-react-native';

import { ModalHeader } from '@/components/ModalHeader';
import { TapeMeasureView } from '@/components/TapeMeasureView';
import { Button, FsText, Row } from '@/components/ui';
import { TextInput } from '@/components/ui/Text';
import { shortDate, todayLocal } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { siteReadings, SITES, type SiteKey } from '@/lib/measureSites';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { inchesToCm } from '@/lib/units';
import { useSettingsStore } from '@/stores/settingsStore';
import { colors, PAGE_PADDING, radius, space, themedStyles } from '@/theme/tokens';
import type { BodyMeasurement } from '@/types';

/** Log today's measurements, by hand or straight from the Bluetooth tape. */
export default function MeasurementsScreen() {
  const router = useRouter();
  const imperial = useSettingsStore((s) => s.profile.unitSystem) === 'IMPERIAL';

  const [vals, setVals] = useState<Partial<Record<SiteKey, string>>>({});
  const [entries, setEntries] = useState<BodyMeasurement[]>([]);
  const [focus, setFocus] = useState<SiteKey | null>(null);
  const [tape, setTape] = useState(false);

  const refresh = useCallback(() => setEntries(healthRepo.getMeasurements()), []);
  useFocusEffect(refresh);
  const last = useMemo(() => Object.fromEntries(SITES.map((s) => [s.key, siteReadings(entries, s.key)[0]])), [entries]);
  const show = (cm: number) => (imperial ? cm / 2.54 : cm).toFixed(1);

  const save = () => {
    const filled = SITES.map((s) => ({ key: s.key, n: Number((vals[s.key] ?? '').trim().replace(',', '.')) })).filter((v) => v.n > 0);
    if (!filled.length) return Alert.alert('Nothing to save yet', 'Fill in at least one spot.');
    // Everything measured on one day belongs to one entry.
    for (const v of filled) healthRepo.upsertMeasurementSite(todayLocal(), v.key, imperial ? inchesToCm(v.n) : v.n);
    haptic.success();
    router.back();
  };

  if (tape) return <TapeMeasureView onBack={() => { setTape(false); refresh(); }} onChanged={refresh} />;

  return (
    <View style={styles.screen}>
      <ModalHeader title="Measure" onClose={() => router.back()} right={<Button title="Save" small onPress={save} />} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false}>
        <Button title="Use a Renpho tape" icon={Bluetooth} variant="soft" onPress={() => setTape(true)} style={{ marginBottom: space[4] }} />
        <FsText variant="caption" style={{ marginBottom: space[1] }}>In {imperial ? 'inches' : 'centimeters'}. Fill in as many as you like.</FsText>
        {SITES.map((s, i) => (
          <Row
            key={s.key}
            first={i === 0}
            title={s.label}
            sub={focus === s.key ? s.hint : last[s.key] ? `${show(last[s.key].cm)} on ${shortDate(last[s.key].date)}` : undefined}
            right={
              <TextInput
                value={vals[s.key] ?? ''}
                onChangeText={(t) => setVals((v) => ({ ...v, [s.key]: t }))}
                onFocus={() => setFocus(s.key)}
                keyboardType="decimal-pad"
                placeholder={last[s.key] ? show(last[s.key].cm) : '–'}
                placeholderTextColor={colors.muted}
                accessibilityLabel={s.label}
                style={[styles.input, focus === s.key && { borderColor: colors.primary }]}
              />
            }
          />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: PAGE_PADDING, paddingTop: space[2], paddingBottom: 80, width: '100%', maxWidth: 720, alignSelf: 'center' },
  input: {
    width: 104, height: 48, textAlign: 'center', fontSize: 22, color: colors.text,
    backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.surface, paddingVertical: 0,
  },
}));
