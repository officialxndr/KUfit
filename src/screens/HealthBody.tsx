import { useCallback, useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Scale, TrendingDown, TrendingUp, Minus } from 'lucide-react-native';

import { Button, Card, FsText, Row, Segmented } from '@/components/ui';
import { Blocks, Columns, Hero, StatTile, TileGrid } from '@/components/mono';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { useSettingsStore } from '@/stores/settingsStore';
import { useNavStore } from '@/stores/navStore';
import { formatWeight, toDisplay, UNIT_LABELS } from '@/lib/units';
import { composition, targetWeightForBodyFat } from '@/lib/bodyComposition';
import { computeBodyFatView } from '@/lib/bodyFatResolve';
import { syncBodyFatGoalWeight } from '@/lib/goalWeight';
import { haptic } from '@/lib/haptics';
import { colors, radius, space, themedStyles } from '@/theme/tokens';
import type { WeightEntry, BodyMeasurement, UnitSystem, Sex } from '@/types';
import { todayLocal } from '@/lib/date';

/** Waist change since a scan — direction only; visceral fat tracks waist directionally. */
function computeWaistTrend(measurements: BodyMeasurement[], scanDate: string | null): { deltaCm: number } | null {
  if (!scanDate) return null;
  const withWaist = measurements.filter((m) => m.waist != null); // newest-first
  if (withWaist.length < 1) return null;
  const now = withWaist[0];
  const atScan = withWaist.find((m) => m.date <= scanDate) ?? withWaist[withWaist.length - 1];
  if (!now || !atScan || now.date === atScan.date) return null;
  return { deltaCm: (now.waist as number) - (atScan.waist as number) };
}

const shortDate = (d: string) =>
  new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const today = todayLocal;

/** "a", "a and b", "a, b and c" — for listing what's missing in a sentence. */
function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

interface BfBand {
  label: string;
  min: number;
  max: number | null; // null = open-ended (High)
}

// Standard ACE/Jackson–Pollock body-fat categories, split by sex (a 32% reading
// means something very different for a man vs. a woman).
const BF_BANDS: Record<'MALE' | 'FEMALE', BfBand[]> = {
  MALE: [
    { label: 'Essential', min: 2, max: 5 },
    { label: 'Athletic', min: 6, max: 13 },
    { label: 'Fitness', min: 14, max: 17 },
    { label: 'Average', min: 18, max: 24 },
    { label: 'High', min: 25, max: null },
  ],
  FEMALE: [
    { label: 'Essential', min: 10, max: 13 },
    { label: 'Athletic', min: 14, max: 20 },
    { label: 'Fitness', min: 21, max: 24 },
    { label: 'Average', min: 25, max: 31 },
    { label: 'High', min: 32, max: null },
  ],
};

// Non-female falls back to the male table (Navy estimates only cover M/F anyway).
const bandsFor = (sex: Sex | null | undefined): BfBand[] => BF_BANDS[sex === 'FEMALE' ? 'FEMALE' : 'MALE'];
const bfBand = (bf: number, sex: Sex | null | undefined): BfBand =>
  bandsFor(sex).find((b) => (b.max == null ? bf >= b.min : bf <= b.max)) ?? bandsFor(sex)[bandsFor(sex).length - 1];

