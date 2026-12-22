import { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Calendar as CalendarIcon, ChevronLeft } from 'lucide-react-native';

import { BottomSheet, SheetScroll } from '@/components/BottomSheet';
import { MonthCalendar } from '@/components/MonthCalendar';
import { FsText, Button, IconButton } from '@/components/ui';
import { colors, radius, space, themedStyles } from '@/theme/tokens';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1);
const parse = (iso: string) => new Date(iso + 'T00:00:00');
const fmt = (iso: string) => parse(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

/**
 * Tappable date input. Two layouts via `mode`:
 *  - `calendar` (default): a month grid with arrows + a tap-the-title year jump —
 *    best for near-term dates like goal targets.
 *  - `cascade`: a guided year → month → day flow — best for birth dates decades back.
 * JS-only (no native picker); works in Expo Go. `value`/`onChange` use YYYY-MM-DD (null = unset).
 */
export function DateField({
  value, onChange, placeholder = 'Select date', minYear, maxYear, clearable = false, mode = 'calendar',
}: {
  value: string | null;
  onChange: (iso: string | null) => void;
  placeholder?: string;
  minYear?: number;
  maxYear?: number;
  clearable?: boolean;
  mode?: 'calendar' | 'cascade';
}) {
  const now = new Date();
  const cascade = mode === 'cascade';
  const [open, setOpen] = useState(false);
  const [yearOpen, setYearOpen] = useState(false);
  const [cstep, setCstep] = useState<'year' | 'month' | 'day'>('year');
  const [viewMonth, setViewMonth] = useState(() => (value ? parse(value) : now));

  const lo = minYear ?? now.getFullYear() - 100;
  const hi = maxYear ?? now.getFullYear() + 10;
  const years: number[] = [];
  for (let yr = hi; yr >= lo; yr--) years.push(yr);

  const openModal = () => { setViewMonth(value ? parse(value) : now); setYearOpen(false); setCstep('year'); setOpen(true); };
  const pick = (iso: string) => { onChange(iso); setOpen(false); };

  const y = viewMonth.getFullYear();
  const m = viewMonth.getMonth();

  const yearList = (
    <SheetScroll style={{ maxHeight: 316 }} contentContainerStyle={styles.wrap}>
      {years.map((yr) => (
        <Pressable
          key={yr}
          style={({ pressed }) => [styles.tile, yr === y && styles.tileOn, pressed && { opacity: 0.6 }]}
          onPress={() => { setViewMonth(new Date(yr, m, 1)); if (cascade) setCstep('month'); else setYearOpen(false); }}
          accessibilityRole="button"
        >
          <FsText variant="cardTitle" style={{ color: yr === y ? colors.onBlock1 : colors.text }}>{yr}</FsText>
        </Pressable>
      ))}
    </SheetScroll>
  );

  const monthGrid = (
    <View style={styles.wrap}>
      {MONTHS.map((mo, i) => (
        <Pressable
          key={mo}
          style={({ pressed }) => [styles.tile, i === m && styles.tileOn, pressed && { opacity: 0.6 }]}
          onPress={() => { setViewMonth(new Date(y, i, 1)); setCstep('day'); }}
          accessibilityRole="button"
        >
          <FsText variant="cardTitle" style={{ color: i === m ? colors.onBlock1 : colors.text }}>{mo}</FsText>
        </Pressable>
      ))}
    </View>
  );

  const dayGrid = (
    <MonthCalendar
      month={viewMonth}
      selected={value}
      allowAllDays
      onSelectDay={pick}
      onMonthChange={(d) => setViewMonth(addMonths(viewMonth, d))}
      onTitlePress={() => (cascade ? setCstep('month') : setYearOpen(true))}
    />
  );

  const title = !cascade || cstep === 'year' ? 'Which year?' : String(y);

  return (
    <>
      <Pressable style={styles.field} onPress={openModal} accessibilityRole="button">
        <FsText variant="bodyMedium" style={{ flex: 1, color: value ? colors.text : colors.muted }}>
          {value ? fmt(value) : placeholder}
        </FsText>
        <CalendarIcon color={colors.muted} size={18} />
      </Pressable>

      <BottomSheet visible={open} onClose={() => setOpen(false)}>
        {(cascade ? cstep !== 'day' : yearOpen) && (
          <View style={styles.header}>
            {cascade && cstep === 'month' && <IconButton icon={ChevronLeft} label="Back to years" onPress={() => setCstep('year')} style={{ backgroundColor: colors.surfaceHigh }} />}
            <FsText style={styles.title}>{title}</FsText>
          </View>
        )}

        {cascade
          ? (cstep === 'year' ? yearList : cstep === 'month' ? monthGrid : dayGrid)
          : (yearOpen ? yearList : dayGrid)}

        <View style={{ flexDirection: 'row', gap: space[2], marginTop: space[3] }}>
          {clearable && value && (
            <View style={{ flex: 1 }}>
              <Button title="Clear" variant="soft" onPress={() => { onChange(null); setOpen(false); }} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Button title="Done" onPress={() => setOpen(false)} />
          </View>
        </View>
      </BottomSheet>
    </>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  field: {
    flexDirection: 'row', alignItems: 'center', gap: space[2],
    backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: 18, minHeight: 54,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginBottom: space[4] },
  title: { fontSize: 34, lineHeight: 40, letterSpacing: -0.5, color: colors.text },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tile: { flexGrow: 1, flexBasis: '30%', height: 58, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: colors.surfaceHigh },
  tileOn: { backgroundColor: colors.block1 },
}));
