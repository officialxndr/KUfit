import { View } from 'react-native';

import { StatTile, TileGrid } from '@/components/mono';
import { HeartRatePanel } from '@/components/HeartRatePanel';
import { useSettingsStore } from '@/stores/settingsStore';
import { ageFromBirthDate } from '@/lib/targets';
import { formatVolume } from '@/lib/units';
import { space } from '@/theme/tokens';
import type { WorkoutSession } from '@/types';

export const sessionMinutes = (s: WorkoutSession) => (s.finishedAt
  ? Math.max(1, Math.round((new Date(s.finishedAt).getTime() - new Date(s.startedAt).getTime()) / 60000))
  : null);

/**
 * The numbers for one workout, plus heart rate. Shared by the recap after finishing
 * (`app/workout-summary.tsx`) and the History sheet (`WorkoutSummarySheet`).
 */
export function WorkoutSummaryBody({ session }: { session: WorkoutSession }) {
  const profile = useSettingsStore((s) => s.profile);
  const sets = session.exercises.reduce((n, e) => n + e.sets.length, 0);
  const minutes = sessionMinutes(session);
  return (
    <View style={{ gap: space[2] }}>
      <TileGrid>
        <StatTile label="Lifted" value={formatVolume(session.totalVolume ?? 0, profile.unitSystem)} accent />
        <StatTile label="Sets" value={String(sets)} />
      </TileGrid>
      <TileGrid>
        <StatTile label="Minutes" value={minutes != null ? String(minutes) : '–'} />
        <StatTile label="Calories" value={session.caloriesBurned != null ? String(Math.round(session.caloriesBurned)) : '–'} />
        <StatTile label="Exercises" value={String(session.exercises.length)} />
      </TileGrid>
      {session.avgHeartRate != null && (
        <HeartRatePanel
          avg={session.avgHeartRate}
          min={session.minHeartRate ?? null}
          max={session.maxHeartRate ?? null}
          samples={session.heartRateSamples ?? null}
          age={ageFromBirthDate(profile.birthDate)}
        />
      )}
    </View>
  );
}
