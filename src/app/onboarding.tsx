import { useState } from 'react';
import { View, StyleSheet, Pressable, ScrollView, Switch, Alert, Image } from 'react-native';
import { TextInput } from '@/components/ui/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Device from 'expo-device';
import { Dumbbell, ChevronLeft, Sparkles, ShieldCheck, Check, UserCircle, Camera, Coffee, Download } from 'lucide-react-native';

import { FsText, Button, Chip } from '@/components/ui';
import { MODELS, getModel } from '@/lib/llm/models';
import { downloadModel, cancelDownload, isModelReady, useModelDownload } from '@/lib/llm/modelManager';
import { AI_ENABLED, DEVICE_AI_SUPPORT } from '@/lib/aiConfig';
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
import { useDonationStore } from '@/stores/donationStore';
import { colors, radius, space, themedStyles, tint } from '@/theme/tokens';
import type { ActiveCalorieSource, ActivityLevel, GoalType, Sex, UnitSystem } from '@/types';

const SEXES: Sex[] = ['MALE', 'FEMALE', 'OTHER'];
const ACTIVITIES: ActivityLevel[] = ['SEDENTARY', 'LIGHT', 'MODERATE', 'ACTIVE', 'VERY_ACTIVE'];
const GOALS: GoalType[] = ['LOSE', 'MAINTAIN', 'GAIN'];
const ACTIVE_CAL: { key: ActiveCalorieSource; label: string }[] = [
  { key: 'off', label: 'Off' },
  { key: 'auto', label: 'Automatic' },
  { key: 'watch', label: 'Watch only' },
  { key: 'inapp', label: 'In-app only' },
];
const PRIVACY_POINTS: [string, string][] = [
  ['No account, no servers', "Everything you log stays on your device — we literally can't see your data."],
  ['Never sold or tracked', 'No ads, no analytics, no tracking SDKs. Your health data is yours alone.'],
  ['Free forever', 'No subscriptions, no paywalls, nothing locked away. Tips are optional.'],
  ['Only food lookups go out', 'Searching a food sends just the name/barcode to Open Food Facts — never your personal info.'],
];
// The on-device-AI step only exists in a build that includes AI (AI=1, the default).
const STEPS = AI_ENABLED ? 8 : 7;
const DONATE_STEP = AI_ENABLED ? 7 : 6;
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
  const dl = useModelDownload();

  const next = () => { haptic.tap(); setStep((s) => Math.min(s + 1, STEPS - 1)); };
  const back = () => { haptic.tap(); setStep((s) => Math.max(s - 1, 0)); };

  const connectHealth = async () => {
    if (!health.isAvailable()) {
      Alert.alert(healthPlatformLabel, `${healthPlatformLabel} activates in a full build of the app — you can connect it later from Settings → Health.`);
      return;
    }
    const granted = await health.requestPermissions();
    if (!granted) {
      Alert.alert(healthPlatformLabel, 'Permission wasn’t granted. You can connect later in Settings → Health.');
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
        ? `Connected — imported ${n} weigh-in${n === 1 ? '' : 's'}; new ones sync automatically.`
        : 'Connected — your weight, activity and heart rate will sync automatically.'
    );
  };

  const changeAvatar = async () => {
    const uri = await pickAvatar();
    if (uri) setAvatarUri(uri);
  };
  const avatarPreview = resolveAvatarUri(avatarUri);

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
      goalWeightKg: goalWeight.trim() ? toKg(Number(goalWeight), unit) : null,
      confettiEnabled: confetti,
      navyBodyFatEnabled: useNavy,
      activeCalorieSource: activeCal,
      aiModelId: aiModel,
      aiProvider: aiModel ? 'device' : 'off',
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

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + space[3] }]}>
        {step > 0 ? (
          <Pressable onPress={back} hitSlop={10}><ChevronLeft color={colors.text} size={24} /></Pressable>
        ) : <View style={{ width: 24 }} />}
        <View style={styles.dots}>
          {Array.from({ length: STEPS }).map((_, i) => (
            <View key={i} style={[styles.dot, i === step && styles.dotActive]} />
          ))}
        </View>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: space[4], paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {step === 0 && (
          <>
            <View style={styles.brand}><Dumbbell color={colors.primary} size={40} /></View>
            <FsText variant="display" style={{ textAlign: 'center' }}>Welcome to Hale</FsText>
            <FsText variant="bodyMedium" style={{ textAlign: 'center', color: colors.muted, marginBottom: space[6] }}>
              Your private, local-first fitness log. Let's set up your profile.
            </FsText>
            <Field label="What should we call you?">
              <TextInput value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={colors.muted} style={styles.input} />
            </Field>
            <Field label="Units">
              <View style={styles.chipRow}>
                <Chip label="Imperial (lb)" selected={unit === 'IMPERIAL'} onPress={() => setUnit('IMPERIAL')} />
                <Chip label="Metric (kg)" selected={unit === 'METRIC'} onPress={() => setUnit('METRIC')} />
              </View>
            </Field>
          </>
        )}

        {step === 1 && (
          <>
            <View style={styles.brand}><ShieldCheck color={colors.primary} size={38} /></View>
            <FsText variant="display" style={{ textAlign: 'center' }}>Private by design</FsText>
            <FsText variant="bodyMedium" style={{ textAlign: 'center', color: colors.muted, marginBottom: space[6] }}>
              The promise behind Hale — and it never changes:
            </FsText>
            {PRIVACY_POINTS.map(([t, d]) => (
              <View key={t} style={styles.valueRow}>
                <Check color={colors.success} size={18} style={{ marginTop: 2 }} />
                <View style={{ flex: 1 }}>
                  <FsText variant="bodyMedium">{t}</FsText>
                  <FsText variant="caption">{d}</FsText>
                </View>
              </View>
            ))}
            <FsText variant="caption" style={{ color: colors.muted, marginTop: space[4], lineHeight: 17 }}>
              One note: the numbers Hale shows — body fat, calories, goals — are estimates to guide you, not medical advice.
            </FsText>
          </>
        )}

        {step === 2 && (
          <>
            <FsText variant="display">About you</FsText>
            <FsText variant="caption" style={{ marginBottom: space[6] }}>Used to estimate your calorie needs (TDEE).</FsText>
            <Pressable onPress={changeAvatar} style={styles.avatarRow}>
              {avatarPreview ? (
                <Image source={{ uri: avatarPreview }} style={styles.avatarImg} />
              ) : (
                <View style={[styles.avatarImg, styles.avatarPlaceholder]}><UserCircle color={colors.muted} size={36} /></View>
              )}
              <View style={{ flex: 1 }}>
                <FsText variant="bodyMedium">Profile photo</FsText>
                <FsText variant="caption">Optional — tap to add a picture</FsText>
              </View>
              <Camera color={colors.primary} size={20} />
            </Pressable>
            <Field label="Sex">
              <View style={styles.chipRow}>
                {SEXES.map((s) => <Chip key={s} label={s[0] + s.slice(1).toLowerCase()} selected={sex === s} onPress={() => setSex(s)} />)}
              </View>
            </Field>
            <Field label="Height">
              <HeightField valueCm={heightCm} onChange={setHeightCm} system={unit} />
            </Field>
            <Field label="Birth date">
              <DateField
                value={birthDate || null}
                onChange={(v) => setBirthDate(v ?? '')}
                placeholder="Select your birth date"
                minYear={1900}
                maxYear={new Date().getFullYear()}
                mode="cascade"
              />
            </Field>
          </>
        )}

        {step === 3 && (
          <>
            <FsText variant="display">Activity level</FsText>
            <FsText variant="caption" style={{ marginBottom: space[4] }}>How active are you day to day?</FsText>
            <View style={{ gap: space[2] }}>
              {ACTIVITIES.map((a) => (
                <Pressable key={a} onPress={() => setActivity(a)} style={[styles.option, activity === a && styles.optionOn]}>
                  <FsText variant="bodyMedium">{a[0] + a.slice(1).toLowerCase().replace('_', ' ')}</FsText>
                  <FsText variant="caption">{ACTIVITY_DESCRIPTIONS[a]}</FsText>
                </Pressable>
              ))}
            </View>
          </>
        )}

        {step === 4 && (
          <>
            <FsText variant="display">Your goal</FsText>
            <FsText variant="caption" style={{ marginBottom: space[6] }}>This drives your calorie & macro targets.</FsText>
            <Field label="I want to">
              <View style={styles.chipRow}>
                {GOALS.map((g) => <Chip key={g} label={g[0] + g.slice(1).toLowerCase()} selected={goalType === g} onPress={() => setGoalType(g)} />)}
              </View>
            </Field>
            {goalType !== 'MAINTAIN' && (
              <Field label={`Goal weight (${UNIT_LABELS[unit].weight})`}>
                <TextInput value={goalWeight} onChangeText={setGoalWeight} placeholder="optional" placeholderTextColor={colors.muted} keyboardType="decimal-pad" style={styles.input} />
              </Field>
            )}
          </>
        )}

        {step === 5 && (
          <>
            <FsText variant="display">Preferences</FsText>
            <FsText variant="caption" style={{ marginBottom: space[6] }}>Optional — change any of these later in Settings.</FsText>

            <View style={styles.healthBlock}>
              <FsText variant="bodyMedium">Connect {healthPlatformLabel}</FsText>
              <FsText variant="caption" style={{ color: colors.muted, marginBottom: space[2] }}>
                Optional. Sync your weight, steps and heart rate — read-only, and it never leaves your device.
              </FsText>
              <Button title={`Connect ${healthPlatformLabel}`} variant="ghost" onPress={connectHealth} />
            </View>

            <ToggleRow
              label="Celebration confetti"
              desc="A confetti burst when you hit a PR or your goal weight."
              value={confetti}
              onValueChange={setConfetti}
            />
            <Pressable onPress={() => { haptic.tap(); setConfetti(true); setShowConfetti(true); }} style={styles.previewBtn}>
              <Sparkles color={colors.primary} size={16} />
              <FsText variant="bodyMedium" style={{ color: colors.primary }}>Preview confetti</FsText>
            </Pressable>

            <ToggleRow
              label="U.S. Navy body-fat estimate"
              desc="Estimate body-fat % from tape measurements (neck/waist/hips) + your height."
              value={useNavy}
              onValueChange={setUseNavy}
            />

            <View style={{ marginTop: space[4] }}>
              <FsText variant="caption" style={{ marginBottom: 4 }}>Add active calories to your budget</FsText>
              <FsText variant="caption" style={{ color: colors.muted, marginBottom: space[2] }}>
                Eat back energy burned from workouts or your Apple Watch / Health.
              </FsText>
              <View style={styles.chipRow}>
                {ACTIVE_CAL.map((o) => (
                  <Chip key={o.key} label={o.label} selected={activeCal === o.key} onPress={() => setActiveCal(o.key)} />
                ))}
              </View>
            </View>
          </>
        )}

        {AI_ENABLED && step === 6 && (
          <>
            <View style={styles.brand}><Sparkles color={colors.primary} size={36} /></View>
            <FsText variant="display" style={{ textAlign: 'center' }}>On-device AI scanning</FsText>
            <FsText variant="bodyMedium" style={{ textAlign: 'center', color: colors.muted, marginBottom: space[3] }}>
              Optional. Download a small AI model that reads Nutrition Facts labels by looking at the
              photo — fully on your phone, offline, and more accurate than basic text scanning. Skip it
              and the built-in scanner is used instead.
            </FsText>
            <FsText variant="caption" style={{ textAlign: 'center', color: colors.muted, marginBottom: space[6] }}>
              {DEVICE_AI_SUPPORT}
            </FsText>

            {MODELS.map((m) => {
              const selected = aiModel === m.id;
              const ready = isModelReady(m);
              const lowRam = RAM_GB != null && RAM_GB + 0.5 < m.minRamGB;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => setAiModel(selected ? null : m.id)}
                  style={[styles.option, selected && styles.optionOn, { marginBottom: space[2] }]}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <FsText variant="bodyMedium">{m.label}</FsText>
                    <FsText variant="caption" style={{ color: ready ? colors.success : colors.muted }}>
                      {ready ? 'Downloaded' : m.sizeLabel}
                    </FsText>
                  </View>
                  <FsText variant="caption">{m.description}</FsText>
                  {selected && lowRam && (
                    <FsText variant="caption" style={{ color: colors.warning, marginTop: 4 }}>
                      Your device has about {RAM_GB!.toFixed(0)} GB RAM — this works best on {m.minRamGB} GB
                      phones and may run slowly or fail to load.
                    </FsText>
                  )}
                </Pressable>
              );
            })}

            <Pressable
              onPress={() => setAiModel(null)}
              style={[styles.option, aiModel === null && styles.optionOn, { marginBottom: space[3] }]}
            >
              <FsText variant="bodyMedium">Skip for now</FsText>
              <FsText variant="caption">Use the built-in on-device scanner. You can add AI later in Settings.</FsText>
            </Pressable>

            {aiModel && (() => {
              const def = getModel(aiModel);
              if (!def) return null;
              if (isModelReady(def)) {
                return (
                  <FsText variant="caption" style={{ color: colors.success, textAlign: 'center' }}>
                    Model downloaded — you're all set.
                  </FsText>
                );
              }
              if (dl.modelId === aiModel) {
                return (
                  <View>
                    <View style={styles.progressTrack}>
                      <View style={[styles.progressFill, { width: `${Math.round(dl.progress * 100)}%` }]} />
                    </View>
                    <FsText variant="caption" style={{ textAlign: 'center', marginTop: 6 }}>
                      Downloading… {Math.round(dl.progress * 100)}%
                    </FsText>
                    <Button title="Cancel download" variant="ghost" onPress={() => cancelDownload()} />
                  </View>
                );
              }
              return (
                <View>
                  <Button title={`Download now (${def.sizeLabel})`} onPress={() => { haptic.tap(); downloadModel(def); }} />
                  <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 8 }}>
                    <Download color={colors.muted} size={14} />
                    <FsText variant="caption" style={{ color: colors.muted, textAlign: 'center' }}>
                      Large download — Wi-Fi recommended. Keeps going in the background; you can continue.
                    </FsText>
                  </View>
                </View>
              );
            })()}
            {dl.error && (
              <FsText variant="caption" style={{ color: colors.danger, textAlign: 'center', marginTop: space[2] }}>
                Download failed — you can try again from Settings.
              </FsText>
            )}
          </>
        )}

        {step === DONATE_STEP && (
          <>
            <View style={styles.brand}><Coffee color={colors.primary} size={36} /></View>
            <FsText variant="display" style={{ textAlign: 'center' }}>One last thing</FsText>
            <FsText variant="bodyMedium" style={{ textAlign: 'center', color: colors.muted, marginBottom: space[6] }}>
              Hale is free forever — no ads, no subscriptions, nothing paywalled. If you'd like to help keep it
              that way, you can buy me a coffee. Totally your call, and it unlocks nothing.
            </FsText>
            <View style={{ gap: space[2] }}>
              <Button title="Buy me a coffee" onPress={finishDonate} />
              <Button title="Remind me later" variant="ghost" onPress={finishRemind} />
              <Button title="No thanks" variant="ghost" onPress={finishDismiss} />
            </View>
            <FsText variant="caption" style={{ textAlign: 'center', color: colors.muted, marginTop: space[4] }}>
              You can always do this later from Settings → Buy the dev a coffee.
            </FsText>
          </>
        )}
      </ScrollView>

      {step < STEPS - 1 && (
        <View style={[styles.footer, { paddingBottom: insets.bottom || space[4] }]}>
          <Button title="Continue" onPress={next} />
          {step === 0 && (
            <Pressable onPress={finish} style={{ alignItems: 'center', paddingTop: space[3] }}>
              <FsText variant="caption">Skip for now</FsText>
            </Pressable>
          )}
        </View>
      )}
      {showConfetti && <Confetti onDone={() => setShowConfetti(false)} />}
    </View>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ marginBottom: space[4] }}>
      <FsText variant="caption" style={{ marginBottom: 6 }}>{label}</FsText>
      {children}
    </View>
  );
}

