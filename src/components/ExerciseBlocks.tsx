import { View, StyleSheet } from 'react-native';

import { PressableScale } from '@/components/anim/PressableScale';
import { FsText } from '@/components/ui';
import { blockRows } from '@/lib/blockRows';
import { loadFactor } from '@/lib/load';
import { toDisplay } from '@/lib/units';
import { colors, radius, space, themedStyles } from '@/theme/tokens';
import type { SessionExercise, UnitSystem } from '@/types';

/** Weight moved in one exercise (kg). Two-dumbbell work counts both hands. */
export const exerciseVolume = (e: SessionExercise) =>
  e.sets.reduce((n, s) => n + s.weightKg * s.reps, 0) * loadFactor(e.exercise);

/** "Dumbbell Incline Press" → "Incline Press": the block is small and the card below has the full name. */
function shortName(e: SessionExercise): string {
  const { name, equipment } = e.exercise;
  const lead = `${equipment ?? ''} `.toLowerCase();
  return lead.length > 1 && name.toLowerCase().startsWith(lead) ? name.slice(lead.length) : name;
}

/**
 * A workout as blocks, one per exercise, each as wide as its share of the row's weight. The
 * selected one is the light block. Bodyweight exercises show reps and get a small block.
 */
export function ExerciseBlocks({ exercises, unit, selected, onSelect }: {
  exercises: SessionExercise[];
  unit: UnitSystem;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const rows = blockRows(exercises);
  return (
    <View style={styles.wrap}>
      {rows.map((row, r) => {
        const most = Math.max(...row.map(exerciseVolume), 1);
        return (
          <View key={row[0].id} style={styles.row}>
            {row.map((e, i) => {
              const volume = exerciseVolume(e);
              const reps = e.sets.reduce((n, s) => n + s.reps, 0);
              const on = e.id === selected;
              const fg = on ? colors.onBlock1 : colors.text;
              const value = volume > 0 ? Math.round(toDisplay(volume, unit)).toLocaleString() : `${reps} reps`;
              return (
                <View key={e.id} style={{ flexGrow: Math.max(volume / most, 0.5), flexBasis: 0 }}>
                  <PressableScale
                    onPress={() => onSelect(e.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${e.exercise.name}, ${value}`}
                    style={{
                      ...styles.block,
                      backgroundColor: on ? colors.block1 : colors.surfaceHigh,
                      borderTopLeftRadius: r === 0 && i === 0 ? radius.md : 6,
                      borderTopRightRadius: r === 0 && i === row.length - 1 ? radius.md : 6,
                      borderBottomLeftRadius: r === rows.length - 1 && i === 0 ? radius.md : 6,
                      borderBottomRightRadius: r === rows.length - 1 && i === row.length - 1 ? radius.md : 6,
                    }}
                  >
                    <FsText variant="cardTitle" numberOfLines={1} style={{ color: fg }}>{value}</FsText>
                    <FsText variant="nav" numberOfLines={2} style={{ color: fg, opacity: 0.75 }}>{shortName(e)}</FsText>
                  </PressableScale>
                </View>
              );
            })}
          </View>
        );
      })}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  wrap: { gap: 3, marginBottom: space[3] },
  row: { flexDirection: 'row', gap: 3 },
  block: { height: 78, paddingHorizontal: 9, paddingTop: 11, overflow: 'hidden' },
}));
