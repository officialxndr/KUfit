import { useCallback, useMemo, useState } from 'react';
import { View, StyleSheet, Pressable, Modal } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react-native';

import { Badge, FsText } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { Columns, Hero } from '@/components/mono';
import { SwipeToDelete } from '@/components/SwipeToDelete';
import { MonthCalendar } from '@/components/MonthCalendar';
import { WorkoutSummarySheet } from '@/components/WorkoutSummarySheet';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { useSettingsStore } from '@/stores/settingsStore';
import { usePullRefresh } from '@/stores/refreshStore';
import { formatVolume } from '@/lib/units';
import { type } from '@/theme/text';
import { colors, radius, space, themedStyles, tint } from '@/theme/tokens';
import type { WorkoutSession } from '@/types';
import { isoLocalDay, longDate, parseLocalDay } from '@/lib/date';

// Local day, so an evening workout isn't filed under tomorrow (or a morning one under yesterday).
const isoDay = (s: string) => isoLocalDay(new Date(s));
const ymKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const firstOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);

function durationLabel(s: WorkoutSession): string | null {
  if (!s.finishedAt) return null;
  const mins = Math.round((new Date(s.finishedAt).getTime() - new Date(s.startedAt).getTime()) / 60000);
  return mins > 0 ? `${mins} min` : null;
}

