import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';

import { FsText } from '@/components/ui';
import { colors } from '@/theme/tokens';

/** Sits under a health number and opens the page with the study behind it. */
export function SourcesLink({ style }: { style?: StyleProp<ViewStyle> }) {
  const router = useRouter();
  return (
    <Pressable onPress={() => router.push('/settings/sources')} accessibilityRole="link" hitSlop={8} style={[{ alignSelf: 'flex-start', paddingVertical: 8 }, style]}>
      <FsText variant="caption" style={{ color: colors.primary }}>Where these numbers come from</FsText>
    </Pressable>
  );
}
