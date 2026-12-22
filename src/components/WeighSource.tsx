import { Pressable, StyleSheet, View } from 'react-native';

import { Button, FsText } from '@/components/ui';
import { TextInput } from '@/components/ui/Text';
import type { Weigher } from '@/lib/useWeigher';
import { colors, radius, space, themedStyles, veil } from '@/theme/tokens';

/** Where the weight comes from: the scale's status with Zero, or a box to type it in. */
export function WeighSource({ weigher: w, inputLabel = 'Weight in grams' }: { weigher: Weigher; inputLabel?: string }) {
  if (w.typing) {
    return (
      <View style={styles.bar}>
        <TextInput
          value={w.typed}
          onChangeText={w.type}
          keyboardType="decimal-pad"
          placeholder="Weight"
          placeholderTextColor={colors.muted}
          accessibilityLabel={inputLabel}
          maxLength={7}
          returnKeyType="done"
          style={styles.input}
        />
        <FsText variant="body" style={{ color: colors.muted }}>g</FsText>
        <Button small variant="soft" title="Use a scale" onPress={() => w.setTyping(false)} />
      </View>
    );
  }
  const on = w.scale.status === 'connected';
  return (
    <View style={styles.bar}>
      <View style={[styles.dot, { backgroundColor: on ? colors.primary : colors.muted }]} />
      <View style={{ flex: 1 }}>
        <FsText variant="body" numberOfLines={1}>
          {on ? (w.demo ? 'Demo scale' : w.scale.deviceName ?? 'Scale connected') : w.scale.status === 'error' ? 'No scale found' : 'Looking for your scale'}
        </FsText>
        <Pressable onPress={() => w.setTyping(true)} hitSlop={10} accessibilityRole="button">
          <FsText variant="caption" numberOfLines={2}>
            {!on && w.scale.error ? `${w.scale.error} ` : ''}<FsText variant="caption" style={{ color: colors.primary }}>Type it instead</FsText>
          </FsText>
        </Pressable>
      </View>
      {on ? <Button small variant="soft" title="Zero" onPress={w.zero} /> : <Button small variant="soft" title="Demo" onPress={w.startDemo} />}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: space[3], backgroundColor: veil(), borderRadius: radius.lg, paddingVertical: 10, paddingLeft: 18, paddingRight: 12, minHeight: 60 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  input: { flex: 1, minWidth: 0, fontSize: 20, color: colors.text, paddingVertical: 4, paddingHorizontal: 0 },
}));
