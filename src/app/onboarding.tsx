import { useState } from 'react';
import { View, StyleSheet, Pressable, ScrollView, Alert, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Device from 'expo-device';
import { ChevronLeft, Camera, Coffee } from 'lucide-react-native';

import { Meter } from '@/components/mono';
import { FsText, Button, IconButton, Row, Segmented } from '@/components/ui';
import { ChoiceRow, NameInput, NumberTile, SwitchRow } from '@/components/ui/form';
import { MODELS, getModel } from '@/lib/llm/models';
import { downloadModel, cancelDownload, isModelReady, useModelDownload } from '@/lib/llm/modelManager';
import { AI_ENABLED, DEVICE_AI_SUPPORT } from '@/lib/aiConfig';
import { appleAiProblem, appleAiStatus, useAppleAiStatus } from '@/lib/llm/appleAi';
import { DateField } from '@/components/DateField';
import { HeightField } from '@/components/HeightField';
import { Confetti } from '@/components/anim/Confetti';
import { useSettingsStore } from '@/stores/settingsStore';
import { useTourStore } from '@/stores/tourStore';
import { useNavStore } from '@/stores/navStore';
import { ACTIVITY_DESCRIPTIONS } from '@/lib/tdee';
import { health, healthPlatformLabel } from '@/lib/health';
import { syncHealthWeights, ensureHealthWeightObserver } from '@/lib/healthSync';
import { toKg, UNIT_LABELS } from '@/lib/units';
import { haptic } from '@/lib/haptics';
import { pickAvatar, resolveAvatarUri } from '@/lib/avatar';
import { openSupportFlow } from '@/lib/iap';
import { openLink, PRIVACY_URL } from '@/lib/links';
import { useDonationStore } from '@/stores/donationStore';
import { colors, PAGE_PADDING, radius, space, themedStyles, pageGlow } from '@/theme/tokens';
import type { ActiveCalorieSource, ActivityLevel, GoalType, Sex, UnitSystem } from '@/types';

const ACTIVITIES: ActivityLevel[] = ['SEDENTARY', 'LIGHT', 'MODERATE', 'ACTIVE', 'VERY_ACTIVE'];
const PRIVACY_POINTS: [string, string][] = [
  ['No account', 'There’s nothing to sign up for, and nobody else can see your data.'],
  ['No ads or tracking', 'What you log is never sold or used for ads.'],
  ['Free', 'No subscription, and nothing locked away.'],
  ['What does go out', 'Looking up a food sends its name or barcode to Open Food Facts. Label scans and update checks send technical details, like your phone model, but never what you log.'],
];
// The AI step needs something to offer: the iPhone's own model, or a build that can download one.
const HAS_APPLE = !['missing', 'unsupported'].includes(appleAiStatus().state);
const AI_STEP = AI_ENABLED || HAS_APPLE;
const STEPS = AI_STEP ? 8 : 7;
const DONATE_STEP = AI_STEP ? 7 : 6;
const RAM_GB = Device.totalMemory ? Device.totalMemory / 1e9 : null;

export default function Onboarding() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const setProfile = useSettingsStore((s) => s.setProfile);
  const completeOnboarding = useSettingsStore((s) => s.completeOnboarding);

  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [unit, setUnit] = useState<UnitSystem>('IMPERIAL');
  const [sex, setSex] = useState<Sex | null>(null);
  const [heightCm, setHeightCm] = useState<number | null>(null);
  const [birthDate, setBirthDate] = useState('');
  const [activity, setActivity] = useState<ActivityLevel>('MODERATE');
  const [goalType, setGoalType] = useState<GoalType>('MAINTAIN');
  const [goalWeight, setGoalWeight] = useState('');
  const [confetti, setConfetti] = useState(true);
  const [useNavy, setUseNavy] = useState(true);
  const [activeCal, setActiveCal] = useState<ActiveCalorieSource>('off');
  const [showConfetti, setShowConfetti] = useState(false);
  const [aiModel, setAiModel] = useState<string | null>(null);
  const apple = useAppleAiStatus();
  // On by default where the iPhone has it ready: it's private and costs nothing.
  const [useApple, setUseApple] = useState(apple.state === 'ready');
  const dl = useModelDownload();

  const next = () => { haptic.tap(); setStep((s) => Math.min(s + 1, STEPS - 1)); };
  const back = () => { haptic.tap(); setStep((s) => Math.max(s - 1, 0)); };

  const connectHealth = async () => {
    if (!health.isAvailable()) {
      Alert.alert(healthPlatformLabel, `${healthPlatformLabel} isn’t available on this phone. If that changes, it’s in Settings.`);
      return;
    }
    const granted = await health.requestPermissions();
    if (!granted) {
      Alert.alert(healthPlatformLabel, 'No access yet. You can connect it later in Settings.');
      return;
    }
    // Turn on auto-import + backfill history now (matching Settings → Connect), so data
    // imports during setup and keeps syncing afterwards without reconnecting.
    setProfile({ healthWeightSync: true });
    const n = await syncHealthWeights({ full: true, force: true });
    ensureHealthWeightObserver();
    Alert.alert(
      healthPlatformLabel,
      n
        ? `Connected. ${n} weigh-in${n === 1 ? '' : 's'} came in, and new ones will show up by themselves.`
        : 'Connected. New weigh-ins will show up by themselves.'
    );
  };

  const changeAvatar = async () => {
    const uri = await pickAvatar();
    if (uri) setAvatarUri(uri);
  };
  const avatarPreview = resolveAvatarUri(avatarUri);
  const model = getModel(aiModel);

  const finish = () => {
    setProfile({
      name: name.trim() || null,
      avatarUri,
      unitSystem: unit,
      sex,
      heightCm,
      birthDate: birthDate.trim() || null,
      activityLevel: activity,
      goalType,
      goalWeightKg: goalWeight.trim() ? toKg(Number(goalWeight.replace(',', '.')), unit) || null : null,
      confettiEnabled: confetti,
      navyBodyFatEnabled: useNavy,
      activeCalorieSource: activeCal,
      aiModelId: aiModel,
      aiProvider: aiModel ? 'device' : useApple ? 'apple' : 'off',
    });
    completeOnboarding();
    haptic.success();
    // Land on the Dashboard, not wherever the shell last was (e.g. Settings, if onboarding
    // was reached by wiping data) — navStore is in-memory and isn't reset by a wipe.
    useNavStore.getState().setSection('dashboard', 'overview');
    // Brand-new users get the tour chooser open — just Basic / Advanced
    // (the per-section "jump to" list is for replay from Settings → Help).
    useTourStore.getState().openMenu(false);
    router.replace('/(tabs)');
  };

  // Finish onboarding first (replace → tabs), then open the tip jar / Ko-fi so the modal
  // stacks over the Dashboard rather than being discarded by the replace.
  const finishDonate = () => { finish(); openSupportFlow(); };
  const finishRemind = () => { useDonationStore.getState().remindLater(); finish(); };
  const finishDismiss = () => { useDonationStore.getState().dismissForever(); finish(); };

  const page = (title: string, sub?: string) => (
    <View style={{ marginBottom: space[5] }}>
      <FsText variant="display">{title}</FsText>
      {!!sub && <FsText variant="body" style={{ color: colors.muted, marginTop: space[2] }}>{sub}</FsText>}
    </View>
  );

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + space[3] }]}>
        {step > 0 && <IconButton icon={ChevronLeft} label="Back" onPress={back} />}
        <View style={styles.bars} accessibilityLabel={`Step ${step + 1} of ${STEPS}`}>
          {Array.from({ length: STEPS }, (_, i) => <View key={i} style={[styles.bar, i <= step && { backgroundColor: colors.primary }]} />)}
        </View>
      </View>

      <ScrollView key={step} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false}>
        {step === 0 && (
          <>
            <FsText style={styles.hello}>Hello.</FsText>
            <FsText variant="body" style={{ color: colors.muted, marginBottom: space[6] }}>Hale keeps track of food, training and your body, all on this phone.</FsText>
            <NameInput value={name} onChangeText={setName} placeholder="Your name" autoCapitalize="words" returnKeyType="done" />
            <Field label="Units">
              <Segmented value={unit} onChange={setUnit} options={[{ key: 'IMPERIAL', label: 'Pounds, inches' }, { key: 'METRIC', label: 'Kilograms, centimeters' }]} />
            </Field>
          </>
        )}

        {step === 1 && (
          <>
            {page('What you log stays with you')}
            {PRIVACY_POINTS.map(([t, d], i) => <Row key={t} first={i === 0} title={t} sub={d} />)}
            <FsText variant="caption" style={{ marginTop: space[4] }}>The numbers here are estimates to guide you, not medical advice. Check with a doctor before big changes.</FsText>
            <Pressable onPress={() => openLink(PRIVACY_URL)} accessibilityRole="link" hitSlop={8} style={{ alignSelf: 'flex-start', paddingVertical: space[2] }}>
              <FsText variant="caption" style={{ color: colors.primary }}>Read the privacy policy</FsText>
            </Pressable>
          </>
        )}

        {step === 2 && (
          <>
            {page('About you', 'This is how Hale works out what you burn.')}
            <Pressable onPress={changeAvatar} style={styles.avatarRow} accessibilityRole="button">
              {avatarPreview ? <Image source={{ uri: avatarPreview }} style={styles.avatar} /> : <View style={[styles.avatar, styles.blank]}><Camera color={colors.muted} size={24} strokeWidth={1.6} /></View>}
              <FsText variant="body" style={{ color: colors.muted }}>{avatarPreview ? 'Change photo' : 'Add a photo, if you like'}</FsText>
            </Pressable>
            <Field label="Sex">
              <Segmented value={sex ?? ''} onChange={(s) => s && setSex(s)} options={[{ key: 'MALE', label: 'Male' }, { key: 'FEMALE', label: 'Female' }, { key: 'OTHER', label: 'Other' }]} />
            </Field>
            <Field label="Height"><HeightField valueCm={heightCm} onChange={setHeightCm} system={unit} /></Field>
            <Field label="Birthday">
              <DateField value={birthDate || null} onChange={(v) => setBirthDate(v ?? '')} placeholder="Pick a date" minYear={1900} maxYear={new Date().getFullYear()} mode="cascade" />
            </Field>
          </>
        )}

        {step === 3 && (
          <>
            {page('How active are you?', 'On a normal week.')}
            {ACTIVITIES.map((a, i) => (
              <ChoiceRow key={a} first={i === 0} title={a[0] + a.slice(1).toLowerCase().replace('_', ' ')} sub={ACTIVITY_DESCRIPTIONS[a]} selected={activity === a} onPress={() => setActivity(a)} />
            ))}
          </>
        )}

        {step === 4 && (
          <>
            {page('What are you after?', 'This sets your calories and macros. You can change it any time.')}
            <Segmented value={goalType} onChange={setGoalType} options={[{ key: 'LOSE', label: 'Lose' }, { key: 'MAINTAIN', label: 'Hold' }, { key: 'GAIN', label: 'Gain' }]} />
            {goalType !== 'MAINTAIN' && (
              <NumberTile label="Goal weight, if you have one" value={goalWeight} onChangeText={setGoalWeight} unit={UNIT_LABELS[unit].weight} size={64} style={{ flex: undefined, marginTop: space[3] }} />
            )}
          </>
        )}

        {step === 5 && (
          <>
            {page('A few extras', 'All of this is in Settings too.')}
            <Row first title={healthPlatformLabel} sub="Bring in weight, steps and heart rate" right={<Button small variant="soft" title="Connect" onPress={connectHealth} />} />
            <SwitchRow title="Body fat from a tape measure" sub="Worked out from neck, waist, hips and height" value={useNavy} onValueChange={setUseNavy} />
            <SwitchRow title="Eat back what you burn" sub="Adds calories from your watch and workouts to the day" value={activeCal !== 'off'} onValueChange={(v) => setActiveCal(v ? 'auto' : 'off')} />
            <SwitchRow title="Confetti" sub="For personal bests and reaching your goal" value={confetti} onValueChange={(v) => { setConfetti(v); if (v) setShowConfetti(true); }} />
          </>
        )}

        {AI_STEP && step === 6 && (
          <>
            {page('Read labels with AI?', HAS_APPLE ? 'Your iPhone can do this by itself. Photos stay on it.' : `Optional. It runs on your phone, so photos stay here. ${DEVICE_AI_SUPPORT}`)}
            {HAS_APPLE && <ChoiceRow first title="Apple Intelligence" sub={appleAiProblem(apple.state) ?? 'Nothing to download'} selected={useApple && aiModel === null} onPress={() => { setUseApple(true); setAiModel(null); }} />}
            <ChoiceRow first={!HAS_APPLE} title="Not now" sub="The basic label reader still works" selected={!useApple && aiModel === null} onPress={() => { setUseApple(false); setAiModel(null); }} />
            {AI_ENABLED && MODELS.map((m) => (
              <ChoiceRow key={m.id} title={m.label} sub={`${m.description} ${isModelReady(m) ? 'Already downloaded.' : `Downloads ${m.sizeLabel}.`}`} selected={aiModel === m.id} onPress={() => { setUseApple(false); setAiModel(m.id); }} />
            ))}
            {!!model && (
              <View style={{ marginTop: space[4], gap: space[2] }}>
                {RAM_GB != null && RAM_GB + 0.5 < model.minRamGB && (
                  <FsText variant="caption" style={{ color: colors.warning }}>Your phone has about {RAM_GB.toFixed(0)} GB of memory and this one likes {model.minRamGB}. It may be slow or not start.</FsText>
                )}
                {isModelReady(model) ? (
                  <FsText variant="body">Downloaded and ready.</FsText>
                ) : dl.modelId === model.id ? (
                  <>
                    <Meter value={dl.progress} />
                    <FsText variant="caption">{Math.round(dl.progress * 100)}% downloaded. You can keep going.</FsText>
                    <Button title="Stop" variant="soft" onPress={() => cancelDownload()} />
                  </>
                ) : (
                  <>
                    <Button title={`Download, ${model.sizeLabel}`} variant="soft" onPress={() => { haptic.tap(); downloadModel(model); }} />
                    <FsText variant="caption">Best on Wi-Fi. You can keep going while it downloads.</FsText>
                  </>
                )}
              </View>
            )}
            {dl.error && <FsText variant="caption" style={{ color: colors.warning, marginTop: space[2] }}>The download stopped. You can try again here or in Settings.</FsText>}
          </>
        )}

        {step === DONATE_STEP && page('You’re all set', 'Hale is free, with no ads and nothing locked. If you’d like to help keep it that way, you can buy me a coffee. It unlocks nothing.')}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space[3] }]}>
        {step === DONATE_STEP ? (
          <>
            <Button title="Start using Hale" onPress={finishRemind} />
            <Button title="Buy me a coffee" icon={Coffee} variant="soft" onPress={finishDonate} />
            <Button title="Don’t ask me again" variant="ghost" onPress={finishDismiss} />
          </>
        ) : (
          <>
            <Button title="Continue" onPress={next} />
            {step === 0 && <Button title="Skip setup" variant="ghost" onPress={finish} />}
          </>
        )}
      </View>
      {showConfetti && <Confetti onDone={() => setShowConfetti(false)} />}
    </View>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: space[4], gap: 6 }}>
      <FsText variant="caption">{label}</FsText>
      {children}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, ...pageGlow() },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[4], minHeight: 56, paddingHorizontal: PAGE_PADDING, paddingBottom: space[2] },
  bars: { flex: 1, flexDirection: 'row', gap: 5 },
  bar: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.border },
  body: { padding: PAGE_PADDING, paddingTop: space[5], paddingBottom: 40, width: '100%', maxWidth: 560, alignSelf: 'center' },
  hello: { fontSize: 88, lineHeight: 98, fontWeight: '300', marginLeft: -4 },
  footer: { paddingHorizontal: PAGE_PADDING, paddingTop: space[2], gap: space[2], width: '100%', maxWidth: 560, alignSelf: 'center' },
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: space[4] },
  avatar: { width: 72, height: 72, borderRadius: radius.full, backgroundColor: colors.surface },
  blank: { alignItems: 'center', justifyContent: 'center' },
}));
