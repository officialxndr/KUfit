import { View, Pressable, StyleSheet } from 'react-native';
import { X } from 'lucide-react-native';

import { Button, FsText } from '@/components/ui';
import type { UseScale } from '@/lib/scales/useScale';
import { colors, radius, space, themedStyles } from '@/theme/tokens';

/**
 * Compact live-weigh strip: connection status + live grams + Tare/Simulate + close.
 * Shared by the food quantity sheet and custom-food (the standalone Settings screen
 * has its own larger readout). The parent owns the `useScale` instance and the simulate
 * toggle so the live grams can drive whatever field it wants.
 */
export function ScaleWeighBar({ scale, onSimulate, onClose }: { scale: UseScale; onSimulate: () => void; onClose: () => void }) {
  const on = scale.status === 'connected';
  const label = on ? scale.deviceName ?? 'Connected' : scale.status === 'error' ? 'No scale found' : 'Looking for your scale';
  return (
    <View style={styles.bar}>
      <View style={[styles.dot, { backgroundColor: on ? colors.primary : colors.muted }]} />
      <View style={{ flex: 1 }}>
        <FsText variant="body" numberOfLines={1}>{on && scale.reading ? `${scale.reading.grams} g` : label}</FsText>
        <FsText variant="caption" numberOfLines={2}>
          {on ? (scale.reading ? (scale.reading.stable ? 'Steady' : 'Settling') : 'Put something on it') : scale.error ?? 'Switch it on nearby'}
        </FsText>
      </View>
      {on ? <Button small variant="soft" title="Zero" onPress={scale.tare} /> : <Button small variant="soft" title="Demo" onPress={onSimulate} />}
      <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Stop weighing"><X color={colors.muted} size={18} /></Pressable>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: space[3], marginTop: space[3],
    backgroundColor: colors.bg, borderRadius: radius.lg, paddingVertical: 10, paddingLeft: 18, paddingRight: 14,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
}));
