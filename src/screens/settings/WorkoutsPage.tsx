import { useState } from 'react';
import { Alert, View } from 'react-native';

import { Button, Chip, FsText, SectionHeader } from '@/components/ui';
import { SwitchRow } from '@/components/ui/form';
import { playRestEndHaptic, REST_END_HAPTICS } from '@/lib/haptics';
import { useSettingsStore } from '@/stores/settingsStore';
import { space } from '@/theme/tokens';

export function WorkoutsPage() {
  const profile = useSettingsStore((s) => s.profile);
  const setProfile = useSettingsStore((s) => s.setProfile);

  return (
    <View style={{ gap: space[6] }}>
      <View>
        <SectionHeader title="When rest is over" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {REST_END_HAPTICS.map((h) => (
            <Chip key={h.key} label={h.label} selected={profile.restEndHaptic === h.key} onPress={() => { setProfile({ restEndHaptic: h.key }); playRestEndHaptic(h.key); }} />
          ))}
        </View>
        <FsText variant="caption" style={{ marginTop: space[2] }}>Tap one to feel the vibration.</FsText>
      </View>
      <View>
        <SwitchRow first title="Suggest heavier weights" sub="A quiet line when you finished every set last time" value={profile.weightHints} onValueChange={(v) => setProfile({ weightHints: v })} />
        <SwitchRow title="Show a recap at the end" value={profile.showWorkoutSummary} onValueChange={(v) => setProfile({ showWorkoutSummary: v })} />
        <SwitchRow title="Nudge me when I’m behind" sub="On calories or workouts. Safety warnings always show" value={profile.showCoachingNudges} onValueChange={(v) => setProfile({ showCoachingNudges: v })} />
      </View>
    </View>
  );
}
