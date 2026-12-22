import type { ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, X } from 'lucide-react-native';

import { FsText, IconButton } from '@/components/ui';
import { PAGE_PADDING, colors, space, themedStyles } from '@/theme/tokens';

/**
 * Standard header for full-screen modal routes (`presentation: 'modal'` in `app/_layout`).
 *
 * These modals draw **behind the status bar** on Android (edge-to-edge), so the header must
 * offset by the top safe-area inset or the title tucks under the clock/battery. Use this on EVERY
 * modal screen instead of a bespoke header row: one component = one source of truth for the top
 * spacing. Layout: round close button, title, optional action on the right. See CLAUDE.md → "Modal screens".
 */
export function ModalHeader({
  title,
  onClose,
  right,
  back,
}: {
  title: string;
  onClose: () => void;
  /** Optional right-side action, e.g. a small Save button. */
  right?: ReactNode;
  /** Show a back arrow instead of a cross, for pages pushed onto the stack. */
  back?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + space[3] }]}>
      <IconButton icon={back ? ChevronLeft : X} label={back ? 'Back' : 'Close'} onPress={onClose} />
      <FsText variant="h2" numberOfLines={1} style={styles.title}>{title}</FsText>
      {right}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: PAGE_PADDING,
    paddingBottom: space[2],
    backgroundColor: colors.bg,
  },
  title: { flex: 1 },
}));
