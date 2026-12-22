import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation, Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming, type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { FsText } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { nearRange, ringFill, showGrams, tolerance, weighMessage, weighState } from '@/lib/recipeWeigh';
import { useMotion } from '@/lib/useMotion';
import { type } from '@/theme/text';
import { colors, space, themedStyles } from '@/theme/tokens';

const ACircle = Animated.createAnimatedComponent(Circle);
const APath = Animated.createAnimatedComponent(Path);

type RGB = [number, number, number];
const GREEN: RGB = [67, 217, 150];
const AMBER: RGB = [255, 176, 72];
const css = (c: RGB) => `rgb(${c.map(Math.round).join(', ')})`;
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as RGB;
const rgbOf = (hex: string): RGB => {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? [...h].map((c) => c + c).join('') : h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const STROKE = 15;
/** Which way each spark flies off, fixed so it looks the same every time. */
const SPARKS = Array.from({ length: 16 }, (_, i) => ({ a: (i / 16) * Math.PI * 2 + (i % 3) * 0.15, far: 34 + (i * 17) % 40, size: 5 + (i % 4) }));

/**
 * The scale's weight closing a ring around what the recipe asks for. Your accent while you pour,
 * drifting to green as you get close, snapping shut in green when it's right on, and a second lap in
 * amber when it's past. A whole piece just fills in the accent: there's no number to hit.
 */
export function WeighRing({ grams, target, whole = false, label, size = 250, live = true }: {
  grams: number;
  target: number;
  whole?: boolean;
  label: string;
  size?: number;
  /** False for a weight that's already saved: no buzzing, no fireworks. */
  live?: boolean;
}) {
  const { animate } = useMotion();
  const state = weighState(grams, target, whole);
  const { lap, extra } = ringFill(grams, target, whole);
  const r = size / 2 - STROKE / 2 - 4;
  const around = 2 * Math.PI * r;

  // How green the ring is. It's a second ring fading in on top: animating the color itself doesn't take on web.
  const near = state === 'near' ? 0.15 + 0.5 * (1 - (target - grams) / nearRange(target)) : 0;
  const tone = state === 'hit' || state === 'over' ? 1 : near;

  const first = useSharedValue(lap);
  const second = useSharedValue(extra);
  const color = useSharedValue(tone);
  const thick = useSharedValue(0);
  const burst = useSharedValue(1);
  const pop = useSharedValue(1);
  const shake = useSharedValue(0);
  const check = useSharedValue(state === 'hit' ? 1 : 0);
  const green = useSharedValue(state === 'hit' ? 1 : 0);
  const amber = useSharedValue(state === 'over' ? 1 : 0);
  const [bursting, setBursting] = useState(false);

  useEffect(() => {
    const to = (v: SharedValue<number>, n: number, ms: number) => { v.value = animate ? withTiming(n, { duration: ms, easing: Easing.out(Easing.cubic) }) : n; };
    to(first, lap, state === 'hit' ? 180 : 260);
    to(second, extra, 260);
    to(color, tone, 260);
  }, [animate, lap, extra, tone, state, first, second, color]);

  // What happens at the moment it changes: the snap and sparks, or the small shake.
  const was = useRef(state);
  const lastHit = useRef(0);
  useEffect(() => {
    const ms = animate ? 260 : 0;
    green.value = withTiming(state === 'hit' ? 1 : 0, { duration: ms });
    amber.value = withTiming(state === 'over' ? 1 : 0, { duration: ms });
    check.value = state === 'hit' ? withDelay(animate ? 140 : 0, withTiming(1, { duration: animate ? 420 : 0 })) : withTiming(0, { duration: animate ? 120 : 0 });
    const from = was.current;
    was.current = state;
    if (from === state || !live) return;
    if (state === 'hit' && Date.now() - lastHit.current > 2500) { // a scale that flickers by a gram mustn't set it off again and again
      lastHit.current = Date.now();
      haptic.success();
      if (!animate) return;
      setBursting(true);
      burst.value = 0;
      burst.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) });
      thick.value = withSequence(withTiming(7, { duration: 170 }), withTiming(0, { duration: 260 }));
      pop.value = withSequence(withTiming(1.13, { duration: 150 }), withTiming(1, { duration: 260, easing: Easing.out(Easing.back(2)) }));
    } else if (state === 'over') {
      haptic.warning();
      if (animate) shake.value = withSequence(...[-6, 6, -4, 3, 0].map((x) => withTiming(x, { duration: 62 })));
    }
  }, [state, live, animate, green, amber, check, burst, thick, pop, shake]);
  useEffect(() => {
    if (!bursting) return;
    const t = setTimeout(() => setBursting(false), 1000);
    return () => clearTimeout(t);
  }, [bursting]);
  useEffect(() => () => { [burst, thick, pop, shake].forEach((v) => cancelAnimation(v)); }, [burst, thick, pop, shake]);

  // Quiet ticks that come faster the closer you get.
  const lastTick = useRef(0);
  useEffect(() => {
    if (!live || state !== 'near') return;
    const share = Math.max(0, (target - grams - tolerance(target)) / nearRange(target));
    if (Date.now() - lastTick.current < 110 + share * 380) return;
    lastTick.current = Date.now();
    haptic.tap();
  }, [grams, target, state, live]);

  const lapProps = useAnimatedProps(() => ({ strokeDashoffset: around * (1 - first.value), strokeWidth: STROKE + thick.value, opacity: first.value < 0.004 ? 0 : 1 }));
  const greenProps = useAnimatedProps(() => ({ strokeDashoffset: around * (1 - first.value), strokeWidth: STROKE + thick.value, opacity: first.value < 0.004 ? 0 : color.value }));
  const overProps = useAnimatedProps(() => ({ strokeDashoffset: around * (1 - second.value), opacity: second.value < 0.004 ? 0 : 1 }));
  const gapProps = useAnimatedProps(() => ({ strokeDashoffset: around * (1 - second.value), opacity: second.value < 0.004 ? 0 : 1 }));
  const numberStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }, { scale: pop.value }] }));
  const greenStyle = useAnimatedStyle(() => ({ opacity: green.value }));
  const amberStyle = useAnimatedStyle(() => ({ opacity: amber.value }));

  const shown = showGrams(grams, target);
  const big = shown.length > 4 ? 48 : shown.length > 3 ? 58 : 68;
  const message = weighMessage(grams, target, whole);
  const ink = state === 'hit' ? css(mix(GREEN, rgbOf(colors.text), 0.25)) : state === 'over' ? css(mix(AMBER, rgbOf(colors.text), 0.2)) : colors.text;

  return (
    <View style={{ alignItems: 'center' }} accessible accessibilityLabel={`${label}, ${shown} grams. ${message}`}>
      <Animated.View style={[styles.glow, wash(GREEN), greenStyle]} />
      <Animated.View style={[styles.glow, wash(AMBER), amberStyle]} />
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size} style={[StyleSheet.absoluteFill, { transform: [{ rotate: '-90deg' }] }]}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.border} strokeWidth={STROKE} fill="none" />
          <ACircle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colors.primary} strokeLinecap="round" strokeDasharray={`${around} ${around}`} animatedProps={lapProps} />
          <ACircle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={css(GREEN)} strokeLinecap="round" strokeDasharray={`${around} ${around}`} animatedProps={greenProps} />
          <ACircle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colors.bg} strokeWidth={STROKE + 6} strokeLinecap="round" strokeDasharray={`${around} ${around}`} animatedProps={gapProps} />
          <ACircle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={css(AMBER)} strokeWidth={STROKE} strokeLinecap="round" strokeDasharray={`${around} ${around}`} animatedProps={overProps} />
        </Svg>
        {bursting && (
          <>
            <Pulse burst={burst} size={size} late={0} />
            <Pulse burst={burst} size={size} late={0.18} />
            {SPARKS.map((s, i) => <Spark key={i} burst={burst} r={r} {...s} />)}
          </>
        )}
        <FsText variant="body" numberOfLines={2} style={{ color: colors.muted, textAlign: 'center', maxWidth: size - 80 }}>{label}</FsText>
        <Animated.View style={[{ flexDirection: 'row', alignItems: 'baseline' }, numberStyle]}>
          <Text style={[type.hero, { fontSize: big, lineHeight: big * 1.08, letterSpacing: -2, fontVariant: ['tabular-nums'] }]}>{shown}</Text>
          <Text style={[type.h2, { color: colors.muted, marginLeft: 4 }]}>g</Text>
        </Animated.View>
        <FsText variant="body" style={{ color: ink, textAlign: 'center', maxWidth: size - 72 }}>{message}</FsText>
        <Check progress={check} style={{ position: 'absolute', bottom: -10 }} />
      </View>
    </View>
  );
}

