import { useState } from 'react';
import { Alert, View } from 'react-native';

import { Button, FsText, SectionHeader } from '@/components/ui';
import { ChoiceRow, SwitchRow } from '@/components/ui/form';
import { health, healthPlatformLabel } from '@/lib/health';
import { ensureHealthWeightObserver, syncHealthWeights } from '@/lib/healthSync';
import { useActiveCaloriesStore } from '@/stores/activeCaloriesStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { colors, space } from '@/theme/tokens';
import type { ActiveCalorieSource } from '@/types';

const SOURCES: { key: ActiveCalorieSource; label: string; sub: string }[] = [
  { key: 'off', label: 'No', sub: 'Your calorie target stays the same every day' },
  { key: 'auto', label: 'Yes, from anywhere', sub: 'Your watch first, then the app’s own workout estimate' },
  { key: 'watch', label: 'Yes, watch only', sub: `Only what ${healthPlatformLabel} recorded` },
  { key: 'inapp', label: 'Yes, app only', sub: 'Only workouts you log here' },
];

const unavailable = () => Alert.alert(healthPlatformLabel, `${healthPlatformLabel} isn’t available on this phone or in this version of the app.`);

/** Ask for access. Explains itself when that isn't possible. */
async function allow(): Promise<boolean> {
  if (!health.isAvailable()) { unavailable(); return false; }
  if (await health.requestPermissions()) return true;
  Alert.alert('No access yet', `Allow Hale to read your data in ${healthPlatformLabel}, then try again.`);
  return false;
}

export function HealthPage() {
  const profile = useSettingsStore((s) => s.profile);
  const setProfile = useSettingsStore((s) => s.setProfile);
  const [busy, setBusy] = useState(false);

  // Turns on importing, fills in history now, and starts listening for new weigh-ins.
  const connect = async () => {
    setBusy(true);
    try {
      if (!(await allow())) return;
      setProfile({ healthWeightSync: true });
      const n = await syncHealthWeights({ full: true, force: true });
      ensureHealthWeightObserver();
      Alert.alert('Connected', n ? `${n} weigh-in${n === 1 ? '' : 's'} came in. New ones will show up by themselves.` : 'New weigh-ins will show up by themselves.');
    } catch (e) {
      Alert.alert('That didn’t work', String(e));
    } finally { setBusy(false); }
  };
  const toggleWeights = async (v: boolean) => {
    if (v && !(await allow())) return;
    setProfile({ healthWeightSync: v });
    ensureHealthWeightObserver();
    if (v) syncHealthWeights({ full: true, force: true }).catch(() => {});
  };
  const toggleBodyFat = async (v: boolean) => {
    if (!v) { setProfile({ healthBodyFatImport: false }); return; }
    if (!(await allow())) return;
    // Body fat rides along with imported weigh-ins, so this needs those too.
    setProfile({ healthBodyFatImport: true, healthWeightSync: true });
    ensureHealthWeightObserver();
    syncHealthWeights({ full: true, force: true }).catch(() => {});
  };
  const pickSource = (key: ActiveCalorieSource) => {
    setProfile({ activeCalorieSource: key });
    if (key === 'auto' || key === 'watch') {
      if (!health.isAvailable()) unavailable();
      else health.requestPermissions().catch(() => {});
    }
    useActiveCaloriesStore.getState().refresh(key);
  };

  return (
    <View style={{ gap: space[6] }}>
      <View>
        {!profile.healthWeightSync && (
          <View style={{ marginBottom: space[4] }}>
            <FsText variant="body" style={{ color: colors.muted, marginBottom: space[3] }}>
              Bring in weigh-ins, steps and heart rate, so a smart scale or a watch fills things in for you.
            </FsText>
            <Button title={`Connect ${healthPlatformLabel}`} onPress={connect} loading={busy} disabled={busy} />
          </View>
        )}
        <SwitchRow first title="Bring in weigh-ins" sub="Never replaces one you typed yourself" value={profile.healthWeightSync} onValueChange={toggleWeights} />
        <SwitchRow title="Bring in body fat too" sub="Body scales are often off, so this starts switched off. DEXA and your own readings always win." value={profile.healthBodyFatImport} onValueChange={toggleBodyFat} />
      </View>
      <View>
        <SectionHeader title="Eat back what you burn?" />
        {SOURCES.map((o, i) => <ChoiceRow key={o.key} first={i === 0} title={o.label} sub={o.sub} selected={profile.activeCalorieSource === o.key} onPress={() => pickSource(o.key)} />)}
      </View>
    </View>
  );
}
