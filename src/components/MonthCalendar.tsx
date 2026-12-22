import { View, Pressable, StyleSheet } from 'react-native';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react-native';

import { FsText, IconButton } from '@/components/ui';
import { colors, radius, space, themedStyles, tint } from '@/theme/tokens';
import { useLayout } from '@/lib/useLayout';
import { isoLocalDay, leadingBlanks, weekdayLabels } from '@/lib/date';

/**
 * Month grid of day blocks. `marked` holds the YYYY-MM-DD days that have something: a Set fills them
 * evenly, a Map (0 to 1) fills them by amount. `selected` is the light block, today has an outline.
 * Always six weeks tall, so the arrows don't move under your thumb.
 */
export function MonthCalendar({
  month,
  marked,
  selected,
  onSelectDay,
  onMonthChange,
  allowAllDays = false,
  onTitlePress,
  onToday,
}: {
  month: Date;
  marked?: Set<string> | Map<string, number>;
  selected: string | null;
  onSelectDay: (isoDate: string) => void;
  onMonthChange: (delta: number) => void;
  allowAllDays?: boolean;
  /** Makes the title a button (e.g. to jump to a year). */
  onTitlePress?: () => void;
  /** Shows a "Today" button next to the title. */
  onToday?: () => void;
}) {
  const { tiny } = useLayout();
  const year = month.getFullYear();
  const m = month.getMonth();
  const daysInMonth = new Date(year, m + 1, 0).getDate();
  const todayIso = isoLocalDay(new Date());
  const cells: (number | null)[] = Array.from({ length: leadingBlanks(year, m) }, () => null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length < 42) cells.push(null);

  return (
    <View>
      <View style={styles.head}>
        <Pressable onPress={onTitlePress} disabled={!onTitlePress} hitSlop={6} style={{ flex: 1 }} accessibilityRole={onTitlePress ? 'button' : undefined}>
          <FsText style={styles.title} numberOfLines={1} adjustsFontSizeToFit>{month.toLocaleDateString(undefined, { month: tiny && onToday ? 'short' : 'long' })}</FsText>
          <View style={styles.year}>
            <FsText variant="body" style={{ color: colors.muted }}>{year}</FsText>
            {onTitlePress && <ChevronDown color={colors.muted} size={16} />}
          </View>
        </Pressable>
        {onToday && (
          <Pressable onPress={onToday} hitSlop={4} style={({ pressed }) => [styles.today, pressed && { opacity: 0.6 }]} accessibilityRole="button">
            <FsText variant="body">Today</FsText>
          </Pressable>
        )}
        <IconButton icon={ChevronLeft} label="Previous month" onPress={() => onMonthChange(-1)} style={styles.arrow} />
        <IconButton icon={ChevronRight} label="Next month" onPress={() => onMonthChange(1)} style={styles.arrow} />
      </View>

      <View style={styles.row}>
        {weekdayLabels().map((w, i) => <FsText key={`${w}${i}`} variant="caption" style={styles.weekday}>{w}</FsText>)}
      </View>
      {Array.from({ length: 6 }, (_, w) => (
        <View key={w} style={styles.row}>
          {cells.slice(w * 7, w * 7 + 7).map((d, i) => {
            if (d == null) return <View key={`b${i}`} style={styles.cell} />;
            const day = isoLocalDay(new Date(year, m, d));
            const amount = marked instanceof Map ? marked.get(day) : marked?.has(day) ? 0.4 : undefined;
            const isSelected = selected === day;
            return (
              <Pressable
                key={day}
                onPress={() => onSelectDay(day)}
                disabled={!allowAllDays && amount == null}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={`${new Date(year, m, d).toLocaleDateString(undefined, { month: 'long', day: 'numeric' })}${amount != null ? ', logged' : ''}`}
                style={({ pressed }) => [
                  styles.cell, styles.day,
                  amount != null && { backgroundColor: tint(0.16 + 0.44 * Math.min(1, Math.max(0, amount))) },
                  day === todayIso && styles.isToday,
                  isSelected && { backgroundColor: colors.block1, borderColor: colors.block1 },
                  pressed && { opacity: 0.6 },
                ]}
              >
                <FsText
                  variant="body"
                  style={{ color: isSelected ? colors.onBlock1 : amount != null || allowAllDays ? colors.text : colors.muted, opacity: allowAllDays || amount != null || isSelected ? 1 : 0.5 }}
                >
                  {d}
                </FsText>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: space[4] },
  title: { fontSize: 34, lineHeight: 40, letterSpacing: -0.5, color: colors.text },
  year: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  today: { height: 42, justifyContent: 'center', paddingHorizontal: 16, borderRadius: radius.full, backgroundColor: colors.surfaceHigh },
  arrow: { backgroundColor: colors.surfaceHigh },
  row: { flexDirection: 'row', gap: 4, marginBottom: 4 },
  weekday: { flex: 1, textAlign: 'center' },
  cell: { flex: 1, height: 44 },
  day: { alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.surfaceHigh, borderWidth: 1.5, borderColor: 'transparent' },
  isToday: { borderColor: colors.primary },
}));
