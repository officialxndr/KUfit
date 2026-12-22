import { useState } from 'react';
import { View } from 'react-native';

import { NumberTile, SwitchRow } from '@/components/ui/form';
import { mlToDisplay, toMl, UNIT_LABELS } from '@/lib/units';
import { useSettingsStore } from '@/stores/settingsStore';
import { space } from '@/theme/tokens';

export function WaterPage() {
  const profile = useSettingsStore((s) => s.profile);
  const setProfile = useSettingsStore((s) => s.setProfile);
  const unit = profile.unitSystem;
  const [text, setText] = useState(() => String(mlToDisplay(profile.waterGoalMl, unit)));
  const change = (t: string) => {
    setText(t);
    const n = Number(t.replace(',', '.'));
    if (t.trim() && Number.isFinite(n) && n > 0) setProfile({ waterGoalMl: Math.round(toMl(n, unit)) });
  };
  return (
    <View style={{ gap: space[4] }}>
      <SwitchRow first title="Track water" sub="Adds it under your meals, with one-tap amounts" value={profile.trackWater} onValueChange={(v) => setProfile({ trackWater: v })} />
      {profile.trackWater && <NumberTile label="Daily goal" value={text} onChangeText={change} unit={UNIT_LABELS[unit].volume} size={56} style={{ flex: undefined }} />}
    </View>
  );
}
