import { useMemo, useRef, useState } from 'react';
import { View, StyleSheet, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { FsText, Button, Segmented } from '@/components/ui';
import { FormPage, SwitchRow } from '@/components/ui/form';
import { Text } from '@/components/ui/Text';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { computeWeightTrend } from '@/lib/weightTrend';
import { smoothPath } from '@/lib/svgPath';
import { formatVolume, toDisplay, UNIT_LABELS } from '@/lib/units';
import { parseLocalDay, todayLocal } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { useSettingsStore } from '@/stores/settingsStore';
import { type } from '@/theme/text';
import { colors, radius, space, themedStyles } from '@/theme/tokens';

/**
 * "Share my progress" — renders a 4:5 image card (trend-weight change + sparkline, workouts and
 * volume for the period) and hands it to the share sheet. It's word-of-mouth that keeps the
 * privacy promise: the image is built on-device, nothing is uploaded, and the absolute weights
 * are **hidden by default** (only the change is shown) — the user opts in to show them.
 */

const APP_NAME = 'Hale';
const DAY_MS = 86_400_000;
const PERIODS = [
  { key: '30', label: '1 mo', days: 30, long: 'Last month' },
  { key: '90', label: '3 mo', days: 90, long: 'Last 3 months' },
  { key: '180', label: '6 mo', days: 180, long: 'Last 6 months' },
  { key: '365', label: '1 yr', days: 365, long: 'Last year' },
] as const;

const PAD = 22;
const CARD_W = 320;
const CARD_H = 400;
const SPARK_W = CARD_W; // runs off both edges
const SPARK_H = 110;

export default function ShareProgress() {
  const router = useRouter();
  const unit = useSettingsStore((s) => s.profile.unitSystem);
  const cardRef = useRef<View>(null);

  const [periodKey, setPeriodKey] = useState<(typeof PERIODS)[number]['key']>('90');
  const [showWeights, setShowWeights] = useState(false);
  const [busy, setBusy] = useState(false);
  const period = PERIODS.find((p) => p.key === periodKey)!;

  // Read once per period change — this is a short-lived modal, so no focus/refresh wiring needed.
  const data = useMemo(() => {
    const cutoff = parseLocalDay(todayLocal()).getTime() - period.days * DAY_MS;
    const trend = computeWeightTrend(healthRepo.getWeightEntries('2000-01-01', todayLocal()));
    const windowed = trend.filter((p) => parseLocalDay(p.date).getTime() >= cutoff);
    const sessions = workoutRepo.getSessions(5000).filter((s) => new Date(s.startedAt).getTime() >= cutoff);
    const volumeKg = sessions.reduce((sum, s) => sum + (s.totalVolume ?? 0), 0);
    const first = windowed[0]?.trendKg ?? null;
    const last = windowed[windowed.length - 1]?.trendKg ?? null;
    return {
      windowed,
      change: first != null && last != null && windowed.length >= 2 ? last - first : null,
      startKg: first,
      endKg: last,
      workouts: sessions.length,
      volumeKg,
    };
  }, [period.days]);

  const num = (kg: number) => toDisplay(kg, unit).toFixed(1);
  const spark = useMemo(() => {
    const pts = data.windowed;
    if (pts.length < 2) return '';
    const vals = pts.map((p) => p.trendKg);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = max - min || 1;
    const t0 = parseLocalDay(pts[0].date).getTime();
    const t1 = parseLocalDay(pts[pts.length - 1].date).getTime();
    const tSpan = t1 - t0 || 1;
    return smoothPath(
      pts.map((p) => ({
        x: ((parseLocalDay(p.date).getTime() - t0) / tSpan) * SPARK_W,
        y: 6 + (1 - (p.trendKg - min) / span) * (SPARK_H - 12),
      }))
    );
  }, [data.windowed]);

  const hasAnything = data.change != null || data.workouts > 0;
  const changeLabel =
    data.change == null
      ? '–'
      : `${data.change < -0.02 ? '–' : data.change > 0.02 ? '+' : ''}${num(Math.abs(data.change))}`

  const share = async () => {
    if (!cardRef.current) return;
    setBusy(true);
    try {
      // Both are native modules — loaded lazily so a build without them fails gracefully.
      const { captureRef } = await import('react-native-view-shot');
      const Sharing = await import('expo-sharing');
      const uri = await captureRef(cardRef, { format: 'png', quality: 1, result: 'tmpfile' });
      if (await Sharing.isAvailableAsync()) {
        haptic.tap();
        await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Share progress' });
      }
    } catch (e) {
      Alert.alert('Share', `The image couldn’t be made. ${String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <FormPage title="Share progress" onClose={() => router.back()} footer={<Button title="Share image" loading={busy} onPress={share} disabled={!hasAnything} />}>
      {/* ── The card that becomes the image ── */}
      <View ref={cardRef} collapsable={false} style={styles.card}>
        <View style={{ paddingHorizontal: PAD }}>
          <FsText variant="body" style={{ color: colors.muted }}>{period.long}</FsText>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[type.hero, { marginTop: 2 }]}>{changeLabel}</Text>
          <FsText variant="body" style={{ color: colors.muted }}>
            {showWeights && data.startKg != null && data.endKg != null
              ? `${UNIT_LABELS[unit].weight}, from ${num(data.startKg)} to ${num(data.endKg)}`
              : `${UNIT_LABELS[unit].weight}, by weight trend`}
          </FsText>
        </View>
        <View style={{ height: SPARK_H, marginTop: space[3] }}>
          {spark ? (
            <Svg width={CARD_W} height={SPARK_H}>
              <Defs><LinearGradient id="g" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={colors.primary} stopOpacity={0.35} /><Stop offset="1" stopColor={colors.primary} stopOpacity={0} /></LinearGradient></Defs>
              <Path d={`${spark}L${CARD_W} ${SPARK_H}L0 ${SPARK_H}Z`} fill="url(#g)" />
              <Path d={spark} stroke={colors.primary} strokeWidth={3} fill="none" strokeLinecap="round" />
            </Svg>
          ) : (
            <FsText variant="caption" style={{ marginTop: space[6], textAlign: 'center' }}>Log a few weigh-ins to see your line.</FsText>
          )}
        </View>
        <View style={styles.statsRow}>
          <View style={{ flex: 1 }}>
            <FsText variant="stat">{data.workouts}</FsText>
            <FsText variant="caption">{data.workouts === 1 ? 'workout' : 'workouts'}</FsText>
          </View>
          <View style={{ flex: 1.7 }}>
            <FsText variant="stat" numberOfLines={1} adjustsFontSizeToFit>{data.volumeKg > 0 ? formatVolume(data.volumeKg, unit) : '–'}</FsText>
            <FsText variant="caption">lifted</FsText>
          </View>
          <FsText variant="h2" style={{ color: colors.primary }}>{APP_NAME}</FsText>
        </View>
      </View>

      <Segmented value={periodKey} onChange={setPeriodKey} options={PERIODS.map((p) => ({ key: p.key, label: p.label }))} style={{ marginTop: space[5] }} />
      <SwitchRow first title="Show my weights" sub="Off shows only the change" value={showWeights} onValueChange={setShowWeights} />
      <FsText variant="caption">The image is made on your phone. Nothing is uploaded.</FsText>
    </FormPage>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  card: { width: CARD_W, height: CARD_H, backgroundColor: colors.surface, borderRadius: radius.xl, overflow: 'hidden', paddingVertical: PAD, alignSelf: 'center' },
  statsRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space[3], paddingHorizontal: PAD, position: 'absolute', left: 0, right: 0, bottom: PAD },
}));
