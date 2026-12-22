import { useState } from 'react';
import { View, StyleSheet, Pressable, Modal } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';

import { Dropdown } from '@/components/Dropdown';
import { FsText, IconButton } from '@/components/ui';
import { MonthCalendar } from '@/components/MonthCalendar';
import { PERIODS, type DateRange } from '@/lib/useDateRange';
import { colors, radius, space, themedStyles } from '@/theme/tokens';

type CalMode = 'jump' | 'start' | 'end';
const parse = (iso: string) => new Date(`${iso}T00:00:00`);
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1);

/**
 * Shared date-window controls on one line: ‹ range › (tap the range for a calendar), and a
 * menu for the length (week to year), custom dates, or back to today. Driven by a `useDateRange`
 * value — the consuming screen just reads `range.fromIso`/`endIso`/`days`.
 */
export function DateRangeBar({ range }: { range: DateRange }) {
  const [calOpen, setCalOpen] = useState(false);
  const [calMode, setCalMode] = useState<CalMode>('jump');
  const [pendingStart, setPendingStart] = useState<string | null>(null);
  const [calMonth, setCalMonth] = useState(() => new Date());

  const openJump = () => { setCalMode('jump'); setCalMonth(parse(range.endIso)); setCalOpen(true); };
  const openCustom = () => { setPendingStart(null); setCalMode('start'); setCalMonth(parse(range.endIso)); setCalOpen(true); };
  const onCalSelect = (picked: string) => {
    if (calMode === 'jump') { range.jumpEnd(picked); setCalOpen(false); }
    else if (calMode === 'start') { setPendingStart(picked); setCalMode('end'); }
    else { range.setCustom(pendingStart ?? picked, picked); setCalOpen(false); }
  };
  const calTitle = calMode === 'start' ? 'Select start date' : calMode === 'end' ? 'Select end date' : 'Jump to date';

  return (
    <>
      <View style={styles.navRow}>
        <IconButton icon={ChevronLeft} label="Earlier" size={38} onPress={range.goBack} />
        <Pressable onPress={openJump} hitSlop={6} style={styles.rangeBtn} accessibilityRole="button" accessibilityLabel={`${range.rangeLabel}. Pick a date`}>
          <FsText variant="cardTitle" numberOfLines={1} adjustsFontSizeToFit>{range.rangeLabel}</FsText>
        </Pressable>
        <IconButton icon={ChevronRight} label="Later" size={38} onPress={range.goFwd} disabled={range.isCurrent} />
        <View style={{ flex: 1 }} />
        <Dropdown
          big
          active={false}
          label={range.periodKey === 'custom' ? `${range.days} days` : PERIODS.find((p) => p.key === range.periodKey)!.label}
          selectedKey={range.periodKey}
          items={[...PERIODS, { key: 'custom', label: 'Custom dates' }, ...(range.isCurrent ? [] : [{ key: 'today', label: 'Back to today' }])]}
          onSelect={(k) => (k === 'custom' ? openCustom() : k === 'today' ? range.jumpToday() : range.selectPeriod(k as typeof PERIODS[number]['key']))}
        />
      </View>

      <Modal visible={calOpen} transparent animationType="fade" onRequestClose={() => setCalOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setCalOpen(false)}>
          <Pressable style={styles.calCard} onPress={(e) => e.stopPropagation()}>
            <FsText variant="cardTitle" style={{ marginBottom: space[2] }}>{calTitle}</FsText>
            {calMode === 'end' && pendingStart && (
              <FsText variant="caption" style={{ marginBottom: space[2], color: colors.primary }}>From {range.fmt(pendingStart)}. Now pick the last day.</FsText>
            )}
            <MonthCalendar
              month={calMonth}
              marked={new Set()}
              selected={calMode === 'end' && pendingStart ? pendingStart : range.endIso}
              allowAllDays
              onMonthChange={(delta) => setCalMonth((m) => addMonths(m, delta))}
              onSelectDay={onCalSelect}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  navRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: space[4] },
  rangeBtn: { flexShrink: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: space[4] },
  calCard: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space[4] },
}));
