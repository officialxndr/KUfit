import { View, Pressable, StyleSheet } from 'react-native';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react-native';

import { Text } from '@/components/ui/Text';
import { addDays, parseLocalDay, todayLocal, weekStartsOn } from '@/lib/date';
import { type } from '@/theme/text';
import { colors, space, themedStyles } from '@/theme/tokens';

/** First day of the week holding `day`, following the phone's region. */
export function weekStart(day: string): string {
  return addDays(day, -((parseLocalDay(day).getDay() - weekStartsOn() + 7) % 7));
}

/**
 * Seven tappable days with a mark under the ones that have entries, plus arrows to page by week.
 * Tapping the title opens the full calendar when `onOpenCalendar` is given.
 */
export function WeekStrip({ selected, marked, onSelect, title, onOpenCalendar, allowFuture = true, level }: {
  selected: string;
  marked: Set<string>;
  onSelect: (day: string) => void;
  title: string;
  onOpenCalendar?: () => void;
  allowFuture?: boolean;
  /** How full each day is (1 = goal). Draws a small bar in place of the dot. */
  level?: Map<string, number>;
}) {
  const start = weekStart(selected);
  const today = todayLocal();
  const nextBlocked = !allowFuture && addDays(start, 7) > today;
  return (
    <View style={{ marginBottom: space[4] }}>
      <View style={styles.head}>
        <Pressable style={styles.title} onPress={onOpenCalendar} disabled={!onOpenCalendar} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${title}. Open calendar`}>
          <Text style={type.cardTitle}>{title}</Text>
          {!!onOpenCalendar && <CalendarDays color={colors.muted} size={17} />}
        </Pressable>
        <Pressable onPress={() => onSelect(addDays(selected, -7))} hitSlop={8} style={styles.arrow} accessibilityLabel="Previous week"><ChevronLeft color={colors.muted} size={20} /></Pressable>
        <Pressable
          onPress={() => { const d = addDays(selected, 7); onSelect(!allowFuture && d > today ? today : d); }}
          disabled={nextBlocked} hitSlop={8} style={[styles.arrow, nextBlocked && { opacity: 0.3 }]} accessibilityLabel="Next week"
        ><ChevronRight color={colors.muted} size={20} /></Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((day) => {
          const d = parseLocalDay(day);
          const on = day === selected;
          const off = !allowFuture && day > today;
          const fill = level?.get(day) ?? (marked.has(day) ? 1 : 0);
          const ink = on ? colors.bg : colors.text;
          return (
            <Pressable key={day} disabled={off} onPress={() => onSelect(day)} style={({ pressed }) => [styles.day, on && { backgroundColor: colors.text }, off && { opacity: 0.4 }, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={d.toDateString()} accessibilityState={{ selected: on }}>
              <Text style={[type.nav, { color: on ? colors.bg : colors.muted }]}>{d.toLocaleDateString(undefined, { weekday: 'narrow' })}</Text>
              <Text style={[type.cardTitle, { lineHeight: 21, color: day === today && !on ? colors.primary : ink }]}>{d.getDate()}</Text>
              {level
                ? <View style={[styles.track, { backgroundColor: on ? 'rgba(127,127,127,0.35)' : colors.border }]}><View style={{ height: 4, borderRadius: 2, width: `${Math.min(1, fill) * 100}%`, backgroundColor: on ? colors.bg : fill > 1.02 ? colors.primary : colors.muted }} /></View>
                : <View style={[styles.dot, fill > 0 && { backgroundColor: on ? colors.bg : colors.primary }]} />}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  title: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  arrow: { paddingHorizontal: 8, paddingVertical: 6 },
  day: { flex: 1, alignItems: 'center', gap: 4, paddingTop: 9, paddingBottom: 10, borderRadius: 16, backgroundColor: colors.surface },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'transparent' },
  track: { width: 26, maxWidth: '64%', height: 4, borderRadius: 2, overflow: 'hidden', marginTop: 1 },
}));
