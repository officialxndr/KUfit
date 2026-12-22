import { useCallback, useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Bluetooth } from 'lucide-react-native';

import { MeasureSheet } from '@/components/MeasureSheet';
import { ModalHeader } from '@/components/ModalHeader';
import { TapeMeasureView } from '@/components/TapeMeasureView';
import { Button, FsText, Row } from '@/components/ui';
import { shortDate, todayLocal } from '@/lib/date';
import { siteReadings, SITES, type SiteKey } from '@/lib/measureSites';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { useSettingsStore } from '@/stores/settingsStore';
import { colors, PAGE_PADDING, space, themedStyles, pageGlow } from '@/theme/tokens';
import type { BodyMeasurement } from '@/types';

/**
 * Today's measurements, by hand or straight from the Bluetooth tape. Each spot saves on its own.
 * `?site=waist` opens right at that spot.
 */
export default function MeasurementsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ site?: string }>();
  const imperial = useSettingsStore((s) => s.profile.unitSystem) === 'IMPERIAL';

  const [entries, setEntries] = useState<BodyMeasurement[]>(() => healthRepo.getMeasurements());
  const [tape, setTape] = useState(false);
  const [site, setSite] = useState<SiteKey | null>(() => SITES.find((s) => s.key === params.site)?.key ?? null);

  const refresh = useCallback(() => setEntries(healthRepo.getMeasurements()), []);
  useFocusEffect(refresh);
  const bySite = useMemo(() => Object.fromEntries(SITES.map((s) => [s.key, siteReadings(entries, s.key)])), [entries]);
  const show = (cm: number) => (imperial ? cm / 2.54 : cm).toFixed(1);
  const doneToday = (k: SiteKey) => bySite[k][0]?.date === todayLocal();

  // After one spot, the next one down that isn't measured yet today.
  const at = site ? SITES.findIndex((s) => s.key === site) : 0;
  const next = [...SITES.slice(at + 1), ...SITES.slice(0, at)].find((s) => !doneToday(s.key))?.key ?? null;

  if (tape) return <TapeMeasureView onBack={() => { setTape(false); refresh(); }} onChanged={refresh} />;

  return (
    <View style={styles.screen}>
      <ModalHeader title="Measure" onClose={() => router.back()} />
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <Button title="Use a Renpho tape" icon={Bluetooth} variant="soft" onPress={() => setTape(true)} style={{ marginBottom: space[4] }} />
        <FsText variant="caption" style={{ marginBottom: space[1] }}>In {imperial ? 'inches' : 'centimeters'}. Do as many spots as you like.</FsText>
        {SITES.map((s, i) => {
          const [last, prev] = bySite[s.key];
          const today = doneToday(s.key);
          const was = today ? prev : last;
          return (
            <Row
              key={s.key}
              first={i === 0}
              title={s.label}
              sub={was ? `${show(was.cm)} on ${shortDate(was.date)}` : 'Not measured yet'}
              right={<FsText variant="h2" style={{ color: today ? colors.primary : colors.muted }}>{today ? show(last.cm) : '–'}</FsText>}
              chevron
              onPress={() => setSite(s.key)}
            />
          );
        })}
      </ScrollView>
      <MeasureSheet
        site={site}
        readings={site ? bySite[site] : []}
        imperial={imperial}
        next={next}
        onSaved={refresh}
        onNext={setSite}
        onClose={() => setSite(null)}
      />
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, ...pageGlow() },
  body: { paddingHorizontal: PAGE_PADDING, paddingTop: space[2], paddingBottom: 80, width: '100%', maxWidth: 720, alignSelf: 'center' },
}));