export function HealthBody() {
  const router = useRouter();
  const profile = useSettingsStore((s) => s.profile);
  const setProfile = useSettingsStore((s) => s.setProfile);
  const unit = profile.unitSystem;
  const [tick, setTick] = useState(0);
  const [measurements, setMeasurements] = useState<BodyMeasurement[]>([]);

  const refresh = useCallback(() => {
    setMeasurements(healthRepo.getMeasurements()); // newest-first; powers the waist-trend cue
    setTick((t) => t + 1); // re-resolve body fat off fresh repo data
  }, []);
  useFocusEffect(refresh);

  // Single resolution shared with the goal-weight bridge — honors bodyFatSource +
  // bodyFatEstimateBasis. Recomputes on focus (tick) and when the profile changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const view = useMemo(() => computeBodyFatView(profile), [profile, tick]);
  const { latest, measurement, dexa, baseline, navyBf } = view;

  const openDexa = () => router.push('/log-dexa');
  const openSkinfold = () => router.push('/log-skinfold');

  // Save a value as today's measured reading (becomes the baseline). Carries the latest
  // weight forward if there's no weigh-in today yet.
  const logReading = (value: number) => {
    if (!latest) return;
    healthRepo.upsertWeightEntry(today(), latest.weightKg, Math.round(value * 10) / 10);
    syncBodyFatGoalWeight(); // a new body-fat reading changes lean mass → refresh the derived goal weight
    haptic.success();
    refresh();
  };

  if (!latest) {
    return <Empty message="Log your weight, or a full DEXA scan, to see body composition." action={{ label: 'Log DEXA scan', onPress: openDexa }} />;
  }

  // Two body-fat sources can coexist: the non-Navy number (a measured %/DEXA estimate,
  // anchored per `bodyFatEstimateBasis`) and the Navy tape estimate. When both exist the
  // user picks which drives the card (`bodyFatSource`); otherwise we show what's available.
  // Resolved once in `computeBodyFatView` so this matches the derived goal weight exactly.
  const { dexaBf, dexaSource, canChooseSource, bf, source } = view;
  const preferNavy = profile.bodyFatSource === 'navy';

  if (bf == null) {
    // With the Navy estimate turned off, the only sources are a value you enter or a
    // DEXA baseline — guide toward that rather than the tape-measurement formula.
    if (!profile.navyBodyFatEnabled) {
      return <Empty message="Enter a body-fat % when you log your weight (e.g. from a DEXA scan or calipers) to see body composition. You can also turn the U.S. Navy tape estimate back on in Settings." action={{ label: 'Log DEXA scan', onPress: openDexa }} />;
    }
    // Name exactly what the U.S. Navy estimate still needs, so the empty state is
    // actionable instead of vaguely asking for a body-fat %.
    const needSettings: string[] = [];
    if (profile.sex !== 'MALE' && profile.sex !== 'FEMALE') needSettings.push('sex');
    if (!profile.heightCm) needSettings.push('height');
    const needMeasure: string[] = [];
    if (!measurement?.neck) needMeasure.push('neck');
    if (!measurement?.waist) needMeasure.push('waist');
    if (profile.sex === 'FEMALE' && !measurement?.hips) needMeasure.push('hips');

    let message: string;
    if (!needSettings.length && !needMeasure.length) {
      // Everything's present but the formula is out of domain (e.g. waist ≤ neck).
      message = 'Your measurements don’t fit the U.S. Navy formula (waist must exceed neck). Re-check your waist/neck' + (profile.sex === 'FEMALE' ? '/hips' : '') + ', or enter a body-fat % when you log your weight.';
    } else {
      const parts: string[] = [];
      if (needSettings.length) parts.push(`set your ${joinList(needSettings)} in Settings`);
      if (needMeasure.length) parts.push(`log your ${joinList(needMeasure)} in Measurements`);
      message = `To estimate body fat with the U.S. Navy method, ${parts.join(' and ')}. Or enter a body-fat % when you log your weight (e.g. from a DEXA scan).`;
    }
    return <Empty message={message} action={{ label: 'Log DEXA scan', onPress: openDexa }} />;
  }

  // Don't let "save this estimate as today's reading" clobber a real measured % already
  // logged for today — reachable now that you can view Navy while a measured value exists.
  const hasMeasuredToday = latest.date === today() && latest.bodyFat != null;
  const weightKg = latest.weightKg;
  const boneKg = dexa?.boneMassKg ?? null; // carried forward from the last DEXA (~constant)
  const comp = composition(weightKg, bf, boneKg);
  const fatKg = comp.fatKg;
  const leanKg = comp.ffmKg;          // fat-free mass (incl. bone) — drives FFMI
  const leanSoftKg = comp.leanSoftKg; // muscle/organs/water, bone removed (null without a DEXA)
  const hM = profile.heightCm ? profile.heightCm / 100 : null;
  const bmi = hM ? weightKg / (hM * hM) : null;
  const ffmi = hM ? leanKg / (hM * hM) : null;
  const band = bfBand(bf, profile.sex);
  // Optional body-fat goal: target total mass at that %, holding current lean mass.
  // Only surfaced when the goal is actually expressed by body fat (not scale weight).
  const goalBf = profile.goalMode === 'bodyfat' ? profile.goalBodyFat : null;
  const goalTargetKg = goalBf != null ? targetWeightForBodyFat(leanKg, goalBf) : null;
  const goalDeltaKg = goalTargetKg != null ? weightKg - goalTargetKg : null;
  const goToSettings = () => useNavStore.getState().setSection('settings');
  // Direction-only cue for visceral fat (magnitude isn't reliable from waist alone).
  const waistTrend = computeWaistTrend(measurements, dexa?.date ?? null);

  const w = (kg: number) => String(toDisplay(kg, unit));
  const label = UNIT_LABELS[unit].weight;
  const sourceLabel = source === 'measured' ? (latest.source === 'CALIPER' ? 'Calipers' : 'Measured') : source === 'navy' ? 'Tape estimate' : 'Estimate';

  const top = (
    <>
      <Hero
        value={bf}
        format={(n) => n.toFixed(1)}
        suffix="%"
        caption="body fat"
        captionMuted={band.label.toLowerCase()}
        side={[{ label: 'Based on', value: sourceLabel }]}
      />
      <BodyFatBar bf={bf} sex={profile.sex} />
      {canChooseSource && (
        <Segmented
          style={{ marginBottom: space[3] }}
          options={[
            { key: 'dexa', label: `${dexaSource === 'measured' ? (dexa != null ? 'DEXA' : 'Measured') : 'Estimate'} ${(dexaBf as number).toFixed(1)}%` },
            { key: 'navy', label: `U.S. Navy ${(navyBf as number).toFixed(1)}%` },
          ]}
          value={preferNavy ? 'navy' : 'dexa'}
          onChange={(v) => {
            haptic.tap();
            setProfile({ bodyFatSource: v });
            // Switching source changes current lean mass → refresh a body-fat-mode goal weight.
            syncBodyFatGoalWeight();
          }}
        />
      )}
      <FsText variant="caption" style={{ marginBottom: space[4] }}>
        {source === 'baseline' && baseline?.bodyFat != null
          ? `Estimated from your ${shortDate(baseline.date)} reading (${baseline.bodyFat.toFixed(1)}% at ${formatWeight(baseline.weightKg, unit)}), assuming your lean mass held. Log a new measurement to reset it.`
          : source === 'navy'
            ? `Estimated from your ${measurement ? shortDate(measurement.date) : 'latest'} waist and neck${profile.sex === 'FEMALE' ? ' and hip' : ''} measurements. A DEXA scan is more accurate.`
            : `Measured ${shortDate(latest.date)}. Log only your weight on other days and Hale estimates from this.`}
      </FsText>

      {/* What the weight is made of: the same block idea as the food day. */}
      <Blocks
        blocks={[
          { key: 'lean', label: 'Lean', value: leanSoftKg ?? leanKg, display: w(leanSoftKg ?? leanKg) },
          { key: 'fat', label: 'Fat', value: fatKg, display: w(fatKg) },
          ...(boneKg != null ? [{ key: 'bone', label: 'Bone', value: boneKg, display: w(boneKg) }] : []),
        ]}
      />
      {source !== 'measured' && !hasMeasuredToday && (
        <Button title={`Save ${bf.toFixed(1)}% as today’s reading`} variant="soft" onPress={() => logReading(bf)} style={{ marginBottom: space[3], backgroundColor: colors.surface }} />
      )}
    </>
  );

  const rest = (
    <>
      <TileGrid>
        <StatTile label="Weight" value={w(weightKg)} sub={label} />
        <StatTile label="BMI" value={bmi != null ? bmi.toFixed(1) : 'Add height'} accent={bmi == null} onPress={bmi == null ? goToSettings : undefined} />
        <StatTile label="FFMI" value={ffmi != null ? ffmi.toFixed(1) : 'Add height'} accent={ffmi == null} onPress={ffmi == null ? goToSettings : undefined} />
      </TileGrid>

      {goalBf != null && goalTargetKg != null && goalDeltaKg != null && (
        <Card style={{ marginBottom: space[3] }}>
          <FsText variant="cardTitle">Goal: {goalBf}% body fat</FsText>
          <View style={{ flexDirection: 'row', gap: space[4], marginTop: space[3] }}>
            <View style={{ flex: 1 }}>
              <FsText variant="caption">Target weight</FsText>
              <FsText variant="stat">{formatWeight(goalTargetKg, unit)}</FsText>
            </View>
            <View style={{ flex: 1 }}>
              <FsText variant="caption">{goalDeltaKg >= 0 ? 'Fat to lose' : 'Room to gain'}</FsText>
              <FsText variant="stat" style={{ color: colors.primary }}>{formatWeight(Math.abs(goalDeltaKg), unit)}</FsText>
            </View>
          </View>
          <FsText variant="caption" style={{ marginTop: space[3] }}>
            Your weight at {goalBf}% if your lean mass stays at {formatWeight(leanKg, unit)}.
          </FsText>
        </Card>
      )}

      {dexa && <DexaCard dexa={dexa} unit={unit} waistTrend={waistTrend} />}
      <Row first title={dexa ? 'Log a new DEXA scan' : 'Log a DEXA scan'} sub="Body fat, bone and visceral fat from a scan" chevron onPress={openDexa} />
      <Row title="Log skinfold calipers" sub="3 or 7 site" chevron onPress={openSkinfold} />
    </>
  );

  return <Columns left={top} right={rest} />;
}

