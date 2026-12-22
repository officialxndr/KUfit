import { View } from 'react-native';

import { addDays, parseLocalDay, weekStartsOn } from '@/lib/date';
import { colors } from '@/theme/tokens';

/** One column a week, one square a day, stronger color for a fuller day (score 0 to `max`). */
export function HeatGrid({ end, weeks = 12, score, max = 3 }: { end: string; weeks?: number; score: (day: string) => number; max?: number }) {
  const first = addDays(end, -((parseLocalDay(end).getDay() - weekStartsOn() + 7) % 7) - (weeks - 1) * 7);
  return (
    <View style={{ flexDirection: 'row', gap: 4 }} accessibilityLabel={`Days logged over ${weeks} weeks`}>
      {Array.from({ length: weeks }, (_, w) => (
        <View key={w} style={{ flex: 1, gap: 4 }}>
          {Array.from({ length: 7 }, (_, d) => {
            const day = addDays(first, w * 7 + d);
            const s = day > end ? -1 : score(day);
            return <View key={d} style={{ height: 13, borderRadius: 4, backgroundColor: s > 0 ? colors.primary : colors.border, opacity: s < 0 ? 0.25 : s > 0 ? 0.3 + 0.7 * Math.min(1, s / max) : 0.7 }} />;
          })}
        </View>
      ))}
    </View>
  );
}
