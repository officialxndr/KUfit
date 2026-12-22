import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Check, Plus } from 'lucide-react-native';

import { useMotion } from '@/lib/useMotion';
import { colors } from '@/theme/tokens';

/** How long the check stays up before the page moves on. */
export const ADDED_MS = 480;

/** The plus at the end of a food's row. Turns into a check once it's been added. */
export function AddMark({ done = false }: { done?: boolean }) {
  const { animate } = useMotion();
  const on = useSharedValue(done ? 1 : 0);
  const scale = useSharedValue(1);
  useEffect(() => {
    on.value = animate ? withTiming(done ? 1 : 0, { duration: 160 }) : done ? 1 : 0;
    if (done && animate) scale.value = withSequence(withTiming(0.8, { duration: 80 }), withSpring(1, { damping: 9, stiffness: 300 }));
  }, [done, animate, on, scale]);
  const box = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const plus = useAnimatedStyle(() => ({ opacity: 1 - on.value, transform: [{ rotate: `${on.value * 90}deg` }] }));
  const check = useAnimatedStyle(() => ({ opacity: on.value, transform: [{ scale: 0.5 + 0.5 * on.value }] }));
  return (
    <Animated.View style={[{ width: 26, height: 26, alignItems: 'center', justifyContent: 'center' }, box]}>
      <Animated.View style={plus}><Plus color={colors.primary} size={20} /></Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 13, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }, check]}>
        <View><Check color={colors.onPrimary} size={16} strokeWidth={3} /></View>
      </Animated.View>
    </Animated.View>
  );
}
