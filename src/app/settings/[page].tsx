import { useLocalSearchParams, useRouter } from 'expo-router';

import { FormPage } from '@/components/ui/form';
import { SETTINGS_PAGES } from '@/screens/settings';
import { useThemeStore } from '@/stores/themeStore';

/** One settings page, pushed from the Settings list. Keyed by theme so picking a color repaints it. */
export default function SettingsPage() {
  const { page } = useLocalSearchParams<{ page: string }>();
  const router = useRouter();
  const themeVersion = useThemeStore((s) => s.version);
  const def = SETTINGS_PAGES[page ?? ''];
  return (
    <FormPage key={themeVersion} back title={def?.title ?? 'Settings'} onClose={() => router.back()}>
      {def && <def.Page />}
    </FormPage>
  );
}
