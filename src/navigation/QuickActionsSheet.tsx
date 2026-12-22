import { useMemo } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { FsText } from '@/components/ui';
import { BottomSheet } from '@/components/BottomSheet';
import { useMotion } from '@/lib/useMotion';
import { DURATION } from '@/theme/motion';
import { colors, space, radius, themedStyles } from '@/theme/tokens';
import type { FabAction } from './config';
import { quickActionNote } from './quickActionNotes';

/**
 * Bottom sheet of section-specific quick actions, opened by the center "+". Built like the meal
 * blocks: one big light block for the usual thing, tiles for the rest, each with a live note
 * ("1,240 calories left", "Last 178.2 lb").
 */
export function QuickActionsSheet({
  visible,
  actions,
  onAction,
  onClose,
}: {
  visible: boolean;
  actions: FabAction[];
  onAction: (key: string) => void;
  onClose: () => void;
}) {
  const { animate } = useMotion();
  // Read once per opening, not on every render of the shell.
  const notes = useMemo(() => (visible ? actions.map((a) => quickActionNote(a.key)) : []), [visible, actions]);
  const [main, ...rest] = actions;
  const enter = (i: number) => (animate ? FadeInDown.duration(DURATION.base).delay(i * 40) : undefined);

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      {main && (
        <Animated.View entering={enter(0)}>
          <Pressable
            style={({ pressed }) => [styles.main, pressed && styles.pressed]}
            onPress={() => onAction(main.key)}
            accessibilityRole="button"
            accessibilityLabel={main.label}
          >
            <View style={{ flex: 1 }}>
              <FsText style={styles.mainLabel}>{main.label}</FsText>
              {!!notes[0] && <FsText variant="body" style={{ color: colors.onBlock1, opacity: 0.65 }}>{notes[0]}</FsText>}
            </View>
            <main.icon color={colors.onBlock1} size={34} strokeWidth={1.5} />
          </Pressable>
        </Animated.View>
      )}
      <View style={styles.tiles}>
        {rest.map((a, i) => (
          <Animated.View key={a.key} entering={enter(i + 1)} style={styles.slot}>
            <Pressable
              style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
              onPress={() => onAction(a.key)}
              accessibilityRole="button"
              accessibilityLabel={a.label}
            >
              <a.icon color={colors.primary} size={24} strokeWidth={1.6} />
              <View>
                <FsText variant="cardTitle">{a.label}</FsText>
                {!!notes[i + 1] && <FsText variant="caption" numberOfLines={2}>{notes[i + 1]}</FsText>}
              </View>
            </Pressable>
          </Animated.View>
        ))}
      </View>
    </BottomSheet>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  main: {
    flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 108,
    paddingHorizontal: 20, borderRadius: radius.xl, backgroundColor: colors.block1,
  },
  mainLabel: { fontSize: 30, lineHeight: 36, color: colors.onBlock1 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  slot: { flexGrow: 1, flexBasis: '40%' },
  tile: { flex: 1, minHeight: 104, justifyContent: 'space-between', gap: space[3], padding: 14, borderRadius: radius.lg, backgroundColor: colors.surfaceHigh },
  pressed: { opacity: 0.7 },
}));