const wash = (c: RGB) => {
  const fade = `radial-gradient(50% 50% at 50% 50%, rgba(${c.join(',')},0.34) 0%, rgba(${c.join(',')},0) 100%)`;
  return { backgroundImage: fade, experimental_backgroundImage: fade } as object;
};

function Pulse({ burst, size, late }: { burst: SharedValue<number>; size: number; late: number }) {
  const style = useAnimatedStyle(() => {
    const t = Math.max(0, (burst.value - late) / (1 - late));
    return { opacity: t > 0 ? 0.6 * (1 - t) : 0, transform: [{ scale: 0.96 + t * 0.4 }] };
  });
  return <Animated.View pointerEvents="none" style={[styles.pulse, { width: size, height: size, borderRadius: size / 2 }, style]} />;
}

function Spark({ burst, r, a, far, size }: { burst: SharedValue<number>; r: number; a: number; far: number; size: number }) {
  const style = useAnimatedStyle(() => {
    const d = r + burst.value * far;
    return { opacity: 1 - burst.value, transform: [{ translateX: Math.cos(a) * d }, { translateY: Math.sin(a) * d }, { scale: 1 - burst.value * 0.6 }] };
  });
  return <Animated.View pointerEvents="none" style={[styles.spark, { width: size, height: size, borderRadius: size }, style]} />;
}

/** A light disc that grows, then the tick draws itself in. */
function Check({ progress, style }: { progress: SharedValue<number>; style: object }) {
  const disc = useAnimatedStyle(() => ({ transform: [{ scale: Math.min(1, progress.value * 2) }], opacity: progress.value > 0.02 ? 1 : 0 }));
  const tick = useAnimatedProps(() => ({ strokeDashoffset: 26 * (1 - Math.max(0, progress.value * 2 - 1)) }));
  return (
    <Animated.View pointerEvents="none" style={[styles.check, style, disc]}>
      <Svg width={28} height={28} viewBox="0 0 28 28">
        <APath d="M6.5 14.5 L12 20 L21.5 9" stroke={colors.bg} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" fill="none" strokeDasharray="26 26" animatedProps={tick} />
      </Svg>
    </Animated.View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  glow: { position: 'absolute', top: -space[4], bottom: -space[4], left: -space[8], right: -space[8], pointerEvents: 'none' },
  pulse: { position: 'absolute', borderWidth: 3, borderColor: css(GREEN) },
  spark: { position: 'absolute', backgroundColor: css(mix(GREEN, [255, 255, 255], 0.35)) },
  check: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
}));
