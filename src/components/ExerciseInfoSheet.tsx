import { useState } from 'react';
import { View } from 'react-native';

import { BottomSheet, SheetScroll } from '@/components/BottomSheet';
import { ExerciseDemo } from '@/components/ExerciseDemo';
import { MuscleLine, Steps } from '@/components/ExerciseFacts';
import { FsText } from '@/components/ui';
import { useLayout } from '@/lib/useLayout';
import { space } from '@/theme/tokens';
import type { Exercise } from '@/types';

/**
 * A quick look at an exercise without leaving what you're doing: opened by holding a row in the
 * picker or the swap list, and by tapping an exercise's name mid-workout.
 */
export function ExerciseInfoSheet({ exercise, onClose }: { exercise: Exercise | null; onClose: () => void }) {
  const { height } = useLayout();
  const [last, setLast] = useState(exercise);
  if (exercise && exercise !== last) setLast(exercise); // keep the content while it slides away
  return (
    <BottomSheet visible={!!exercise} onClose={onClose}>
      {last && (
        <SheetScroll style={{ flexShrink: 1, marginHorizontal: -space[5] }} contentContainerStyle={{ paddingHorizontal: space[5] }} showsVerticalScrollIndicator={false}>
          <FsText variant="h1" numberOfLines={2}>{last.name}</FsText>
          <FsText variant="caption">{[last.equipment, last.muscleGroup].filter(Boolean).join(', ')}</FsText>
          <ExerciseDemo exercise={last} height={Math.min(340, height * 0.4)} style={{ marginVertical: space[2], marginHorizontal: -space[5] + 12 }} />
          <MuscleLine exercise={last} />
          {last.coachingNote && !last.coachingNoteHidden ? <FsText variant="body" style={{ marginTop: space[4] }}>{last.coachingNote}</FsText> : null}
          <View style={{ marginTop: space[5], marginBottom: space[4] }}><Steps steps={last.instructions} /></View>
        </SheetScroll>
      )}
    </BottomSheet>
  );
}
