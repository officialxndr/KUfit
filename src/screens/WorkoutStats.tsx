import { useCallback, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { BarChart2 } from 'lucide-react-native';

import { Card, FsText, Row } from '@/components/ui';
import { Bars, Columns, Hero, Meter } from '@/components/mono';
import { MuscleMap } from '@/components/MuscleMap';
import { DateRangeBar } from '@/components/DateRangeBar';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { averageEffort } from '@/lib/effort';
import { useDateRange } from '@/lib/useDateRange';
import { usePullRefresh } from '@/stores/refreshStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { formatWeight, formatVolume } from '@/lib/units';
import { colors, radius, space, themedStyles } from '@/theme/tokens';

const DAY_MS = 86_400_000;
const parse = (iso: string) => new Date(`${iso}T00:00:00`);

interface PR { name: string; detail: string; date: string }
interface StatsData {
  hasAny: boolean;
  workouts: number;
  totalVolume: number;
  avgDuration: number | null;
  effort: number | null;
  prCount: number;
  prs: PR[];
  muscleCounts: Record<string, number>;
  volBars: number[];
}

/** Workout → Stats: training stats for the selected date window. */
export function WorkoutStats() {
  const router = useRouter();
  const unit = useSettingsStore((s) => s.profile.unitSystem);
  const range = useDateRange('month');
  const { fromIso, endIso, days } = range;
  const [data, setData] = useState<StatsData | null>(null);

  const refresh = useCallback(() => {
    const fromMs = parse(fromIso).getTime();
    const endMs = parse(endIso).getTime();
    const all = workoutRepo.getSessions(500);
    const inWindow = all.filter((s) => { const t = new Date(s.startedAt).getTime(); return t >= fromMs && t < endMs + DAY_MS; });

    const workouts = inWindow.length;
    const totalVolume = inWindow.reduce((a, s) => a + (s.totalVolume ?? 0), 0);
    const durations = inWindow.filter((s) => s.finishedAt)
      .map((s) => (new Date(s.finishedAt!).getTime() - new Date(s.startedAt).getTime()) / 60000)
      .filter((m) => m > 0);
    const avgDuration = durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null;

    let prCount = 0;
    const prs: PR[] = [];
    const muscleCounts: Record<string, number> = {};
    for (const s of inWindow) {
      for (const e of s.exercises) {
        const k = (e.exercise.muscleGroup ?? '').toLowerCase();
        if (k) muscleCounts[k] = (muscleCounts[k] ?? 0) + e.sets.length;
        for (const st of e.sets) {
          if (st.isPersonalBest) {
            prCount++;
            if (prs.length < 6) prs.push({
              name: e.exercise.name,
              detail: `${formatWeight(st.weightKg, unit)} × ${st.reps}`,
              date: new Date(s.startedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
            });
          }
        }
      }
    }

    // Volume bucketed across the window (sum per bucket), bounded for long ranges.
    const nB = Math.min(Math.max(days, 1), 30);
    const volBars = new Array(nB).fill(0);
    for (const s of inWindow) {
      const di = Math.floor((new Date(s.startedAt).getTime() - fromMs) / DAY_MS);
      const b = Math.min(nB - 1, Math.max(0, Math.floor((di / days) * nB)));
      volBars[b] += s.totalVolume ?? 0;
    }

    setData({ hasAny: all.length > 0, workouts, totalVolume, avgDuration, effort: averageEffort(inWindow), prCount, prs, muscleCounts, volBars });
  }, [fromIso, endIso, days, unit]);

  useFocusEffect(refresh);
  usePullRefresh(refresh);

  if (!data) return null;
  if (!data.hasAny) {
    return (
      <View style={styles.empty}>
        <View style={styles.emptyIcon}><BarChart2 color={colors.muted} size={28} /></View>
        <FsText variant="cardTitle" style={{ color: colors.muted }}>No stats yet</FsText>
        <FsText variant="caption" style={{ textAlign: 'center', maxWidth: 260 }}>
          Finish a few workouts and your training stats will appear here.
        </FsText>
      </View>
    );
  }

  const hasVol = data.volBars.some((v) => v > 0);
  const maxVol = Math.max(...data.volBars, 1);

  const muscles = Object.entries(data.muscleCounts).sort((a, b) => b[1] - a[1]);
  const weeks = Math.max(days / 7, 1 / 7);
  const target = Math.round((12 * days) / 7);

  return (
    <>
      <DateRangeBar range={range} />
      <Columns
        left={
          <>
            <Hero
              value={data.workouts}
              caption={data.workouts === 1 ? 'workout' : 'workouts'}
              captionMuted={days >= 14 ? `about ${(data.workouts / weeks).toFixed(1)} a week` : undefined}
              side={[
                { label: 'Volume', value: formatVolume(data.totalVolume, unit), accent: true },
                { label: 'Average', value: data.avgDuration ? `${data.avgDuration} min` : '–' },
                ...(data.effort != null ? [{ label: 'Effort', value: `${data.effort.toFixed(1)} of 10` }] : []),
              ]}
            />
            <Bars bars={data.volBars.map((v) => ({ label: '', value: v, highlight: hasVol && v === maxVol }))} height={104} showLabels={false} />
            <View style={styles.axis}>
              <FsText variant="caption">{range.fmt(fromIso)}</FsText>
              <FsText variant="caption">{hasVol ? `Best ${formatVolume(maxVol, unit)}` : 'No volume yet'}</FsText>
              <FsText variant="caption">{range.fmt(endIso)}</FsText>
            </View>
            {muscles.length > 0 && (
              <Card style={{ marginBottom: space[3] }}>
                <FsText variant="cardTitle" style={{ marginBottom: space[3] }}>Sets by muscle</FsText>
                <MuscleMap counts={data.muscleCounts} target={target} />
                <View style={{ gap: 12, marginTop: space[4] }}>
                  {muscles.map(([m, n], i) => (
                    <View key={m} style={{ gap: 6 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <FsText variant="body">{m.charAt(0).toUpperCase() + m.slice(1)}</FsText>
                        <FsText variant="body">{n}</FsText>
                      </View>
                      <Meter value={n / muscles[0][1]} tone={i === 0 ? 'accent' : 'ink'} />
                    </View>
                  ))}
                </View>
              </Card>
            )}
          </>
        }
        right={
          <>
            <Card style={{ marginBottom: space[3], paddingBottom: 8 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                <FsText variant="cardTitle">Personal records</FsText>
                <FsText variant="cardTitle" style={{ color: colors.primary }}>{String(data.prCount)}</FsText>
              </View>
              {data.prs.length === 0
                ? <FsText variant="caption" style={{ marginBottom: 10 }}>No new records in this range.</FsText>
                : data.prs.map((p, i) => <Row key={i} first={i === 0} title={p.name} sub={p.date} value={p.detail} />)}
            </Card>
            <Row first title="Progress by exercise" sub="Charts for every lift, and compare two" chevron onPress={() => router.push('/exercise-reports')} />
          </>
        }
      />
    </>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  empty: { alignItems: 'center', paddingVertical: space[8], gap: space[2] },
  emptyIcon: { width: 56, height: 56, borderRadius: radius.full, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', marginBottom: space[2] },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, marginBottom: space[5] },
}));
