import { useMemo, useState } from 'react';
import { ScrollView } from 'react-native';

import { BottomSheet, SheetScroll } from '@/components/BottomSheet';
import { ExerciseInfoSheet } from '@/components/ExerciseInfoSheet';
import { TradePlaces } from '@/components/session/SetMoments';
import { SearchField } from '@/components/mono';
import { Chip, FsText, Row } from '@/components/ui';
import { alternativesFor } from '@/lib/alternatives';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { colors, space } from '@/theme/tokens';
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
  const [info, setInfo] = useState<Exercise | null>(null);
  const all = useMemo(() => (last ? workoutRepo.getAllExercises() : []), [last]);
  const best = useMemo(() => (last ? alternativesFor(last, all, 40, inWorkout) : []), [last, all, inWorkout.join()]);
  const gears = useMemo(() => [...new Set(best.map((e) => e.equipment).filter((g): g is string => !!g))].slice(0, 8), [best]);
  const list = q.trim()
    ? workoutRepo.searchExercises(q.trim()).slice(0, 40)
    : best.filter((e) => !gear || e.equipment === gear).slice(0, 14);
  const close = () => { setQ(''); setGear(null); onClose(); };
  // The picked one, while the two trade places. Cleared when the sheet opens again.
  const [trade, setTrade] = useState<Exercise | null>(null);
  const [open, setOpen] = useState(!!exercise);
  if (!!exercise !== open) { setOpen(!!exercise); if (exercise) setTrade(null); }

  return (
    <BottomSheet visible={!!exercise} onClose={close}>
      <FsText variant="caption">Swap</FsText>
      {trade ? <TradePlaces from={last?.name ?? ''} to={trade.name} onDone={close} /> : (
      <>
      <FsText variant="h1" numberOfLines={2} style={{ marginBottom: space[3] }}>{last?.name ?? ''}</FsText>
      <SearchField value={q} onChangeText={setQ} placeholder="Or search any exercise" style={{ backgroundColor: colors.surfaceHigh, marginBottom: space[3] }} />
      {!q.trim() && gears.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0, marginBottom: space[2] }} contentContainerStyle={{ gap: 6 }}>
          <Chip label="Any equipment" selected={!gear} onPress={() => setGear(null)} />
          {gears.map((g) => <Chip key={g} label={g} selected={gear === g} onPress={() => setGear(g)} />)}
        </ScrollView>
      )}
      <SheetScroll style={{ flexShrink: 1, minHeight: 280 }} keyboardShouldPersistTaps="handled">
        {list.length === 0 && <FsText variant="caption">{q.trim() ? 'Nothing found.' : 'No close match. Search for one above.'}</FsText>}
        {list.map((e, i) => (
          <Row key={e.id} first={i === 0} title={e.name} sub={[e.equipment, e.musclesPrimary[0]].filter(Boolean).join(', ')} onPress={() => { setTrade(e); onPick(e); }} onLongPress={() => setInfo(e)} />
        ))}
        <FsText variant="caption" style={{ marginVertical: space[4] }}>Hold an exercise to see how it’s done. Swapping changes this workout only. Sets you’ve finished stay logged.</FsText>
      </SheetScroll>
      </>
      )}
      <ExerciseInfoSheet exercise={info} onClose={() => setInfo(null)} />
    </BottomSheet>
  );
}
