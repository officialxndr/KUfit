import { useEffect, useRef } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';

import { useMotion } from '@/lib/useMotion';
import { EASE } from '@/theme/motion';

/**
 * The mark behind whichever tab is on. When it moves, the edge in front gets there first and the
 * other one catches up, so it stretches across. Give it where the current tab sits (null until it
 * has been measured); size and color come from `style`.
 */
export function SlidingHighlight({ at, axis = 'x', style }: { at: { from: number; size: number } | null; axis?: 'x' | 'y'; style?: StyleProp<ViewStyle> }) {
  const { animate } = useMotion();
  const from = useSharedValue(at?.from ?? 0);
  const to = useSharedValue(at ? at.from + at.size : 0);
  const placed = useRef<number | null>(null);
  const a = at?.from, b = at ? at.from + at.size : undefined;
  useEffect(() => {
    if (a == null || b == null) return;
    const was = placed.current;
    placed.current = a;
    if (was == null || !animate || was === a) { from.value = a; to.value = b; return; }
    const lead = { duration: 150, easing: EASE.out };
    const [front, back] = a > was ? [to, from] : [from, to];
    front.value = withTiming(a > was ? b : a, lead);
    back.value = withDelay(70, withSpring(a > was ? a : b, { damping: 17, stiffness: 210, mass: 0.7 }));
  }, [a, b, animate, from, to]);
  const place = useAnimatedStyle(() => {
    const size = Math.max(0, to.value - from.value);
    return axis === 'x' ? { left: from.value, width: size } : { top: from.value, height: size };
  });
  if (!at) return null;
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute' }, style, place]} />;
}
