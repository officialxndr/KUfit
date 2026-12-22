import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeOut, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { Burst } from '@/components/anim/Burst';
import { FsText } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { useMotion } from '@/lib/useMotion';
import { type } from '@/theme/text';
import { accentFade, colors, radius, space, themedStyles, tint } from '@/theme/tokens';

/** How long the row keeps showing off before the workout moves on. */
export const MOMENT = { logged: 750, best: 2300 };

/** Plays over a set's row right after it's checked off: a flash and a spray, or the "New best" card. */
export function SetMoment({ best }: { best: string | null }) {
  const { animate } = useMotion();
  const flash = useSharedValue(0);
  const flip = useSharedValue(90);
  const [spray, setSpray] = useState(true);
  useEffect(() => {
    if (!animate) return;
    flash.value = withSequence(withTiming(1, { duration: 90 }), withDelay(60, withTiming(0, { duration: 420 })));
    if (best) flip.value = withDelay(180, withSpring(0, { damping: 12, stiffness: 170 }));
    // Plays once per set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const glow = useAnimatedStyle(() => ({ opacity: flash.value }));
  const turn = useAnimatedStyle(() => ({ opacity: flip.value > 88 ? 0 : 1, transform: [{ perspective: 600 }, { rotateX: `${flip.value}deg` }] }));
  if (!animate) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: radius.md, backgroundColor: tint(0.38) }, glow]} />
      {!!best && (
        <Animated.View exiting={FadeOut.duration(200)} style={[styles.best, accentFade('across'), turn]}>
          <FsText variant="cardTitle" style={{ flex: 1, color: colors.onPrimary }}>New best</FsText>
          <FsText variant="cardTitle" style={{ color: colors.onPrimary }}>{best}</FsText>
        </Animated.View>
      )}
      {spray && (
        <View style={best ? styles.middle : styles.atCheck}>
          <Burst x={0} y={0} count={best ? 18 : 10} reach={best ? 130 : 46} onDone={() => setSpray(false)} />
        </View>
      )}
    </View>
  );
}

const R = 46;
const ROUND = 2 * Math.PI * R;

/** The last three seconds of a rest: 3, 2, 1, Go, in a ring that jumps when it's time. */
export function RestCountdown({ endsAt }: { endsAt: number }) {
  const { animate } = useMotion();
  const [shown, setShown] = useState<number | null>(null); // 3, 2, 1, then 0 for "Go"
  const pop = useSharedValue(1);
  const ring = useSharedValue(1);
  useEffect(() => {
    setShown(null);
    const left = endsAt - Date.now();
    if (!animate || endsAt <= 0 || left <= 0) return;
    const at = (ms: number, f: () => void) => (ms >= 0 ? [setTimeout(f, ms)] : []);
    const say = (n: number) => () => {
      setShown(n);
      if (n) haptic.light();
      pop.value = n ? 1.35 : 0.5;
      pop.value = withSpring(1, { damping: 11, stiffness: 240 });
      if (!n) ring.value = withSequence(withTiming(0.72, { duration: 90 }), withSpring(1, { damping: 7, stiffness: 220 }));
    };
    const timers = [
      ...at(left - 3000, say(3)), ...at(left - 2000, say(2)), ...at(left - 1000, say(1)),
      ...at(left, say(0)), ...at(left + 900, () => setShown(null)),
    ];
    return () => timers.forEach(clearTimeout);
  }, [endsAt, animate, pop, ring]);
  const number = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const jump = useAnimatedStyle(() => ({ transform: [{ scale: ring.value }] }));
  if (shown == null) return null;
  return (
    <Animated.View pointerEvents="none" exiting={FadeOut.duration(220)} style={styles.count}>
      <Animated.View style={[styles.ring, jump]}>
        <Svg width={120} height={120} style={StyleSheet.absoluteFill}>
          <Circle cx={60} cy={60} r={R} fill="none" stroke={colors.border} strokeWidth={9} />
          <Circle
            cx={60} cy={60} r={R} fill="none" stroke={colors.primary} strokeWidth={9} strokeLinecap="round"
            strokeDasharray={`${ROUND}`} strokeDashoffset={ROUND * (shown / 4)} transform="rotate(-90 60 60)"
          />
        </Svg>
        <Animated.View style={number}><Text style={[type.display, shown === 0 && { color: colors.primary }]}>{shown || 'Go'}</Text></Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

/** Two exercises trading places, shown for a moment before the swap sheet closes. */
export function TradePlaces({ from, to, onDone }: { from: string; to: string; onDone: () => void }) {
  const { animate } = useMotion();
  const p = useSharedValue(animate ? 0 : 1);
  useEffect(() => {
    if (animate) p.value = withDelay(80, withSpring(1, { damping: 14, stiffness: 120 }));
    const t = setTimeout(onDone, animate ? 950 : 0);
    return () => clearTimeout(t);
    // Plays once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const STEP = 64;
  const arc = (v: number) => {
    'worklet';
    return Math.sin(Math.PI * Math.max(0, Math.min(1, v)));
  };
  const up = useAnimatedStyle(() => ({ transform: [{ translateY: STEP * (1 - p.value) }, { translateX: 16 * arc(p.value) }, { scale: 1 + 0.05 * arc(p.value) }] }));
  const down = useAnimatedStyle(() => ({ opacity: 1 - 0.45 * p.value, transform: [{ translateY: STEP * p.value }, { translateX: -16 * arc(p.value) }, { scale: 1 - 0.08 * arc(p.value) }] }));
  return (
    <View style={{ height: STEP * 2 + space[5], marginTop: space[4] }}>
      <Animated.View style={[styles.slab, { backgroundColor: colors.surfaceHigh }, down]}>
        <FsText variant="cardTitle" numberOfLines={1}>{from}</FsText>
      </Animated.View>
      <Animated.View style={[styles.slab, { backgroundColor: colors.block1 }, up]}>
        <FsText variant="cardTitle" numberOfLines={1} style={{ color: colors.onBlock1 }}>{to}</FsText>
      </Animated.View>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  best: { ...StyleSheet.absoluteFill, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], borderRadius: radius.md, backgroundColor: colors.primary },
  atCheck: { position: 'absolute', right: 22, top: '50%' },
  middle: { position: 'absolute', left: '50%', top: '50%' },
  count: { position: 'absolute', left: 0, right: 0, bottom: 130, alignItems: 'center' },
  ring: { width: 120, height: 120, borderRadius: 60, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  slab: { position: 'absolute', left: 0, right: 0, height: 56, borderRadius: radius.md, paddingHorizontal: space[4], justifyContent: 'center' },
}));