function Empty({ message, action }: { message: string; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}><Scale color={colors.muted} size={28} /></View>
      <FsText variant="cardTitle" style={{ color: colors.muted }}>No composition yet</FsText>
      <FsText variant="caption" style={{ textAlign: 'center', maxWidth: 260 }}>{message}</FsText>
      {action && (
        <Button title={action.label} variant="ghost" onPress={action.onPress} style={{ marginTop: space[3] }} />
      )}
    </View>
  );
}

/** The five standard bands for this sex, the reader's own band lit, and a marker at the reading. */
function BodyFatBar({ bf, sex }: { bf: number; sex: Sex | null | undefined }) {
  const bands = bandsFor(sex);
  const low = bands[0].min;
  const cap = 40; // "High" is open-ended; stop the scale here so the bands stay in proportion.
  const pct = (v: number) => (Math.max(0, Math.min(cap, v) - low) / (cap - low)) * 100;
  const band = bfBand(bf, sex);
  // Each band runs to the start of the next, so together they cover the whole scale.
  const seg = (i: number) => pct(bands[i + 1]?.min ?? cap) - pct(bands[i].min);
  return (
    <View style={{ marginBottom: space[4] }}>
      <View style={{ flexDirection: 'row', gap: 3 }}>
        {bands.map((b, i) => (
          <View key={b.label} style={{ flexGrow: seg(i), flexBasis: 0, height: 14, borderRadius: 7, backgroundColor: b === band ? colors.primary : colors.border }} />
        ))}
        <View style={[styles.marker, { left: `${pct(bf)}%` }]} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
        <FsText variant="caption" style={{ color: colors.text }}>{band.label} {band.max == null ? `${band.min}% and up` : `${band.min}–${band.max}%`}</FsText>
        {bands[bands.indexOf(band) - 1] && <FsText variant="caption">{bands[bands.indexOf(band) - 1].label} is {bands[bands.indexOf(band) - 1].max}% or less</FsText>}
      </View>
    </View>
  );
}

