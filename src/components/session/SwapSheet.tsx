import { useMemo, useState } from 'react';
import { ScrollView, View, StyleSheet } from 'react-native';
import { Search } from 'lucide-react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Chip, FsText, Row } from '@/components/ui';
import { TextInput } from '@/components/ui/Text';
import { alternativesFor } from '@/lib/alternatives';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { colors, radius, space, themedStyles } from '@/theme/tokens';
import type { Exercise } from '@/types';

/** Pick a stand-in when the machine is taken: same muscle, mixed equipment, best match first. */
export function SwapSheet({ exercise, inWorkout, onPick, onClose }: {
  /** The exercise being replaced; null = closed. */
  exercise: Exercise | null;
  inWorkout: string[];
  onPick: (ex: Exercise) => void;
  onClose: () => void;
}) {
  const [last, setLast] = useState(exercise);
  if (exercise && exercise !== last) setLast(exercise); // keep the content while it slides away
  const [q, setQ] = useState('');
  const [gear, setGear] = useState<string | null>(null);
  const all = useMemo(() => (last ? workoutRepo.getAllExercises() : []), [last]);
  const best = useMemo(() => (last ? alternativesFor(last, all, 40, inWorkout) : []), [last, all, inWorkout.join()]);
  const gears = useMemo(() => [...new Set(best.map((e) => e.equipment).filter((g): g is string => !!g))].slice(0, 8), [best]);
  const list = q.trim()
    ? workoutRepo.searchExercises(q.trim()).slice(0, 40)
    : best.filter((e) => !gear || e.equipment === gear).slice(0, 14);
  const close = () => { setQ(''); setGear(null); onClose(); };

  return (
    <BottomSheet visible={!!exercise} onClose={close}>
      <FsText variant="caption">Swap</FsText>
      <FsText variant="h1" numberOfLines={2} style={{ marginBottom: space[3] }}>{last?.name ?? ''}</FsText>
      <View style={styles.search}>
        <Search color={colors.muted} size={18} />
        <TextInput value={q} onChangeText={setQ} placeholder="Or search any exercise" placeholderTextColor={colors.muted} style={styles.input} autoCorrect={false} />
      </View>
      {!q.trim() && gears.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0, marginBottom: space[2] }} contentContainerStyle={{ gap: 6 }}>
          <Chip label="Any equipment" selected={!gear} onPress={() => setGear(null)} />
          {gears.map((g) => <Chip key={g} label={g} selected={gear === g} onPress={() => setGear(g)} />)}
        </ScrollView>
      )}
      <ScrollView style={{ flexShrink: 1, minHeight: 280 }} keyboardShouldPersistTaps="handled">
        {list.length === 0 && <FsText variant="caption">{q.trim() ? 'Nothing found.' : 'No close match. Search for one above.'}</FsText>}
        {list.map((e, i) => (
          <Row key={e.id} first={i === 0} title={e.name} sub={[e.equipment, e.musclesPrimary[0]].filter(Boolean).join(', ')} onPress={() => { onPick(e); close(); }} />
        ))}
        <FsText variant="caption" style={{ marginVertical: space[4] }}>Changes this workout only. Sets you’ve finished stay logged.</FsText>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: space[2], backgroundColor: colors.surfaceHigh, borderRadius: radius.full, paddingHorizontal: 16, marginBottom: space[3] },
  input: { flex: 1, color: colors.text, paddingVertical: 12, fontSize: 15 },
}));
