import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Fredoka_300Light } from '@expo-google-fonts/fredoka/300Light';
import { Fredoka_400Regular } from '@expo-google-fonts/fredoka/400Regular';
import { Fredoka_500Medium } from '@expo-google-fonts/fredoka/500Medium';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaInsetsContext, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { View, ActivityIndicator, AppState, Platform, useWindowDimensions } from 'react-native';

import { initDb } from '@/lib/db';
import { seedExercisesIfEmpty } from '@/lib/exerciseSeed';
import { seedBaseFoodsIfNeeded } from '@/lib/baseFoodsSeed';
import { recoverTourPreview } from '@/lib/tourPreview';
import { restoreActiveWorkout } from '@/lib/activeWorkout';
import { syncWidget } from '@/lib/widget';
import { endLiveActivity, startLiveActivity } from '@/lib/liveActivity';
import { initWatchBridge, syncWatch } from '@/lib/watch';
import { syncHealthWeights, ensureHealthWeightObserver } from '@/lib/healthSync';
import { drainUnfinishedTips } from '@/lib/iap';
import { recomputeAdaptiveMaintenance } from '@/lib/adaptiveMaintenance';
import { repairOffFoodItems } from '@/lib/offRepair';
import { lockPortrait } from '@/lib/orientation';
import { WIDE } from '@/lib/useLayout';
import { installPreviewHooks } from '@/lib/previewHooks';
import { syncNow } from '@/lib/sync';
import { configureNotifications, syncScheduledNotifications } from '@/lib/reminders';
import { useRemindersStore } from '@/stores/remindersStore';
import { useSessionStore } from '@/stores/sessionStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useServerStore } from '@/stores/serverStore';
import { useThemeStore } from '@/stores/themeStore';
import { colors, SURFACE_PRESETS } from '@/theme/tokens';

configureNotifications();
installPreviewHooks();

// Any render error below the root shows a recoverable crash screen instead of a blank app.
export { CrashScreen as ErrorBoundary } from '@/components/CrashScreen';

/** Pages that slide up as a card. On iPhone the card starts below the clock, so it needs no room for it. */
const CARDS = [
  'add-food', 'exercises', 'preset-templates', 'exercise/new', 'template/new', 'recipe/new', 'recipe/log',
  'goals', 'goal-phases', 'exercise-reports', 'exercise-progress', 'measurements', 'log-weight',
  'log-dexa', 'log-skinfold', 'custom-milestone', 'proportions', 'custom-food', 'quick-add',
  'estimate-meal', 'ai-endpoint', 'saved-meal', 'scale', 'reminders', 'feedback',
  'tip', 'share-progress', 'guide',
];
/** Pages that slide up over the whole screen. */
const COVERS = ['session', 'workout-summary', 'photo-compare'];
const SLIDES_UP = new Set([...CARDS, ...COVERS]);

