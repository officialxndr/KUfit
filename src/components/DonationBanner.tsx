import { View, Pressable } from 'react-native';
import { Coffee, X } from 'lucide-react-native';

import { Card, FsText, Button } from '@/components/ui';
import { useDonationStore, shouldShowDonationPrompt } from '@/stores/donationStore';
import { openSupportFlow } from '@/lib/iap';
import { haptic } from '@/lib/haptics';
import { colors, space } from '@/theme/tokens';

/**
 * Gentle, dismissible "buy the dev a coffee" nudge on the Dashboard. Renders nothing unless
 * the prompt is due (see `shouldShowDonationPrompt`). The X dismisses it forever; "Maybe later"
 * snoozes ~30 days; the coffee button opens the native tip jar (iOS) or Ko-fi (Android).
 */
export function DonationBanner() {
  const s = useDonationStore();
  if (!shouldShowDonationPrompt(s)) return null;

  return (
    <Card style={{ marginBottom: space[3] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
        <Coffee color={colors.primary} size={26} strokeWidth={1.6} />
        <View style={{ flex: 1 }}>
          <FsText variant="cardTitle">Enjoying Hale?</FsText>
          <FsText variant="caption">It’s free, without ads. A coffee keeps it that way.</FsText>
        </View>
        <Pressable onPress={() => { haptic.tap(); s.dismissForever(); }} hitSlop={12} accessibilityRole="button" accessibilityLabel="Don’t show again">
          <X color={colors.muted} size={18} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: space[2], marginTop: space[3] }}>
        <Button small title="Buy me a coffee" onPress={() => { haptic.tap(); openSupportFlow(); }} />
        <Button small title="Maybe later" variant="ghost" onPress={() => { haptic.tap(); s.remindLater(); }} />
      </View>
    </Card>
  );
}
