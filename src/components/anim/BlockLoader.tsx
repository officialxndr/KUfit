import { useEffect } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';

import { useMotion } from '@/lib/useMotion';
import { colors } from '@/theme/tokens';

const LOOP = 2300;

/** Something is loading: four blocks stack up, slide off and start again. `size` is their width. */
export function BlockLoader({ size = 64, style }: { size?: number; style?: StyleProp<ViewStyle> }) {
  const { animate } = useMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (animate) p.value = withRepeat(withTiming(1, { duration: LOOP, easing: Easing.linear }), -1);
    return () => cancelAnimation(p);
  }, [animate, p]);
  const shades = [colors.block1, colors.block2, colors.block3, colors.primary];
  return (
    <View accessibilityLabel="Loading" style={[{ width: size, gap: size * 0.05 }, style]}>
      {shades.map((c, i) => <Slab key={i} p={p} order={3 - i} size={size} color={c} still={!animate} />)}
    </View>
  );
}

function Slab({ p, order, size, color, still }: { p: SharedValue<number>; order: number; size: number; color: string; still: boolean }) {
  const move = useAnimatedStyle(() => {
    if (still) return {};
    // Each one runs the same short act a little after the one below it.
    const t = (p.value * LOOP - order * 130) / 1700;
    const drop = Math.max(0, Math.min(1, t / 0.2)), settle = Math.max(0, Math.min(1, (t - 0.2) / 0.12)), leave = Math.max(0, Math.min(1, (t - 0.8) / 0.2));
    const squash = settle > 0 && settle < 1 ? 1 - 0.3 * Math.sin(Math.PI * settle) : 1;
    return {
      opacity: t <= 0 ? 0 : Math.min(1, drop * 2) * (1 - leave),
      transform: [{ translateY: -size * 1.1 * (1 - drop * drop) }, { translateX: size * 0.8 * leave * leave }, { scaleY: squash }],
    };
  });
  return <Animated.View style={[{ height: size * 0.22, borderRadius: size * 0.08, backgroundColor: color }, move]} />;
}
