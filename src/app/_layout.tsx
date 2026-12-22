import { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Fredoka_300Light } from '@expo-google-fonts/fredoka/300Light';
import { Fredoka_400Regular } from '@expo-google-fonts/fredoka/400Regular';
import { Fredoka_500Medium } from '@expo-google-fonts/fredoka/500Medium';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { View, ActivityIndicator, AppState, useWindowDimensions } from 'react-native';

import { initDb } from '@/lib/db';
import { seedExercisesIfEmpty } from '@/lib/exerciseSeed';
import { seedBaseFoodsIfNeeded } from '@/lib/baseFoodsSeed';
import { recoverTourPreview } from '@/lib/tourPreview';
import { syncWidget } from '@/lib/widget';
import { endLiveActivity } from '@/lib/liveActivity';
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
import { useSettingsStore } from '@/stores/settingsStore';
import { useServerStore } from '@/stores/serverStore';
import { useThemeStore } from '@/stores/themeStore';
import { colors, SURFACE_PRESETS } from '@/theme/tokens';

configureNotifications();
installPreviewHooks();

// Any render error below the root shows a recoverable crash screen instead of a blank app.
export { CrashScreen as ErrorBoundary } from '@/components/CrashScreen';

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
    // The active workout lives only in memory, so on a fresh launch there's never one in
    // progress — clear any Live Activity left ticking by a force-quit mid-workout.
    endLiveActivity();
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
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.bg },
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
          <Stack.Screen name="add-food" options={{ presentation: 'modal' }} />
          <Stack.Screen name="exercises" options={{ presentation: 'modal' }} />
          <Stack.Screen name="preset-templates" options={{ presentation: 'modal' }} />
          <Stack.Screen name="exercise/[id]" />
          <Stack.Screen name="exercise/new" options={{ presentation: 'modal' }} />
          <Stack.Screen name="session" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="workout-summary" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="template/new" options={{ presentation: 'modal' }} />
          <Stack.Screen name="recipe/new" options={{ presentation: 'modal' }} />
          <Stack.Screen name="goals" options={{ presentation: 'modal' }} />
          <Stack.Screen name="goal-phases" options={{ presentation: 'modal' }} />
          <Stack.Screen name="exercise-reports" options={{ presentation: 'modal' }} />
          <Stack.Screen name="exercise-progress" options={{ presentation: 'modal' }} />
          <Stack.Screen name="measurements" options={{ presentation: 'modal' }} />
          <Stack.Screen name="spot/[site]" options={{ animation: 'fade' }} />
          <Stack.Screen name="log-weight" options={{ presentation: 'modal' }} />
          <Stack.Screen name="photo-compare" options={{ presentation: 'fullScreenModal' }} />
          <Stack.Screen name="log-dexa" options={{ presentation: 'modal' }} />
          <Stack.Screen name="log-skinfold" options={{ presentation: 'modal' }} />
          <Stack.Screen name="custom-milestone" options={{ presentation: 'modal' }} />
          <Stack.Screen name="proportions" options={{ presentation: 'modal' }} />
          <Stack.Screen name="custom-food" options={{ presentation: 'modal' }} />
          <Stack.Screen name="quick-add" options={{ presentation: 'modal' }} />
          <Stack.Screen name="estimate-meal" options={{ presentation: 'modal' }} />
          <Stack.Screen name="ai-endpoint" options={{ presentation: 'modal' }} />
          <Stack.Screen name="saved-meal" options={{ presentation: 'modal' }} />
          <Stack.Screen name="scale" options={{ presentation: 'modal' }} />
          <Stack.Screen name="reminders" options={{ presentation: 'modal' }} />
          <Stack.Screen name="feedback" options={{ presentation: 'modal' }} />
          <Stack.Screen name="tip" options={{ presentation: 'modal' }} />
          <Stack.Screen name="share-progress" options={{ presentation: 'modal' }} />
          <Stack.Screen name="settings/[page]" />
          <Stack.Screen name="guide" options={{ presentation: 'modal' }} />
        </Stack>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