/** DEXA-anchored card: held-constant scan values + a direction-only visceral cue. */
function DexaCard({ dexa, unit, waistTrend }: {
  dexa: WeightEntry;
  unit: UnitSystem;
  waistTrend: { deltaCm: number } | null;
}) {
  const ageDays = Math.max(0, Math.round((Date.now() - new Date(`${dexa.date}T00:00:00`).getTime()) / 86_400_000));
  const ageLabel = ageDays === 0 ? 'today' : `${ageDays} day${ageDays === 1 ? '' : 's'} ago`;
  const wLabel = UNIT_LABELS[unit].weight;
  const lenLabel = UNIT_LABELS[unit].smallLength;
  const toLen = (cm: number) => (unit === 'IMPERIAL' ? cm / 2.54 : cm);
  const visceral = dexa.visceralFatKg != null ? `${toDisplay(dexa.visceralFatKg, unit).toFixed(2)} ${wLabel}` : null;

  // Direction-only visceral cue from the waist trend since the scan (magnitude isn't reliable).
  let dir: { color: string; text: string } | null = null;
  let DirIcon: typeof TrendingDown | null = null;
  if (visceral && waistTrend) {
    const mag = `${Math.abs(toLen(waistTrend.deltaCm)).toFixed(1)} ${lenLabel}`;
    if (waistTrend.deltaCm < -0.5) { dir = { color: colors.primary, text: `Your waist is ${mag} smaller since, so visceral fat is likely lower.` }; DirIcon = TrendingDown; }
    else if (waistTrend.deltaCm > 0.5) { dir = { color: colors.text, text: `Your waist is ${mag} bigger since, so visceral fat is likely higher.` }; DirIcon = TrendingUp; }
    else { dir = { color: colors.muted, text: 'Your waist is about the same since.' }; DirIcon = Minus; }
  }

  return (
    <Card style={{ marginBottom: space[3] }}>
      <View style={styles.rowBetween}>
        <FsText variant="cardTitle">DEXA scan</FsText>
        <FsText variant="caption">{ageLabel}</FsText>
      </View>
      <FsText variant="caption" style={{ marginTop: 2, marginBottom: space[3], color: colors.muted }}>
        {shortDate(dexa.date)}. Bone barely changes, so these carry over until your next scan.
      </FsText>
      <View style={styles.dexaGrid}>
        {dexa.boneMassKg != null && <Mini label="Bone mass" value={formatWeight(dexa.boneMassKg, unit)} />}
        {dexa.boneTScore != null && <Mini label="Bone density T-score" value={dexa.boneTScore.toFixed(1)} />}
        {visceral && <Mini label="Visceral fat" value={visceral} />}
      </View>
      {dir && DirIcon && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space[3] }}>
          <DirIcon color={dir.color} size={14} />
          <FsText variant="caption" style={{ color: dir.color, flex: 1 }}>
            {dir.text}
          </FsText>
        </View>
      )}
    </Card>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.mini}>
      <FsText variant="caption">{label}</FsText>
      <FsText variant="h2">{value}</FsText>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  marker: { position: 'absolute', top: -5, width: 6, height: 24, borderRadius: 3, marginLeft: -3, backgroundColor: colors.text, borderWidth: 1.5, borderColor: colors.bg },
  dexaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3], rowGap: space[3] },
  mini: { width: '47%', flexGrow: 1 },
  empty: { alignItems: 'center', paddingVertical: space[8], gap: space[2] },
  emptyIcon: {
    width: 56, height: 56, borderRadius: radius.full, backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center', marginBottom: space[2],
  },
}));
