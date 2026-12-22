import { useEffect, useMemo, type ReactNode } from 'react';
import { View, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import { FsText } from '@/components/ui';
import { BottomSheet } from '@/components/BottomSheet';
import { useMotion } from '@/lib/useMotion';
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
  // Read once per opening, not on every render of the shell.
  const notes = useMemo(() => (visible ? actions.map((a) => quickActionNote(a.key)) : []), [visible, actions]);
  const [main, ...rest] = actions;

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      {main && (
        <JumpOut order={0} side={0}>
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
        </JumpOut>
      )}
      <View style={styles.tiles}>
        {rest.map((a, i) => (
          <JumpOut key={a.key} order={i + 1} side={i === rest.length - 1 && i % 2 === 0 ? 0 : i % 2 ? 1 : -1} style={styles.slot}>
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
          </JumpOut>
        ))}
      </View>
    </BottomSheet>
  );
}

/** Springs a choice out of the "+" below, one after another. `side` is its column. */
function JumpOut({ order, side, style, children }: { order: number; side: -1 | 0 | 1; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const { animate } = useMotion();
  const p = useSharedValue(animate ? 0 : 1);
  useEffect(() => {
    p.value = animate ? withDelay(110 + order * 50, withSpring(1, { damping: 13, stiffness: 190, mass: 0.7 })) : 1;
  }, [animate, order, p]);
  const jump = useAnimatedStyle(() => {
    const away = 1 - p.value;
    return { opacity: Math.min(1, p.value * 2.5), transform: [{ translateX: -side * 80 * away }, { translateY: 150 * away }, { scale: Math.max(0.01, 0.25 + 0.75 * p.value) }] };
  });
  return <Animated.View style={[style, jump]}>{children}</Animated.View>;
}

const styles = themedStyles(() => StyleSheet.create({
  main: {
    flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 108,
    paddingHorizontal: 20, borderRadius: radius.xl, backgroundColor: colors.block1,
  },
  mainLabel: { fontSize: 30, lineHeight: 36, color: colors.onBlock1 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  slot: { flexGrow: 1, flexBasis: '40%' },
  // Grow, not `flex: 1`: that counts as no height when a phone sizes the sheet, and the last row falls off the screen.
  tile: { flexGrow: 1, minHeight: 104, justifyContent: 'space-between', gap: space[3], padding: 14, borderRadius: radius.lg, backgroundColor: colors.surfaceHigh },
  pressed: { opacity: 0.7 },
}));
