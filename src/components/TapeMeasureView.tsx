import { useCallback, useEffect, useRef, useState } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check } from 'lucide-react-native';

import { BodyZoom } from '@/components/BodyFigure';
import { ModalHeader } from '@/components/ModalHeader';
import { Button, FsText, Row } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { shortDate, todayLocal } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { siteLabel, siteReadings, SITES, type SiteKey } from '@/lib/measureSites';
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

  // What was just saved: the tape pulls snug around it for a moment before moving on.
  const [saved, setSaved] = useState<{ cm: number; before: { date: string; cm: number } | null } | null>(null);
  // The tape keeps sending the size it was left at. After a save that number belongs to the spot
  // just measured, so it doesn't count for the next one until the tape has moved.
  const [usedCm, setUsedCm] = useState<number | null>(null);
  useEffect(() => { if (usedCm != null && (!reading || Math.abs(reading.cm - usedCm) > 0.5)) setUsedCm(null); }, [reading, usedCm]);
  const liveCm = reading && (usedCm == null || Math.abs(reading.cm - usedCm) > 0.5) ? reading.cm : null;
  const shownCm = saved?.cm ?? liveCm;
  const snug = !!saved || (liveCm != null && !!reading?.confirmed);

  // The last save, so a slip of the tape's button can be taken back. `was` is what today had before.
  const [undo, setUndo] = useState<{ site: SiteKey; was: number | null } | null>(null);

  const moveOn = useRef<ReturnType<typeof setTimeout> | null>(null);
  const goTo = (key: SiteKey) => {
    if (moveOn.current) clearTimeout(moveOn.current);
    moveOn.current = null;
    setSaved(null);
    setSite(key);
  };
  useEffect(() => () => { if (moveOn.current) clearTimeout(moveOn.current); }, []);

  const saveCurrent = () => {
    if (liveCm == null || saved) return;
    const before = siteReadings(healthRepo.getMeasurements(), site).find((r) => r.date !== todayLocal()) ?? null;
    healthRepo.upsertMeasurementSite(todayLocal(), site, liveCm);
    setUndo({ site, was: captured[site] ?? null });
    haptic.success();
    refreshCaptured();
    onChanged();
    // Advance to the next not-yet-measured site to keep a smooth flow.
    const next = SITES.find((s) => s.key !== site && captured[s.key] == null);
    setSaved({ cm: liveCm, before });
    setUsedCm(liveCm);
    moveOn.current = setTimeout(() => goTo(next?.key ?? site), 1800);
  };

  const takeBack = () => {
    if (!undo) return;
    if (undo.was != null) healthRepo.upsertMeasurementSite(todayLocal(), undo.site, undo.was);
    else healthRepo.clearMeasurementSite(todayLocal(), undo.site);
    haptic.tap();
    refreshCaptured();
    onChanged();
    setUsedCm(null);
    setUndo(null);
    goTo(undo.site);
  };

  // Pressing the tape's own button saves too. Only the press itself counts: the tape may go on
  // saying "confirmed" for as long as it sits there.
  const pressed = useRef(false);
  const save = useRef(saveCurrent);
  save.current = saveCurrent;
  useEffect(() => {
    const now = !!reading?.confirmed;
    if (now && !pressed.current) save.current();
    pressed.current = now;
  }, [reading]);

  const change = (() => {
    if (!saved) return '';
    if (!saved.before) return 'Saved. Your first one for this spot.';
    const d = Math.round((toDisp(saved.cm) - toDisp(saved.before.cm)) * 10) / 10;
    return d === 0 ? `Saved. Same as ${shortDate(saved.before.date)}.` : `Saved. ${Math.abs(d).toFixed(1)} ${lbl} ${d > 0 ? 'more' : 'less'} than ${shortDate(saved.before.date)}.`;
  })();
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
        <FsText variant="h2">{siteLabel(site)}</FsText>
        <Text numberOfLines={1} style={[type.display, { fontSize: 72, lineHeight: 80 }, snug && { color: colors.primary }]}>
          {shownCm != null ? toDisp(shownCm).toFixed(1) : '–'}
          <Text style={[type.h2, { color: colors.muted }]}> {lbl}</Text>
        </Text>
        <FsText variant="caption" style={{ minHeight: 40 }}>
          {saved ? change
            : status === 'error' ? error || 'Turn Bluetooth on to use the tape.'
              : status !== 'connected' ? 'Switch the tape on and pull it out a little. It connects by itself.'
                : `${SITES.find((s) => s.key === site)!.hint} Press the button on the tape to save.`}
        </FsText>
        {status === 'error' && <Button title="Try again" small variant="soft" onPress={start} style={{ marginTop: space[2], alignSelf: 'flex-start' }} />}
        <View style={{ marginHorizontal: -PAGE_PADDING }}>
          <BodyZoom site={site} height={250} onPick={goTo} tape={{ loose: snug ? 0 : liveCm != null ? 0.4 : 1, cm: shownCm }} />
        </View>

        <View style={{ marginTop: space[2] }}>
          {SITES.map((s, i) => {
            const v = captured[s.key];
            const on = s.key === site;
            return (
              <Row
                key={s.key}
                first={i === 0}
                title={s.label}
                onPress={() => goTo(s.key)}
                left={<View style={[styles.mark, (v != null || on) && { borderColor: colors.primary }, v != null && { backgroundColor: colors.primary }]}>{v != null && <Check color={colors.onPrimary} size={13} strokeWidth={3} />}</View>}
                value={v != null ? `${toDisp(v).toFixed(1)} ${lbl}` : on ? 'Now' : null}
              />
            );
          })}
        </View>
      </ScrollView>
      <View style={[styles.foot, { paddingBottom: insets.bottom + space[3] }]}>
        {undo && <Button title={`Undo ${siteLabel(undo.site).toLowerCase()}`} variant="soft" onPress={takeBack} />}
        <Button title={`Save ${siteLabel(site).toLowerCase()}`} onPress={saveCurrent} disabled={liveCm == null || !!saved} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  body: { paddingHorizontal: PAGE_PADDING, paddingTop: space[2], paddingBottom: 40, width: '100%', maxWidth: 720, alignSelf: 'center' },
  conn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  mark: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  foot: { flexDirection: 'row', gap: space[2], width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: PAGE_PADDING, paddingTop: space[2] },
}));
