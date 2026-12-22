import { View, Pressable, StyleSheet } from 'react-native';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react-native';

import { Text } from '@/components/ui/Text';
import { addDays, parseLocalDay, todayLocal, weekStartsOn } from '@/lib/date';
import { type } from '@/theme/text';
import { colors, radius, space, themedStyles } from '@/theme/tokens';

/** First day of the week holding `day`, following the phone's region. */
export function weekStart(day: string): string {
  return addDays(day, -((parseLocalDay(day).getDay() - weekStartsOn() + 7) % 7));
}

/**
 * Seven tappable days with a mark under the ones that have entries, plus arrows to page by week.
 * Tapping the title opens the full calendar when `onOpenCalendar` is given.
 */
export function WeekStrip({ selected, marked, onSelect, title, onOpenCalendar, allowFuture = true }: {
  selected: string;
  marked: Set<string>;
  onSelect: (day: string) => void;
  title: string;
  onOpenCalendar?: () => void;
  allowFuture?: boolean;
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
      <View style={{ flexDirection: 'row' }}>
        {Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((day) => {
          const d = parseLocalDay(day);
          const on = day === selected;
          const off = !allowFuture && day > today;
          return (
            <Pressable key={day} disabled={off} onPress={() => onSelect(day)} style={[styles.day, off && { opacity: 0.35 }]} accessibilityLabel={d.toDateString()} accessibilityState={{ selected: on }}>
              <Text style={[type.nav, { color: day === today ? colors.text : colors.muted }]}>{d.toLocaleDateString(undefined, { weekday: 'narrow' })}</Text>
              <View style={[styles.num, on && { backgroundColor: colors.text }]}>
                <Text style={[type.bodyMedium, { color: on ? colors.bg : day === today ? colors.primary : colors.text }]}>{d.getDate()}</Text>
              </View>
              <View style={[styles.mark, marked.has(day) && { backgroundColor: colors.primary }]} />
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
  day: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 4 },
  num: { width: 38, height: 38, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  mark: { width: 14, height: 4, borderRadius: 2, backgroundColor: 'transparent' },
}));
