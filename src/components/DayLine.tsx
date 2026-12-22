import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { useMotion } from '@/lib/useMotion';
import { EASE } from '@/theme/motion';
import { accentFade, colors, space, themedStyles, tint } from '@/theme/tokens';

const KNOB = 20;

/** The day's calories as one line. Logging something sends the knob gliding along it. */
export function DayLine({ value, goal }: { value: number; goal: number }) {
  const { animate } = useMotion();
  const share = goal > 0 ? Math.max(0, Math.min(1, value / goal)) : 0;
  const p = useSharedValue(share);
  const halo = useSharedValue(0);
  const was = useRef(share);
  useEffect(() => {
    if (was.current === share) return;
    was.current = share;
    if (!animate) { p.value = share; return; }
    p.value = withTiming(share, { duration: 900, easing: EASE.inOut });
    halo.value = withSequence(withTiming(1, { duration: 520 }), withTiming(0, { duration: 420 }));
  }, [share, animate, p, halo]);
  const fill = useAnimatedStyle(() => ({ width: `${p.value * 100}%` }));
  const knob = useAnimatedStyle(() => ({ left: `${p.value * 100}%` }));
  const glow = useAnimatedStyle(() => ({ opacity: halo.value, transform: [{ scale: 0.6 + 0.4 * halo.value }] }));
  return (
    <View style={styles.wrap} accessible accessibilityLabel={`${Math.round(value)} of ${Math.round(goal)} calories`}>
      <View style={styles.track}><Animated.View style={[styles.fill, accentFade('across'), fill]} /></View>
      {/* The knob stays inside the line's ends. */}
      <View pointerEvents="none" style={styles.rail}>
        <Animated.View style={[styles.knob, knob]}>
          <Animated.View style={[styles.halo, glow]} />
          <View style={styles.dot} />
        </Animated.View>
      </View>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  wrap: { height: KNOB, justifyContent: 'center', marginBottom: space[4] },
  track: { height: 10, borderRadius: 5, backgroundColor: tint(0.2), overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5, backgroundColor: colors.primary },
  rail: { position: 'absolute', top: 0, bottom: 0, left: 0, right: KNOB },
  knob: { position: 'absolute', width: KNOB, height: KNOB, alignItems: 'center', justifyContent: 'center' },
  dot: { width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: colors.text },
  halo: { position: 'absolute', width: KNOB + 18, height: KNOB + 18, borderRadius: KNOB, backgroundColor: tint(0.35) },
}));
