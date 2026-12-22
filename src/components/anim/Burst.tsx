import { useEffect, useMemo } from 'react';
import { View } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { colors } from '@/theme/tokens';

interface Bit { dx: number; dy: number; spin: number; round: boolean; color: string }

function Piece({ bit, p, size }: { bit: Bit; p: SharedValue<number>; size: number }) {
  const { dx, dy, spin } = bit;
  const style = useAnimatedStyle(() => ({
    opacity: 1 - p.value,
    transform: [{ translateX: dx * p.value }, { translateY: dy * p.value + 30 * p.value * p.value }, { rotate: `${spin * p.value}deg` }],
  }));
  return <Animated.View style={[{ position: 'absolute', width: size, height: size, borderRadius: bit.round ? size : 2, backgroundColor: bit.color }, style]} />;
}

/**
 * A small spray of bits from one point, for the little wins (a set checked off, a new best) and for
 * something being deleted. Mount it at the point it comes from; it plays once. The big celebration
 * is `Confetti`. Only render it when `useMotion()` allows.
 */
export function Burst({ x, y, count = 12, reach = 70, size = 7, palette, onDone }: {
  x: number; y: number; count?: number; reach?: number; size?: number; palette?: string[]; onDone?: () => void;
}) {
  const p = useSharedValue(0);
  const bits = useMemo<Bit[]>(() => {
    const shades = palette ?? [colors.primary, colors.text, colors.primaryHover];
    return Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.6, r = reach * (0.45 + Math.random() * 0.55);
      return { dx: Math.cos(a) * r, dy: Math.sin(a) * r, spin: 120 + Math.random() * 240, round: i % 2 === 0, color: shades[i % shades.length] };
    });
    // One spray per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    p.value = withTiming(1, { duration: 700, easing: Easing.bezier(0.1, 0.7, 0.4, 1) }, (done) => {
      if (done && onDone) runOnJS(onDone)();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: x - size / 2, top: y - size / 2, zIndex: 20 }}>
      {bits.map((b, i) => <Piece key={i} bit={b} p={p} size={size} />)}
    </View>
  );
}
