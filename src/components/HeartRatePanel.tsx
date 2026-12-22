import { View } from 'react-native';

import { Card, FsText } from '@/components/ui';
import { DrawIn } from '@/components/anim/Reveal';
import { AreaChart } from '@/components/mono';
import { maxHeartRate, zoneBreakdown } from '@/lib/heartRate';
import { colors, radius, space, tint } from '@/theme/tokens';

/** Easier zones are quieter, harder ones closer to the full accent. */
const zoneShade = (i: number) => tint(Math.min(1, 0.28 + i * 0.18));

/**
 * Heart-rate look-back for a finished workout: avg/min/max, an HR-over-time line,
 * and time-in-zone bars (zones from age-predicted max HR). Reused by the workout
 * summary and the history detail sheet.
 */
export function HeartRatePanel({
  avg,
  min,
  max,
  samples,
  age,
  style,
  draw,
}: {
  avg: number;
  min: number | null;
  max: number | null;
  samples: number[] | null;
  age: number | null;
  style?: object;
  /** Set to have the line draw itself once this turns true. */
  draw?: boolean;
}) {
  const zones = age != null && samples ? zoneBreakdown(samples, maxHeartRate(age)) : null;

  const line = <AreaChart points={(samples ?? []).map((y) => ({ y }))} height={110} />;

  return (
    <Card style={{ gap: space[3], ...style }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <FsText variant="caption">Average heart rate</FsText>
          <FsText variant="display">{Math.round(avg)}</FsText>
        </View>
        <FsText variant="body" style={{ color: colors.muted, marginBottom: 6 }}>{[min != null && `low ${Math.round(min)}`, max != null && `high ${Math.round(max)}`].filter(Boolean).join(', ')}</FsText>
      </View>

      {samples && samples.length >= 2 && (
        <View style={{ marginHorizontal: -18 }}>
          {draw === undefined ? line : <DrawIn play={draw}>{line}</DrawIn>}
        </View>
      )}

      {zones && (
        <View style={{ gap: space[2] }}>
          {zones.map((z, i) => (
            <View key={z.key} style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
              <FsText variant="caption" style={{ width: 96 }}>{z.label}</FsText>
              <View style={{ flex: 1, height: 8, borderRadius: radius.full, backgroundColor: colors.surfaceHigh, overflow: 'hidden' }}>
                <View style={{ width: `${Math.round(z.pct * 100)}%`, height: '100%', backgroundColor: zoneShade(i), borderRadius: radius.full }} />
              </View>
              <FsText variant="caption" style={{ width: 40, textAlign: 'right' }}>{Math.round(z.pct * 100)}%</FsText>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}