/** Drops the top inset on card pages. A plain page opened from one becomes a card as well (iOS). */
function PageInsets({ name, before, children }: { name: string; before: string[]; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const card = Platform.OS === 'ios' && (CARDS.includes(name) || (!SLIDES_UP.has(name) && before.some((n) => SLIDES_UP.has(n))));
  const value = useMemo(() => (card ? { ...insets, top: 0 } : insets), [card, insets]);
  return <SafeAreaInsetsContext.Provider value={value}>{children}</SafeAreaInsetsContext.Provider>;
}

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  // A font that fails to load must never block the app: fall through to the system font.
  const [fontsLoaded, fontError] = useFonts({ Fredoka_300Light, Fredoka_400Regular, Fredoka_500Medium });
  // Status-bar content must contrast the theme: light icons on dark themes,
  // dark icons on the light theme (otherwise the clock/icons vanish in light mode).
  const preset = useThemeStore((s) => s.preset);
  const isDarkTheme = SURFACE_PRESETS[preset]?.dark ?? true;

  // Phones stay upright (the photo-compare screen unlocks landscape itself); an unfolded phone or a
  // tablet may rotate. Runs again when a foldable opens or closes.
  const { width, height } = useWindowDimensions();
  const large = Math.min(width, height) >= WIDE;
  useEffect(() => { lockPortrait(); }, [large]);

  useEffect(() => {
    try {
      initDb();
      seedExercisesIfEmpty();
      seedBaseFoodsIfNeeded();
      // Undo any tour preview data a force-quit mid-tour may have left behind.
      recoverTourPreview();
      // Pick up a workout that was going when the app was closed.
      restoreActiveWorkout();
    } catch (e) {
      console.error('startup init failed', e);
    }
    // One-time background repair of OFF food items imported before the serving-size fix.
    repairOffFoodItems().catch(() => {});
    // Re-assert the local notification schedule from the persisted reminder settings.
    const sync = () => syncScheduledNotifications(useRemindersStore.getState().reminders);
    if (useRemindersStore.getState().hydrated) sync();
    else { const unsub = useRemindersStore.subscribe((s) => { if (s.hydrated) { unsub(); sync(); } }); }
    setReady(true);
  }, []);

  // Keep the iOS home/lock-screen widget fresh: push a snapshot now and whenever the
  // app leaves the foreground (when the user might actually look at the widget) or returns
  // (in case the day rolled over). No-op off iOS / in Expo Go.
  useEffect(() => {
    syncWidget();
    // A workout picked up from last time gets a fresh Live Activity; otherwise clear any left ticking
    // by a force-quit.
    const workout = useSessionStore.getState();
    if (workout.active) startLiveActivity(workout);
    else endLiveActivity();
    // Wire the Apple Watch bridge (watch → phone commands) and push the current state so a
    // freshly opened watch app is populated (active workout, or the start menu when idle).
    initWatchBridge();
    // Finish any tip purchase StoreKit still has queued from a previous session (iOS only).
    drainUnfinishedTips().catch(() => {});
    // Import any weigh-ins added to Apple Health / Health Connect since we last looked, and
    // start a live observer so new ones land automatically while the app is open.
    // Recompute the adaptive-maintenance cache, but only once the persisted profile has
    // rehydrated — at cold launch this effect can run first, and a write onto DEFAULT_PROFILE
    // would be discarded by the persist merge (so the cache would look stale all session).
    const recomputeWhenHydrated = () => {
      if (useSettingsStore.getState().hydrated) recomputeAdaptiveMaintenance();
      else { const unsub = useSettingsStore.subscribe((s) => { if (s.hydrated) { unsub(); recomputeAdaptiveMaintenance(); } }); }
    };
    // …then recompute the cache (after any new weigh-in resolves) so an 'adaptive' basis
    // reflects the latest data on every launch.
    syncHealthWeights().catch(() => {}).finally(recomputeWhenHydrated);
    ensureHealthWeightObserver();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'active') { syncWidget(); syncWatch(); }
      // Returning to the app: pull any weigh-ins added to Health while we were away, and
      // re-assert the observer (a permission grant may have happened outside the app).
      if (state === 'active') {
        syncHealthWeights().catch(() => {}).finally(recomputeWhenHydrated);
        ensureHealthWeightObserver();
      }
      // Push a snapshot to the optional Hale Hub when leaving the foreground. Upload-only
      // (reads the DB, never writes it) and fire-and-forget, so a failure can't affect teardown.
      if (state === 'background' && useServerStore.getState().serverUrl) {
        syncNow().catch(() => {});
      }
    });
    return () => sub.remove();
  }, []);

  if (!ready || (!fontsLoaded && !fontError)) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center' }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaProvider>
        <StatusBar style={isDarkTheme ? 'light' : 'dark'} />
        <Stack
          screenLayout={({ route, navigation, children }) => {
            const routes = navigation.getState().routes;
            return <PageInsets name={route.name} before={routes.slice(0, Math.max(0, routes.findIndex((r) => r.key === route.key))).map((r) => r.name)}>{children}</PageInsets>;
          }}
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.bg },
          }}
        >
          <Stack.Screen name="(tabs)" />
          {CARDS.map((name) => <Stack.Screen key={name} name={name} options={{ presentation: 'modal' }} />)}
          {COVERS.map((name) => <Stack.Screen key={name} name={name} options={{ presentation: 'fullScreenModal', gestureEnabled: name === 'photo-compare' }} />)}
          <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
          <Stack.Screen name="exercise/[id]" />
          <Stack.Screen name="spot/[site]" options={{ animation: 'fade' }} />
          <Stack.Screen name="settings/[page]" />
        </Stack>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
