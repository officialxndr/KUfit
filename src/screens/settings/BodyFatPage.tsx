import { View } from 'react-native';

import { SourcesLink } from '@/components/SourcesLink';
import { SwitchRow } from '@/components/ui/form';
import { syncBodyFatGoalWeight } from '@/lib/goalWeight';
import { useSettingsStore } from '@/stores/settingsStore';

export function BodyFatPage() {
  const profile = useSettingsStore((s) => s.profile);
  const setProfile = useSettingsStore((s) => s.setProfile);
  // Both switches change today's lean mass, so a goal set by body fat has to be worked out again.
  return (
    <View>
      <SwitchRow
        first
        title="Estimate from tape measurements"
        sub="Uses the U.S. Navy formula: neck, waist, hips and height. Only fills in when you have no measured number."
        value={profile.navyBodyFatEnabled}
        onValueChange={(v) => { setProfile({ navyBodyFatEnabled: v }); syncBodyFatGoalWeight(); }}
      />
      <SwitchRow
        title="Trust DEXA scans only"
        sub="Between scans, the estimate starts from your last DEXA and ignores other readings, like a body scale’s."
        value={profile.bodyFatEstimateBasis === 'dexaOnly'}
        onValueChange={(v) => { setProfile({ bodyFatEstimateBasis: v ? 'dexaOnly' : 'anyMeasured' }); syncBodyFatGoalWeight(); }}
      />
      <SourcesLink style={{ marginTop: 12 }} />
    </View>
  );
}