function ToggleRow({ label, desc, value, onValueChange }: {
  label: string; desc: string; value: boolean; onValueChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.toggleRow}>
      <View style={{ flex: 1, marginRight: space[3] }}>
        <FsText variant="bodyMedium">{label}</FsText>
        <FsText variant="caption">{desc}</FsText>
      </View>
      <Switch value={value} onValueChange={onValueChange} trackColor={{ true: colors.primary, false: colors.border }} />
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space[4], paddingBottom: space[3] },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.border },
  dotActive: { backgroundColor: colors.primary, width: 18 },
  brand: {
    alignSelf: 'center', width: 80, height: 80, borderRadius: radius.full,
    backgroundColor: tint(0.12), alignItems: 'center', justifyContent: 'center', marginBottom: space[4], marginTop: space[3],
  },
  input: { backgroundColor: colors.surfaceHigh, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, color: colors.text, fontSize: 16 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  option: { padding: space[3], borderRadius: radius.md, backgroundColor: colors.surfaceHigh, borderWidth: 1, borderColor: 'transparent' },
  optionOn: { borderColor: colors.primary },
  footer: { paddingHorizontal: space[4], paddingTop: space[3], borderTopWidth: 1, borderTopColor: colors.border },
  toggleRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: space[3], borderBottomWidth: 1, borderBottomColor: colors.border },
  previewBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: space[3], marginBottom: space[2] },
  valueRow: { flexDirection: 'row', gap: space[2], alignItems: 'flex-start', marginBottom: space[3] },
  healthBlock: { marginBottom: space[4] },
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginBottom: space[4] },
  avatarImg: { width: 56, height: 56, borderRadius: radius.full },
  avatarPlaceholder: { backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: colors.surfaceHigh, overflow: 'hidden' },
  progressFill: { height: 8, borderRadius: 4, backgroundColor: colors.primary },
}));
