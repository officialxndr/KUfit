import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { FsText } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { formatWeight, toDisplay } from '@/lib/units';
import { useMotion } from '@/lib/useMotion';
import type { TowerBlock } from '@/lib/workoutRecap';
import { accentFade, colors, radius, themedStyles } from '@/theme/tokens';
import type { UnitSystem } from '@/types';

const START = 250;
const EVERY = 260;
const FALL = 300;
/** When the last block of a tower this tall has landed. */
export const towerTime = (blocks: number) => START + Math.max(0, blocks - 1) * EVERY + FALL;

/** One block per exercise, dropped in from the bottom up. Personal bests land last, in the accent. */
export function BlockTower({ blocks, unit, still }: { blocks: TowerBlock[]; unit: UnitSystem; still?: boolean }) {
  const most = Math.max(...blocks.map((b) => b.volumeKg || b.reps), 1);
  const plain = blocks.filter((b) => !b.best).length;
  return (
    <View style={{ gap: 4 }}>
      {blocks.map((b, i) => {
        // The heaviest of the ordinary blocks is the lightest shade, then it steps down.
        const rank = i - (blocks.length - plain);
        const [bg, fg] = b.best ? [colors.primary, colors.onPrimary]
          : rank === 0 ? [colors.block1, colors.onBlock1] : rank <= Math.max(1, Math.floor(plain / 2)) ? [colors.block2, colors.onBlock2] : [colors.block3, colors.onBlock3];
        const value = b.best
          ? `Best ${b.best.weightKg > 0 ? `${formatWeight(b.best.weightKg, unit)} × ${b.best.reps}` : `${b.best.reps} reps`}`
          : b.volumeKg > 0 ? Math.round(toDisplay(b.volumeKg, unit)).toLocaleString() : `${b.reps} reps`;
        return (
          <Falling key={b.key} order={blocks.length - 1 - i} still={still}>
            <View
              accessible
              accessibilityLabel={`${b.name}, ${value}`}
              style={[styles.block, { width: `${b.best ? 100 : 70 + 26 * ((b.volumeKg || b.reps) / most)}%`, backgroundColor: bg }, !!b.best && accentFade('across')]}
            >
              <FsText variant="body" numberOfLines={1} style={{ flex: 1, color: fg }}>{b.name}</FsText>
              <FsText variant="body" style={{ color: fg }}>{value}</FsText>
            </View>
          </Falling>
        );
      })}
    </View>
  );
}

function Falling({ order, still, children }: { order: number; still?: boolean; children: React.ReactNode }) {
  const motion = useMotion();
  const [animate] = useState(motion.animate && !still);
  const y = useSharedValue(animate ? -340 : 0);
  const squash = useSharedValue(1);
  useEffect(() => {
    if (!animate) return;
    const at = START + order * EVERY;
    y.value = withDelay(at, withTiming(0, { duration: FALL, easing: Easing.in(Easing.quad) }));
    squash.value = withDelay(at + FALL, withSequence(withTiming(0.78, { duration: 60 }), withSpring(1, { damping: 9, stiffness: 320, mass: 0.6 })));
    const thud = setTimeout(haptic.light, at + FALL);
    return () => clearTimeout(thud);
    // Plays once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, (y.value + 340) / 60),
    transform: [{ translateY: y.value }, { rotate: `${y.value / 68}deg` }, { scaleY: squash.value }, { scaleX: 1 + (1 - squash.value) * 0.12 }],
  }));
  return <Animated.View style={[{ transformOrigin: 'bottom' }, !animate ? null : style]}>{children}</Animated.View>;
}

const styles = themedStyles(() => StyleSheet.create({
  block: { height: 44, borderRadius: radius.sm, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
}));
