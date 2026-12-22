import { Platform } from 'react-native';
import { router } from 'expo-router';

/**
 * Desktop preview only (`npm run web:preview`): lets the screenshot scripts load demo data and
 * jump to any route. Does nothing on phones.
 */
export function installPreviewHooks() {
  if (Platform.OS !== 'web') return;
  (globalThis as Record<string, unknown>).hale = {
    router,
    demo: () => require('@/lib/demoSeed').loadDemoData(120),
    presets: () => { const m = require('@/lib/presetTemplates'); m.PRESET_TEMPLATES.slice(1, 4).forEach(m.addPresetTemplate); },
    settings: () => require('@/stores/settingsStore').useSettingsStore,
    nav: () => require('@/stores/navStore').useNavStore,
    session: () => require('@/stores/sessionStore').useSessionStore,
    theme: () => require('@/stores/themeStore').useThemeStore,
    refresh: () => require('@/stores/refreshStore').useRefreshStore.getState().bump(),
    db: () => require('@/lib/db').db,
    tape: (cm: number, confirmed = false) => require('@/lib/renphoTape').previewTape.feed?.({ cm, confirmed }),
    workouts: () => require('@/lib/repositories/WorkoutRepo').workoutRepo,
  };
}