export function WorkoutHistory() {
  const unit = useSettingsStore((s) => s.profile.unitSystem);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [viewMonth, setViewMonth] = useState(() => firstOfMonth(new Date()));
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [calOpen, setCalOpen] = useState(false);
  const [detail, setDetail] = useState<WorkoutSession | null>(null);

  const refresh = useCallback(() => setSessions(workoutRepo.getSessions(300)), []);
  useFocusEffect(refresh);
  usePullRefresh(refresh);

  const marked = useMemo(() => new Set(sessions.map((s) => isoDay(s.startedAt))), [sessions]);

  const changeMonth = (delta: number) => {
    setSelectedDate(null);
    setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1));
  };


  const monthSessions = sessions.filter((s) => ymKey(new Date(s.startedAt)) === ymKey(viewMonth));
  const visible = selectedDate ? monthSessions.filter((s) => isoDay(s.startedAt) === selectedDate) : monthSessions;

  const renderRow = (s: WorkoutSession) => {
    const sets = s.exercises.reduce((n, e) => n + e.sets.length, 0);
    const prs = s.exercises.reduce((n, e) => n + e.sets.filter((st) => st.isPersonalBest).length, 0);
    const when = new Date(s.startedAt);
    return (
      <SwipeToDelete
        key={s.id}
        marginBottom={0}
        onDelete={() => { workoutRepo.deleteSession(s.id); refresh(); }}
        confirmTitle="Delete workout?"
        confirmMessage={`Remove "${s.name}" from ${when.toLocaleDateString()}? This can't be undone.`}
      >
        <Pressable style={({ pressed }) => [styles.item, pressed && { opacity: 0.6 }]} onPress={() => setDetail(s)}>
          <View style={styles.day}>
            <Text style={type.h2}>{when.getDate()}</Text>
            <Text style={[type.nav, { color: colors.muted }]}>{when.toLocaleDateString(undefined, { weekday: 'short' })}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
              <Text numberOfLines={1} style={[type.cardTitle, { flexShrink: 1 }]}>{s.name}</Text>
              {prs > 0 && <Badge label={`${prs} PR${prs > 1 ? 's' : ''}`} />}
            </View>
            <FsText variant="caption" numberOfLines={1}>
              {[`${s.exercises.length} exercises`, `${sets} sets`, durationLabel(s), s.avgHeartRate != null ? `${Math.round(s.avgHeartRate)} bpm` : null].filter(Boolean).join(', ')}
            </FsText>
          </View>
          <FsText variant="body">{formatVolume(s.totalVolume ?? 0, unit)}</FsText>
        </Pressable>
      </SwipeToDelete>
    );
  };

  const monthVolume = monthSessions.reduce((n, s) => n + (s.totalVolume ?? 0), 0);
  // Every day of the month as a square; brighter = more volume that day.
  const byDay = new Map<string, number>();
  for (const s of monthSessions) byDay.set(isoDay(s.startedAt), (byDay.get(isoDay(s.startedAt)) ?? 0) + Math.max(s.totalVolume ?? 0, 1));
  const top = Math.max(...byDay.values(), 1);
  const daysInMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 0).getDate();
  const isThisMonth = ymKey(viewMonth) === ymKey(new Date());

  const overview = (
    <>
      <View style={styles.monthNav}>
        <Pressable style={styles.monthLabel} onPress={() => setCalOpen(true)} accessibilityRole="button">
          <Text style={type.cardTitle}>{viewMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</Text>
          <CalendarDays color={colors.muted} size={17} />
        </Pressable>
        <Pressable onPress={() => changeMonth(-1)} onLongPress={() => changeMonth(-12)} hitSlop={8} style={styles.navArrow} accessibilityLabel="Previous month"><ChevronLeft color={colors.muted} size={20} /></Pressable>
        <Pressable onPress={() => changeMonth(1)} onLongPress={() => changeMonth(12)} disabled={isThisMonth} hitSlop={8} style={[styles.navArrow, isThisMonth && { opacity: 0.3 }]} accessibilityLabel="Next month"><ChevronRight color={colors.muted} size={20} /></Pressable>
      </View>
      <Hero
        value={monthSessions.length}
        caption={monthSessions.length === 1 ? 'workout' : 'workouts'}
        captionMuted={isThisMonth ? 'this month' : undefined}
        side={monthVolume > 0 ? [{ label: 'Volume', value: formatVolume(monthVolume, unit), accent: true }] : undefined}
      />
      <View style={styles.heat}>
        {Array.from({ length: daysInMonth }, (_, i) => {
          const d = isoLocalDay(new Date(viewMonth.getFullYear(), viewMonth.getMonth(), i + 1));
          const v = byDay.get(d) ?? 0;
          return (
            <Pressable
              key={d}
              disabled={!v}
              onPress={() => setSelectedDate(selectedDate === d ? null : d)}
              accessibilityLabel={`${i + 1}${v ? ', trained' : ''}`}
              style={[styles.heatCell, v > 0 && { backgroundColor: tint(0.35 + 0.65 * (v / top)) }, selectedDate === d && { borderWidth: 2, borderColor: colors.text }]}
            />
          );
        })}
      </View>
    </>
  );

  const list = (
    <>
      {selectedDate && (
        <Pressable style={styles.filterBanner} onPress={() => setSelectedDate(null)}>
          <FsText variant="body" style={{ flex: 1 }}>{longDate(selectedDate)}</FsText>
          <X color={colors.muted} size={16} />
        </Pressable>
      )}
      {visible.length === 0
        ? <FsText variant="caption">{selectedDate ? 'No workouts on this day.' : 'No workouts this month.'}</FsText>
        : visible.map(renderRow)}
    </>
  );

  return (
    <>
      <Columns left={overview} right={list} />

      <Modal visible={calOpen} transparent animationType="fade" onRequestClose={() => setCalOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setCalOpen(false)}>
          <Pressable style={styles.calCard} onPress={(e) => e.stopPropagation()}>
            <MonthCalendar
              month={viewMonth}
              marked={marked}
              selected={selectedDate}
              onSelectDay={(d) => { setSelectedDate(d); setViewMonth(firstOfMonth(parseLocalDay(d))); setCalOpen(false); }}
              onMonthChange={changeMonth}
            />
            <FsText variant="caption" style={{ textAlign: 'center', marginTop: space[3] }}>
              Tap a highlighted day to filter, or use the arrows to change month.
            </FsText>
          </Pressable>
        </Pressable>
      </Modal>

      <WorkoutSummarySheet session={detail} unit={unit} onClose={() => setDetail(null)} onEdited={refresh} />
    </>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  monthNav: { flexDirection: 'row', alignItems: 'center', marginBottom: space[2] },
  navArrow: { paddingHorizontal: 8, paddingVertical: 6 },
  monthLabel: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  heat: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: space[4] },
  heatCell: { width: 26, height: 26, borderRadius: 8, backgroundColor: colors.surface },
  item: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: 12, backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  day: { width: 38 },
  filterBanner: {
    flexDirection: 'row', alignItems: 'center', gap: space[2], backgroundColor: colors.surface, borderRadius: radius.full,
    paddingHorizontal: space[4], paddingVertical: 10, marginBottom: space[3],
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: space[4] },
  calCard: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space[4], width: '100%', maxWidth: 440 },
}));
