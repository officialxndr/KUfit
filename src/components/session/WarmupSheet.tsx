import { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Check, Minus, Plus } from 'lucide-react-native';

import { BottomSheet, SheetScroll } from '@/components/BottomSheet';
import { PlateBar } from '@/components/session/PlateBar';
import { FsText, IconButton, Segmented } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { BARS, platesFor, warmupSets } from '@/lib/plates';
import { UNIT_LABELS } from '@/lib/units';
import { useSettingsStore } from '@/stores/settingsStore';
import { type } from '@/theme/text';
import { colors, space, themedStyles } from '@/theme/tokens';

const usesBar = (equipment?: string | null) => /barbell|smith|trap bar|ez/i.test(equipment ?? '');

/**
 * Warm-up sets up to today's weight, and the plates for whichever one you tap. A checklist only:
 * warm-ups are never logged, so they don't touch volume or records.
 */
export function WarmupSheet({ visible, onClose, name, equipment, weight }: {
  visible: boolean;
  onClose: () => void;
  name: string;
  equipment?: string | null;
  /** Working weight in display units. */
  weight: number;
}) {
  const system = useSettingsStore((s) => s.profile.unitSystem);
  const label = UNIT_LABELS[system].weight;
  const hasBar = usesBar(equipment);
  const step = system === 'IMPERIAL' ? 5 : 2.5;
  const [working, setWorking] = useState(weight);
  const [bar, setBar] = useState(BARS[system][0]);
  const [done, setDone] = useState<Set<number>>(new Set());
  const [pick, setPick] = useState<number | null>(null);
  useEffect(() => {
    if (visible) { setWorking(weight || (hasBar ? BARS[system][0] * 2 : step * 8)); setDone(new Set()); setPick(null); }
    // Only when it opens; later weight edits on the workout shouldn't reset the checklist.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const sets = warmupSets(working, hasBar ? bar : 0, system);
  const shown = pick != null && sets[pick] ? sets[pick].weight : working;
  const load = platesFor(shown, bar, system);

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <SheetScroll style={{ flexShrink: 1 }} showsVerticalScrollIndicator={false}>
        <FsText variant="caption" numberOfLines={1}>{name}</FsText>
        <FsText variant="h1" style={{ marginBottom: space[3] }}>{hasBar ? 'Warm-up and plates' : 'Warm-up'}</FsText>

        <View style={styles.weight}>
          <IconButton icon={Minus} label="Lighter" size={48} onPress={() => setWorking((w) => Math.max(0, w - step))} style={styles.stepper} />
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={type.display}>{+working.toFixed(2)}</Text>
            <FsText variant="caption">{label} working weight</FsText>
          </View>
          <IconButton icon={Plus} label="Heavier" size={48} onPress={() => setWorking((w) => w + step)} style={styles.stepper} />
        </View>

        {sets.length === 0 && <FsText variant="body" style={{ color: colors.muted, marginTop: space[3] }}>Light enough to start with your first set.</FsText>}
        {sets.map((s, i) => {
          const on = done.has(i);
          return (
            <Pressable key={i} onPress={() => setPick(pick === i ? null : i)} style={[styles.row, i > 0 && styles.line]}>
              <Text style={[type.h2, { width: 96, color: pick === i ? colors.primary : colors.text }, on && styles.off]}>{s.weight}</Text>
              <FsText variant="body" style={[{ flex: 1, color: colors.muted }]}>{s.weight === bar && hasBar ? `empty bar, ${s.reps} reps` : `${s.reps} reps`}</FsText>
              <Pressable
                hitSlop={8}
                onPress={() => { haptic.tap(); setDone((d) => { const n = new Set(d); if (!n.delete(i)) n.add(i); return n; }); }}
                style={[styles.check, on && { backgroundColor: colors.primary, borderColor: colors.primary }]}
                accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`Warm-up ${i + 1}`}
              >
                {on && <Check color={colors.onPrimary} size={18} strokeWidth={2.6} />}
              </Pressable>
            </Pressable>
          );
        })}

        {hasBar && (
          <View style={{ marginTop: space[5] }}>
            <FsText variant="cardTitle">
              {load.perSide.length ? `Each side for ${load.total} ${label}` : `Just the bar, ${bar} ${label}`}
            </FsText>
            <PlateBar perSide={load.perSide} system={system} />
            {load.short > 0 && <FsText variant="caption" style={{ marginBottom: space[2] }}>{load.short} {load.short === 1 ? label.replace(/s$/, '') : label} short of {shown}: no plates that small.</FsText>}
            <FsText variant="caption" style={{ marginBottom: 6 }}>Bar</FsText>
            <Segmented options={BARS[system].map((b) => ({ key: String(b), label: `${b} ${label}` }))} value={String(bar)} onChange={(k) => setBar(Number(k))} />
          </View>
        )}
        <FsText variant="caption" style={{ marginTop: space[4] }}>Warm-ups aren’t added to your log.</FsText>
      </SheetScroll>
    </BottomSheet>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  weight: { flexDirection: 'row', alignItems: 'center', marginBottom: space[3] },
  stepper: { backgroundColor: colors.surfaceHigh },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 58 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  off: { opacity: 0.4 },
  check: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
}));
