import { View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Button, Chip, FsText, SectionHeader } from '@/components/ui';
import { useTourStore } from '@/stores/tourStore';
import { TOUR_PAGES, BASIC_STEP_COUNT, ADVANCED_STEP_COUNT } from '@/lib/tourSteps';
import { haptic } from '@/lib/haptics';
import { colors, space } from '@/theme/tokens';

/**
 * The tour chooser. Lets the user pick a **Basic** (essentials) or **Advanced** (every
 * feature) walkthrough, or jump to a single section's tour on replay. Mounted once in
 * `AppShell`; opens via `tourStore.openMenu()` (onboarding finish + Settings → Help).
 */
export function TourMenu() {
  const open = useTourStore((s) => s.menuOpen);
  const showPages = useTourStore((s) => s.menuShowPages);
  const close = useTourStore((s) => s.closeMenu);
  const startTour = useTourStore((s) => s.startTour);

  const run = (tier: 'basic' | 'advanced', pageKey?: string) => { haptic.tap(); startTour(tier, pageKey); };

  return (
    <BottomSheet visible={open} onClose={close}>
      <FsText variant="display">Want a look around?</FsText>
      <FsText variant="body" style={{ color: colors.muted, marginTop: space[1], marginBottom: space[4] }}>
        A walk through the real screens. Leave whenever you like.
      </FsText>
      <Button title={`Quick tour, ${BASIC_STEP_COUNT} stops`} onPress={() => run('basic')} />
      <Button title={`Show me everything, ${ADVANCED_STEP_COUNT} stops`} variant="soft" onPress={() => run('advanced')} style={{ marginTop: space[2], backgroundColor: colors.surfaceHigh }} />
      {showPages ? (
        <View style={{ marginTop: space[5] }}>
          <SectionHeader title="Just one part" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {TOUR_PAGES.map((p) => <Chip key={p.key} label={p.label} onPress={() => run('advanced', p.key)} />)}
          </View>
        </View>
      ) : (
        <Button title="No thanks" variant="ghost" onPress={close} style={{ marginTop: space[1] }} />
      )}
    </BottomSheet>
  );
}
