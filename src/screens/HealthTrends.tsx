import { useCallback, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { Card, FsText } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { AreaChart, Columns, Hero } from '@/components/mono';
import { DateRangeBar } from '@/components/DateRangeBar';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { useDateRange } from '@/lib/useDateRange';
import { usePullRefresh } from '@/stores/refreshStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { toDisplay, UNIT_LABELS } from '@/lib/units';
import { bodyFatForEntry, navyBodyFat } from '@/lib/bodyComposition';
import { isDexaEntry } from '@/lib/bodyFatResolve';
import { parseLocalDay } from '@/lib/date';
import { useLayout } from '@/lib/useLayout';
import { type } from '@/theme/text';
import { colors, PAGE_PADDING, space, themedStyles } from '@/theme/tokens';
import type { BodyMeasurement, WeightEntry } from '@/types';

const SITES: { key: keyof BodyMeasurement; label: string }[] = [
  { key: 'neck', label: 'Neck' }, { key: 'shoulders', label: 'Shoulders' }, { key: 'chest', label: 'Chest' },
  { key: 'leftArm', label: 'Left arm' }, { key: 'rightArm', label: 'Right arm' }, { key: 'waist', label: 'Waist' },
  { key: 'hips', label: 'Hips' }, { key: 'leftThigh', label: 'Left thigh' }, { key: 'rightThigh', label: 'Right thigh' },
  { key: 'leftCalf', label: 'Left calf' }, { key: 'rightCalf', label: 'Right calf' },
];

/** Health → Trends sub-tab: weight + body-fat + measurement change over a window. */
export function HealthTrends() {
  const profile = useSettingsStore((s) => s.profile);
  const unit = profile.unitSystem;
  const { wide } = useLayout();
  const range = useDateRange('month');
  const { fromIso, endIso, days } = range;
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [measurements, setMeasurements] = useState<BodyMeasurement[]>([]);
  // The most recent *measured* body-fat reading (may pre-date the window) anchors the
  // lean-mass estimate for weigh-ins that have only a weight.
  const [baseline, setBaseline] = useState<WeightEntry | null>(null);

  const dexaOnly = profile.bodyFatEstimateBasis === 'dexaOnly';
  const refresh = useCallback(() => {
    setWeights(healthRepo.getWeightEntries(fromIso, endIso));
    setMeasurements(healthRepo.getMeasurements().filter((m) => m.date >= fromIso && m.date <= endIso));
    // Anchor the estimate on DEXA scans only, or any logged body-fat %, per the setting.
    setBaseline(dexaOnly ? healthRepo.getLatestDexa() : healthRepo.getLatestBodyFatBaseline());
  }, [fromIso, endIso, dexaOnly]);
  useFocusEffect(refresh);
  usePullRefresh(refresh);

  const first = weights[0];
  const last = weights[weights.length - 1];
  const change = first && last ? last.weightKg - first.weightKg : null;
  const weeklyRate = change != null && days > 0 ? change / (days / 7) : null;

  // ── Body fat over time ──
  // Per-entry bf via measured→baseline-estimate (same priority as the Body subview),
  // giving a continuous series anchored to the measured baseline. If no entry yields a
  // value, fall back to a Navy tape series from the window's measurements.
  const canNavy = profile.navyBodyFatEnabled && !!profile.heightCm && (profile.sex === 'MALE' || profile.sex === 'FEMALE');
  const leanSeries = weights
    .map((w) => {
      // In DEXA-only mode a non-DEXA entry's own body-fat % doesn't count as measured — it
      // must be estimated from the DEXA baseline like a weight-only day.
      const entry = dexaOnly && w.bodyFat != null && !isDexaEntry(w) ? { ...w, bodyFat: null } : w;
      const r = bodyFatForEntry(entry, baseline);
      return r ? { date: w.date, bf: r.bf, measured: r.measured } : null;
    })
    .filter((p): p is { date: string; bf: number; measured: boolean } => p != null);
  const navySeries = canNavy
    ? [...measurements] // newest-first → oldest-first for a left-to-right trend
        .reverse()
        .map((m) => {
          const bf = navyBodyFat({ sex: profile.sex as 'MALE' | 'FEMALE', heightCm: profile.heightCm!, neckCm: m.neck ?? 0, waistCm: m.waist ?? 0, hipCm: m.hips });
          return bf != null ? { date: m.date, bf, measured: false } : null;
        })
        .filter((p): p is { date: string; bf: number; measured: boolean } => p != null)
    : [];
  // Honor the Body card's source toggle: show the Navy series when the user prefers it and
  // it's available; otherwise the DEXA/measured series, falling back to Navy.
  const preferNavy = profile.bodyFatSource === 'navy';
  const bfSeries = preferNavy && navySeries.length ? navySeries : leanSeries.length ? leanSeries : navySeries;
  const bfMethod: string | null = !bfSeries.length
    ? null
    : bfSeries === navySeries
      ? 'U.S. Navy'
      : leanSeries.every((p) => p.measured) ? 'Measured' : 'Estimated';
  const bfFirst = bfSeries[0]?.bf ?? null;
  const bfLast = bfSeries[bfSeries.length - 1]?.bf ?? null;
  const bfChange = bfFirst != null && bfLast != null ? bfLast - bfFirst : null;

  const lengthLabel = UNIT_LABELS[unit].smallLength;
  const toLen = (cm: number) => (unit === 'IMPERIAL' ? cm / 2.54 : cm);
  // Measurements are newest-first; oldest in window vs latest per site.
  const mLast = measurements[0];
  const mFirst = measurements[measurements.length - 1];
  const siteDeltas = mLast && mFirst && mLast !== mFirst
    ? SITES.map((s) => {
        const cur = mLast[s.key] as number | null | undefined;
        const old = mFirst[s.key] as number | null | undefined;
        if (cur == null || old == null) return null;
        return { label: s.label, delta: toLen(cur) - toLen(old) };
      }).filter(Boolean)
    : [];

  const wt = (kg: number) => `${kg < 0 ? '−' : kg > 0 ? '+' : ''}${Math.abs(toDisplay(kg, unit))}`;
  const num = (n: number) => `${n < 0 ? '−' : '+'}${Math.abs(n).toFixed(1)}`;
  const day = (d: string) => Math.round(parseLocalDay(d).getTime() / 86_400_000);
  const biggest = Math.max(0.1, ...siteDeltas.map((r) => Math.abs(r!.delta)));

  const left = (
    <>
      <Hero
        value={change != null ? wt(change) : '–'}
        caption={UNIT_LABELS[unit].weight}
        captionMuted={change != null ? `in ${days} days` : 'needs two weigh-ins in this range'}
        side={change != null ? [
          { label: 'A week', value: wt(weeklyRate!), accent: true },
          { label: 'Now', value: String(toDisplay(last.weightKg, unit)) },
        ] : undefined}
      />
      {weights.length > 1 && <AreaChart points={weights.map((w) => ({ x: day(w.date), y: toDisplay(w.weightKg, unit) }))} height={150} scale bleed={wide ? 0 : PAGE_PADDING} />}
      <View style={{ height: space[5] }} />
    </>
  );

  const right = (
    <>
      <Card style={{ marginBottom: space[4] }}>
        <View style={styles.between}>
          <FsText variant="cardTitle">Body fat</FsText>
          {bfMethod && <FsText variant="caption">{bfMethod}</FsText>}
        </View>
        {bfSeries.length === 0 ? (
          <FsText variant="body" style={{ color: colors.muted, marginTop: 4 }}>
            Add a body fat % to a weigh-in, or log your neck and waist, and the trend shows up here.
          </FsText>
        ) : (
          <>
            <Text style={type.display}>{bfLast!.toFixed(1)}%{bfChange != null && Math.abs(bfChange) >= 0.05 && <Text style={[type.body, { color: colors.primary }]}>{`  ${num(bfChange)}`}</Text>}</Text>
            {bfSeries.length > 1 && <View style={{ marginTop: space[2] }}><AreaChart points={bfSeries.map((p) => ({ x: day(p.date), y: p.bf }))} height={64} fill={false} strokeWidth={2.5} /></View>}
            {bfMethod === 'Estimated' && (
              <FsText variant="caption" style={{ marginTop: space[3] }}>
                Worked out from your weight and your last measured reading, assuming your lean mass held. Log a new reading to reset it.
              </FsText>
            )}
          </>
        )}
      </Card>

      <FsText variant="h2" style={{ marginBottom: space[2] }}>Measurements</FsText>
      {siteDeltas.length === 0
        ? <FsText variant="body" style={{ color: colors.muted }}>Measure on two dates in this range to see what changed.</FsText>
        : siteDeltas.map((r, i) => (
          <View key={r!.label} style={[styles.row, i > 0 && styles.line]}>
            <FsText variant="body" style={{ width: 92 }}>{r!.label}</FsText>
            {/* Grows left for smaller, right for bigger. */}
            <View style={{ flex: 1, flexDirection: 'row' }}>
              <View style={{ flex: 1, alignItems: 'flex-end' }}>{r!.delta < 0 && <View style={[styles.bar, { width: `${(-r!.delta / biggest) * 100}%`, backgroundColor: colors.primary }]} />}</View>
              <View style={styles.mid} />
              <View style={{ flex: 1 }}>{r!.delta > 0 && <View style={[styles.bar, { width: `${(r!.delta / biggest) * 100}%`, backgroundColor: colors.block2 }]} />}</View>
            </View>
            <FsText variant="body" style={{ width: 66, textAlign: 'right' }}>{Math.abs(r!.delta) < 0.05 ? '0' : num(r!.delta)} {lengthLabel}</FsText>
          </View>
        ))}
    </>
  );

  return (
    <>
      <DateRangeBar range={range} />
      <Columns left={left} right={right} />
    </>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 46 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  bar: { height: 10, borderRadius: 5, minWidth: 4 },
  mid: { width: 2, height: 18, backgroundColor: colors.border, marginHorizontal: 3, marginVertical: -4 },
}));
