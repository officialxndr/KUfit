import { useCallback, useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check } from 'lucide-react-native';

import { BodyFigure } from '@/components/BodyFigure';
import { ModalHeader } from '@/components/ModalHeader';
import { Button, FsText, Row } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { todayLocal } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { siteLabel, SITES, type SiteKey } from '@/lib/measureSites';
import { useRenphoTape, type TapeStatus } from '@/lib/renphoTape';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { useSettingsStore } from '@/stores/settingsStore';
import { type } from '@/theme/text';
import { colors, PAGE_PADDING, space, themedStyles, pageGlow } from '@/theme/tokens';

const CONN: Record<TapeStatus, string> = {
  idle: 'Not connected', scanning: 'Searching', connecting: 'Connecting', connected: 'Connected', error: 'Not connected',
};

export function TapeMeasureView({ onBack, onChanged }: { onBack: () => void; onChanged: () => void }) {
  const unit = useSettingsStore((s) => s.profile.unitSystem);
  const isImperial = unit === 'IMPERIAL';
  const lbl = isImperial ? 'in' : 'cm';
  const toDisp = (cm: number) => (isImperial ? cm / 2.54 : cm);

  const insets = useSafeAreaInsets();
  const { status, reading, error, start, stop } = useRenphoTape();
  const [site, setSite] = useState<SiteKey>('waist');
  const [captured, setCaptured] = useState<Record<string, number>>({});

  const refreshCaptured = useCallback(() => {
    const todays = healthRepo.getMeasurements().find((m) => m.date === todayLocal());
    const map: Record<string, number> = {};
    if (todays) for (const s of SITES) { const v = todays[s.key] as number | null; if (v != null) map[s.key] = v; }
    setCaptured(map);
  }, []);

  // Connect on mount, disconnect on unmount.
  useEffect(() => {
    refreshCaptured();
    start();
    return () => stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const liveCm = reading?.cm ?? null;

  const saveCurrent = () => {
    if (liveCm == null) return;
    healthRepo.upsertMeasurementSite(todayLocal(), site, liveCm);
    haptic.success();
    refreshCaptured();
    onChanged();
    // Advance to the next not-yet-measured site to keep a smooth flow.
    const next = SITES.find((s) => s.key !== site && captured[s.key] == null);
    if (next) setSite(next.key);
  };

  const conn = CONN[status];
  const dim = colors.muted;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, ...pageGlow() }}>
      <ModalHeader
        title="Renpho tape"
        back
        onClose={onBack}
        right={
          <View style={styles.conn}>
            <View style={[styles.dot, { backgroundColor: status === 'connected' ? colors.primary : status === 'error' ? colors.danger : dim }]} />
            <FsText variant="caption">{conn}</FsText>
          </View>
        }
      />
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[4] }}>
          <View style={{ width: 150 }}><BodyFigure selected={site} height={350} /></View>
          <View style={{ flex: 1 }}>
            <FsText variant="h2">{siteLabel(site)}</FsText>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[type.display, { fontSize: 60, lineHeight: 68 }, reading?.confirmed && { color: colors.primary }]}>
              {liveCm != null ? toDisp(liveCm).toFixed(1) : '–'}
              <Text style={[type.h2, { color: colors.muted }]}> {lbl}</Text>
            </Text>
            <FsText variant="caption" style={{ marginTop: space[1] }}>
              {status === 'error' ? error || 'Turn Bluetooth on to use the tape.'
                : status !== 'connected' ? 'Switch the tape on and pull it out a little. It connects by itself.'
                  : SITES.find((s) => s.key === site)!.hint}
            </FsText>
            {status === 'error' && <Button title="Try again" small variant="soft" onPress={start} style={{ marginTop: space[3], alignSelf: 'flex-start' }} />}
          </View>
        </View>

        <View style={{ marginTop: space[4] }}>
          {SITES.map((s, i) => {
            const v = captured[s.key];
            const on = s.key === site;
            return (
              <Row
                key={s.key}
                first={i === 0}
                title={s.label}
                onPress={() => setSite(s.key)}
                left={<View style={[styles.mark, (v != null || on) && { borderColor: colors.primary }, v != null && { backgroundColor: colors.primary }]}>{v != null && <Check color={colors.onPrimary} size={13} strokeWidth={3} />}</View>}
                value={v != null ? `${toDisp(v).toFixed(1)} ${lbl}` : on ? 'Now' : null}
              />
            );
          })}
        </View>
      </ScrollView>
      <View style={[styles.foot, { paddingBottom: insets.bottom + space[3] }]}>
        <Button title={`Save ${siteLabel(site).toLowerCase()}`} onPress={saveCurrent} disabled={liveCm == null} style={{ width: '100%', maxWidth: 680, alignSelf: 'center' }} />
      </View>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  body: { paddingHorizontal: PAGE_PADDING, paddingTop: space[2], paddingBottom: 40, width: '100%', maxWidth: 720, alignSelf: 'center' },
  conn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  mark: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  foot: { paddingHorizontal: PAGE_PADDING, paddingTop: space[2] },
}));
