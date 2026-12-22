import { useMemo, useState } from 'react';
import { View, StyleSheet, Alert, ScrollView } from 'react-native';
import { useRouter } from 'expo-router';

import { BodyFigure } from '@/components/BodyFigure';
import { ModalHeader } from '@/components/ModalHeader';
import { Columns } from '@/components/mono';
import { Button, FsText, SectionHeader, Segmented } from '@/components/ui';
import { TextInput } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { SITES } from '@/lib/measureSites';
import {
  idealProportions, proportionProgress, frameFromWrist, PROPORTION_INVERSE, type Frame, type ProportionKey,
} from '@/lib/proportions';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { UNIT_LABELS, inchesToCm } from '@/lib/units';
import { useSettingsStore } from '@/stores/settingsStore';
import { colors, PAGE_PADDING, radius, space, themedStyles } from '@/theme/tokens';

const round1 = (n: number) => Math.round(n * 10) / 10;
const FRAME_LABEL: Record<Frame, string> = { small: 'Small frame', medium: 'Medium frame', large: 'Large frame' };

/**
 * Ideal sizes from a wrist (+ optional ankle) circumference. The wrist is almost pure bone and barely
 * changes, so it's config (`profile.wristCm/ankleCm`), not a tracked measurement. Shows the
 * McCallum/golden-ratio/Reeves targets on the figure and applies them into `measurementGoals` in one
 * tap (see `lib/proportions.ts`).
 */
export default function Proportions() {
  const router = useRouter();
  const profile = useSettingsStore((s) => s.profile);
  const setProfile = useSettingsStore((s) => s.setProfile);
  const imperial = profile.unitSystem === 'IMPERIAL';
  const unit = UNIT_LABELS[profile.unitSystem].smallLength;
  const toLen = (cm: number) => (imperial ? cm / 2.54 : cm);

  const [wrist, setWrist] = useState(profile.wristCm != null ? String(round1(toLen(profile.wristCm))) : '');
  const [ankle, setAnkle] = useState(profile.ankleCm != null ? String(round1(toLen(profile.ankleCm))) : '');
  const [view, setView] = useState<'ideal' | 'togo'>('ideal');
  const [saved, setSaved] = useState(false);

  const read = (t: string) => { const n = Number(t.trim().replace(',', '.')); return n > 0 ? (imperial ? inchesToCm(n) : n) : null; };
  const wristCm = read(wrist);
  const ankleCm = read(ankle);
  const latest = useMemo(() => healthRepo.getLatestMeasurementBySite(), []);
  const targets = idealProportions(wristCm, ankleCm);
  const frame = frameFromWrist(wristCm);

  // Kept even without tapping the button, so each spot can show its ideal size.
  const persist = () => setProfile({ wristCm, ankleCm });
  const close = () => { persist(); router.back(); };

  const applyAll = () => {
    if (!targets) return Alert.alert('Add your wrist first', 'Your ideal sizes are worked out from it.');
    persist();
    const goals: Record<string, number> = { ...(profile.measurementGoals ?? {}) };
    for (const [key, cm] of Object.entries(targets)) goals[key] = round1(cm);
    setProfile({ measurementGoals: goals });
    haptic.success();
    setSaved(true);
  };

  const label = (key: ProportionKey) => {
    if (!targets) return null;
    if (view === 'ideal') return toLen(targets[key]).toFixed(1);
    const p = proportionProgress((latest?.[key] as number | null | undefined) ?? null, targets[key], PROPORTION_INVERSE.has(key));
    if (p.state === 'reached' || p.state === 'on_target') return 'There';
    if (p.state === 'building') return `+${round1(toLen(p.remaining))}`;
    if (p.state === 'over') return `–${round1(toLen(p.over))}`;
    return null;
  };

  return (
    <View style={styles.screen}>
      <ModalHeader title="Ideal sizes" onClose={close} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false}>
        <Columns
          left={
            <View>
              <View style={{ flexDirection: 'row', gap: space[2] }}>
                <Field label="Wrist" value={wrist} unit={unit} onChangeText={(t) => { setWrist(t); setSaved(false); }} onEndEditing={persist} autoFocus={!wrist} />
                <Field label="Ankle, optional" value={ankle} unit={unit} onChangeText={(t) => { setAnkle(t); setSaved(false); }} onEndEditing={persist} />
              </View>
              <FsText variant="caption" style={{ marginTop: space[3], marginBottom: space[4] }}>
                {frame ? `${FRAME_LABEL[frame]}. ` : ''}Measure just above the wrist bone. Your wrist is almost all bone, so it says how big your frame is. An ankle makes the leg sizes more exact.
              </FsText>
              {targets && <Button title={saved ? 'Saved as your goals' : 'Use these as my goals'} disabled={saved} onPress={applyAll} style={{ marginBottom: space[5] }} />}
              {targets && (
                <View style={{ marginBottom: space[5] }}>
                  <SectionHeader title="Good to know" />
                  <FsText variant="body" style={{ color: colors.muted }}>
                    These sizes come from classic bodybuilding ideals (McCallum, the golden ratio and Steve Reeves). They’re a guideline, not a rule, and shift with your build.
                    Reeves aimed for a neck, flexed arms and flexed calves of about the same size. The waist is the one to keep small, by losing fat overall.
                  </FsText>
                </View>
              )}
            </View>
          }
          right={targets ? (
            <View>
              <Segmented value={view} onChange={setView} options={[{ key: 'ideal', label: `Ideal (${unit})` }, { key: 'togo', label: 'To go' }]} style={{ marginBottom: space[2] }} />
              <BodyFigure values={Object.fromEntries(SITES.map((s) => [s.key, label(s.key)]))} />
            </View>
          ) : null}
        />
      </ScrollView>
    </View>
  );
}

function Field({ label, value, unit, onChangeText, onEndEditing, autoFocus = false }: {
  label: string; value: string; unit: string; onChangeText: (t: string) => void; onEndEditing: () => void; autoFocus?: boolean;
}) {
  return (
    <View style={styles.field}>
      <FsText variant="caption">{label}</FsText>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
        <TextInput
          value={value} onChangeText={onChangeText} onEndEditing={onEndEditing} autoFocus={autoFocus}
          placeholder="–" placeholderTextColor={colors.muted} keyboardType="decimal-pad" accessibilityLabel={label} style={styles.input}
        />
        <FsText variant="cardTitle" style={{ color: colors.muted }}>{unit}</FsText>
      </View>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: PAGE_PADDING, paddingTop: space[2], paddingBottom: 80, width: '100%', maxWidth: 900, alignSelf: 'center' },
  field: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 8 },
  input: { flex: 1, minWidth: 0, color: colors.text, fontSize: 40, paddingVertical: 2 },
}));
