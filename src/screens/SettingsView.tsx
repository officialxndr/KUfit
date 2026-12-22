import { useMemo, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { ChevronRight, UserRound } from 'lucide-react-native';

import { Columns, SearchField } from '@/components/mono';
import { FsText, Row, SectionHeader, Segmented } from '@/components/ui';
import { AI_ENABLED } from '@/lib/aiConfig';
import { appleAiStatus } from '@/lib/llm/appleAi';
import { resolveAvatarUri } from '@/lib/avatar';
import { health, healthPlatformLabel } from '@/lib/health';
import { openSupportFlow } from '@/lib/iap';
import { openLink, PRIVACY_URL } from '@/lib/links';
import { ageFromBirthDate } from '@/lib/targets';
import { cmToFeetInches } from '@/lib/units';
import { useDevStore } from '@/stores/devStore';
import { useRemindersStore } from '@/stores/remindersStore';
import { useServerStore } from '@/stores/serverStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useThemeStore } from '@/stores/themeStore';
import { useTourStore } from '@/stores/tourStore';
import { ACCENT_PRESETS, colors, radius, space, SURFACE_PRESETS, themedStyles, veil } from '@/theme/tokens';

interface Entry {
  key: string;
  title: string;
  /** What it's set to now. */
  value?: string;
  /** Words someone might search for instead of the title. */
  words: string;
  open: () => void;
}

/** Settings: who you are, then a plain list. Each line opens a small page of its own. */
export function SettingsView() {
  const router = useRouter();
  const profile = useSettingsStore((s) => s.profile);
  const setProfile = useSettingsStore((s) => s.setProfile);
  const preset = useThemeStore((s) => s.preset);
  const accent = useThemeStore((s) => s.accent);
  const reminders = useRemindersStore((s) => s.reminders);
  const serverUrl = useServerStore((s) => s.serverUrl);
  const devMode = useDevStore((s) => s.devMode);
  const setDevMode = useDevStore((s) => s.setDevMode);
  const [query, setQuery] = useState('');
  const [taps, setTaps] = useState(0);

  const go = (page: string) => () => router.push(`/settings/${page}`);
  const hasApple = !['missing', 'unsupported'].includes(appleAiStatus().state);
  const onOff = (on: boolean) => (on ? 'On' : 'Off');
  const activeReminders = Object.values(reminders).filter((r) => r.enabled).length;
  const accentName = ACCENT_PRESETS.find((a) => a.key === accent)?.label ?? 'Custom';

  const groups: { title: string; items: Entry[] }[] = [
    {
      title: 'Tracking',
      items: [
        { key: 'goals', title: 'Goals', words: 'goals goal weight target calorie calories macro macros protein carbs fat phase tdee maintenance activity level', open: () => router.push('/goals') },
        { key: 'health', title: healthPlatformLabel, value: health.isAvailable() ? onOff(profile.healthWeightSync) : undefined, words: 'health apple healthkit health connect steps active calories watch import weight burned', open: go('health') },
        { key: 'bodyfat', title: 'Body fat', value: profile.navyBodyFatEnabled ? 'Tape estimate on' : 'Measured only', words: 'body composition fat navy estimate dexa lean mass percentage tape measurement', open: go('bodyfat') },
        { key: 'water', title: 'Water', value: onOff(profile.trackWater), words: 'water hydration drink fluid glass bottle daily goal ml oz track', open: go('water') },
        { key: 'scale', title: 'Kitchen scale', words: 'devices bluetooth scale kitchen food weigh grams renpho etekcity connect tare', open: () => router.push('/scale') },
        ...(AI_ENABLED || hasApple ? [{ key: 'ai', title: 'AI', value: { off: 'Off', apple: 'Apple Intelligence', device: 'Downloaded model', remote: 'Your service' }[profile.aiProvider], words: 'ai scanning nutrition label meal estimate gemma apple intelligence model device vision llm download private scan api cloud', open: go('ai') }] : []),
      ],
    },
    {
      title: 'The app',
      items: [
        { key: 'look', title: 'Look and feel', value: `${SURFACE_PRESETS[preset]?.label ?? 'Mono'}, ${accentName.toLowerCase()}`, words: 'appearance theme dark light mode color accent icon motion animation confetti celebration reduce', open: go('look') },
        { key: 'workouts', title: 'During a workout', words: 'rest timer vibration haptic suggest heavier weights summary recap coaching nudges', open: go('workouts') },
        { key: 'reminders', title: 'Reminders', value: activeReminders ? `${activeReminders} on` : 'Off', words: 'notifications reminders alerts schedule notify food weight measurement', open: () => router.push('/reminders') },
      ],
    },
    {
      title: 'Your data',
      items: [
        { key: 'data', title: 'Back up, restore, erase', words: 'data backup export import restore merge replace wipe delete erase reset', open: go('data') },
        { key: 'server', title: 'Home server', value: serverUrl ? 'Connected' : 'Off', words: 'server backup sync self hosted url token connection home assistant hub mcp', open: go('server') },
        { key: 'privacy', title: 'Privacy policy', words: 'privacy policy legal terms tracking data collect', open: () => openLink(PRIVACY_URL) },
      ],
    },
    {
      title: 'Help',
      items: [
        { key: 'guide', title: 'How it works', words: 'help guide documentation reference manual how to explain features', open: () => router.push('/guide') },
        { key: 'sources', title: 'Where the numbers come from', words: 'sources science studies research formula medical doctor advice calories bmr tdee bmi ffmi body fat navy calipers heart rate zones citations', open: go('sources') },
        { key: 'tour', title: 'Take the tour', words: 'help tour walkthrough tutorial intro onboarding', open: () => useTourStore.getState().openMenu() },
        { key: 'feedback', title: 'Send feedback', words: 'feedback bug report issue problem crash feature request idea suggestion contact', open: () => router.push('/feedback') },
        { key: 'tip', title: 'Buy the dev a coffee', words: 'support coffee tip contribute', open: openSupportFlow },
        { key: 'about', title: 'About and credits', words: 'about credits attribution licenses exercise food data source exercisedb ascendapi open food facts legal', open: go('about') },
        ...(__DEV__ && devMode ? [{ key: 'dev', title: 'Developer', words: 'developer demo data sample seed debug haptic test notification', open: go('dev') }] : []),
      ],
    },
  ];

  const q = query.trim().toLowerCase();
  const you: Entry = { key: 'you', title: 'You', words: 'profile name height birth date birthday age sex gender photo picture units metric imperial kg lbs pounds cm', open: go('you') };
  const hits = q ? [you, ...groups.flatMap((g) => g.items)].filter((e) => `${e.title.toLowerCase()} ${e.words}`.includes(q)) : [];

  const avatarUri = useMemo(() => resolveAvatarUri(profile.avatarUri), [profile.avatarUri]);
  const age = ageFromBirthDate(profile.birthDate);
  const fi = profile.heightCm ? cmToFeetInches(profile.heightCm) : null;
  const about = [
    age != null && `${age} years old`,
    fi && (profile.unitSystem === 'IMPERIAL' ? `${fi.feet} ft ${fi.inches} in` : `${Math.round(profile.heightCm!)} cm`),
  ].filter(Boolean).join(', ');

  const tapVersion = () => {
    if (!__DEV__ || devMode) return;
    if (taps + 1 < 7) { setTaps(taps + 1); return; }
    setTaps(0);
    setDevMode(true);
    Alert.alert('Developer tools are on', 'They’re at the bottom of this list.');
  };

  const list = (items: Entry[]) => items.map((e, i) => (
    <Row key={e.key} first={i === 0} title={e.title} right={
      <View style={styles.right}>
        {!!e.value && <FsText variant="body" style={{ color: colors.muted }}>{e.value}</FsText>}
        <ChevronRight color={colors.muted} size={18} />
      </View>
    } onPress={e.open} />
  ));
  const group = (g: (typeof groups)[number]) => (
    <View key={g.title} style={{ marginTop: space[5] }}>
      <SectionHeader title={g.title} />
      {list(g.items)}
    </View>
  );

  return (
    <>
      <SearchField value={query} onChangeText={setQuery} placeholder="Search settings" />
      {q ? (
        <View style={{ marginTop: space[3] }}>
          {hits.length ? list(hits) : <FsText variant="body" style={{ color: colors.muted }}>Nothing called “{query.trim()}”.</FsText>}
        </View>
      ) : (
        <>
          <Pressable onPress={you.open} style={styles.you} accessibilityRole="button" accessibilityLabel="Your profile">
            {avatarUri
              ? <Image source={{ uri: avatarUri }} style={styles.avatar} />
              : <View style={[styles.avatar, styles.blank]}><UserRound color={colors.muted} size={30} strokeWidth={1.6} /></View>}
            <View style={{ flex: 1 }}>
              <FsText variant="display" numberOfLines={1} adjustsFontSizeToFit>{profile.name || 'Add your name'}</FsText>
              <FsText variant="body" style={{ color: colors.muted }}>{about || 'Height, age and photo'}</FsText>
            </View>
            <ChevronRight color={colors.muted} size={18} />
          </Pressable>
          <Segmented
            style={{ marginTop: space[4] }}
            value={profile.unitSystem}
            onChange={(u) => setProfile({ unitSystem: u })}
            options={[{ key: 'IMPERIAL', label: 'Pounds, inches' }, { key: 'METRIC', label: 'Kilograms, centimeters' }]}
          />
          <Columns left={<>{groups.slice(0, 2).map(group)}</>} right={<>{groups.slice(2).map(group)}</>} />
          <Pressable onPress={tapVersion} style={{ alignItems: 'center', paddingVertical: space[5] }}>
            <FsText variant="caption">Hale {Constants.expoConfig?.version ?? ''}</FsText>
          </Pressable>
        </>
      )}
    </>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  you: { flexDirection: 'row', alignItems: 'center', gap: space[4], marginTop: space[4] },
  avatar: { width: 72, height: 72, borderRadius: radius.full, backgroundColor: veil() },
  blank: { alignItems: 'center', justifyContent: 'center' },
  right: { flexDirection: 'row', alignItems: 'center', gap: 6 },
}));
