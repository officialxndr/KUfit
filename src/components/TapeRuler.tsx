import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, runOnJS, useAnimatedReaction, useAnimatedStyle, useSharedValue, withDecay, withSpring, withTiming } from 'react-native-reanimated';

import { FsText } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { useMotion } from '@/lib/useMotion';
import { colors, themedStyles } from '@/theme/tokens';

const H = 96;

/**
 * A measuring tape to slide under a needle. Every small mark is a tenth, so it always rests on the
 * number shown above it. `last` marks the size from the time before.
 */
export function TapeRuler({ value, onChange, min, max, last, unitWidth }: {
  value: number; onChange: (n: number) => void; min: number; max: number; last?: number | null;
  /** Points per inch or centimeter. */
  unitWidth: number;
}) {
  const { animate } = useMotion();
  const [w, setW] = useState(0);
  const P = unitWidth;
  const x = useSharedValue(value * P);
  const from = useSharedValue(0);
  const tenth = useRef(Math.round(value * 10));
  const report = useRef(onChange);
  report.current = onChange;

  // Typed instead of dragged: roll over to it.
  useEffect(() => {
    const t = Math.round(value * 10);
    if (t === tenth.current) return;
    tenth.current = t;
    cancelAnimation(x);
    const to = Math.max(min, Math.min(max, value)) * P;
    x.value = animate ? withTiming(to, { duration: 350 }) : to;
  }, [value, P, min, max, animate, x]);

  const moving = useSharedValue(false);
  const passed = useRef((t: number) => {
    if (t === tenth.current) return;
    if (Math.floor(t / 10) !== Math.floor(tenth.current / 10)) haptic.light(); else haptic.tap();
    tenth.current = t;
    report.current(t / 10);
  }).current;
  useAnimatedReaction(() => (moving.value ? Math.round((x.value / P) * 10) : null), (t, was) => { if (t != null && t !== was) runOnJS(passed)(t); }, [P]);

  const pan = useMemo(() => Gesture.Pan().activeOffsetX([-3, 3]).failOffsetY([-14, 14])
    .onBegin(() => { cancelAnimation(x); from.value = x.value; })
    .onStart(() => { moving.value = true; })
    .onUpdate((e) => { x.value = Math.max(min * P, Math.min(max * P, from.value - e.translationX)); })
    .onEnd((e) => {
      const rest = () => { 'worklet'; const to = (Math.round((x.value / P) * 10) / 10) * P; x.value = withSpring(to, { damping: 20, stiffness: 260 }, () => { moving.value = false; }); };
      if (Math.abs(e.velocityX) < 60) rest();
      else x.value = withDecay({ velocity: -e.velocityX, clamp: [min * P, max * P], deceleration: 0.994 }, (ok) => { if (ok) rest(); });
    }), [P, min, max, x, from, moving]);

  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: w / 2 - x.value }] }));
  const near = Math.round(value), reach = Math.ceil(w / P / 2) + 3;
  const units = Array.from({ length: reach * 2 + 1 }, (_, i) => near - reach + i).filter((n) => n >= 0);
  return (
    <GestureDetector gesture={pan}>
      <View
        style={styles.wrap}
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Tape"
        accessibilityValue={{ text: value.toFixed(1) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => onChange(Math.round(value * 10 + (e.nativeEvent.actionName === 'increment' ? 1 : -1)) / 10)}
      >
        <View style={styles.tape}>
          {w > 0 && (
            <Animated.View style={[StyleSheet.absoluteFill, slide]}>
              {units.map((n) => <Unit key={n} n={n} width={P} />)}
              {last != null && (
                <View style={[styles.last, { left: last * P - 25 }]}>
                  <FsText variant="nav" style={{ color: colors.onPrimary }}>Last</FsText>
                  <View style={{ width: 2, height: 16, backgroundColor: colors.onPrimary }} />
                </View>
              )}
            </Animated.View>
          )}
        </View>
        <View pointerEvents="none" style={styles.needle}><View style={styles.head} /></View>
      </View>
    </GestureDetector>
  );
}

/** One inch or centimeter of tape: its number and ten marks. */
function Unit({ n, width }: { n: number; width: number }) {
  return (
    <View style={{ position: 'absolute', left: n * width, top: 0, width, height: H }}>
      {Array.from({ length: 10 }, (_, i) => (
        <View key={i} style={{ position: 'absolute', left: (i * width) / 10 - (i ? 0.6 : 1), top: 0, width: i ? 1.2 : 2, height: i === 0 ? 36 : i === 5 ? 26 : 14, backgroundColor: colors.onPrimary }} />
      ))}
      <Text style={styles.number}>{n}</Text>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  wrap: { height: H + 24, justifyContent: 'center' },
  tape: { height: H, backgroundColor: colors.primary, overflow: 'hidden' },
  number: { position: 'absolute', left: -25, width: 50, top: 38, textAlign: 'center', fontSize: 22, lineHeight: 26, color: colors.onPrimary },
  last: { position: 'absolute', bottom: 0, width: 50, alignItems: 'center' },
  needle: { position: 'absolute', top: 2, bottom: 2, left: '50%', width: 4, marginLeft: -2, borderRadius: 2, backgroundColor: colors.text },
  head: { position: 'absolute', top: -2, left: -5, width: 14, height: 14, borderRadius: 7, backgroundColor: colors.text },
}));
