import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { FsText } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { EFFORT_MAX, effortAt, effortWord } from '@/lib/effort';
import { haptic } from '@/lib/haptics';
import { useMotion } from '@/lib/useMotion';
import { type } from '@/theme/text';
import { colors, themedStyles } from '@/theme/tokens';

/** How hard the workout was: slide across ten climbing steps. Nothing is picked until it is touched. */
export function EffortSteps({ value, onChange, height = 190 }: { value: number | null; onChange: (n: number) => void; height?: number }) {
  const { animate } = useMotion();
  const [w, setW] = useState(0);
  const live = useRef({ value, w, onChange });
  live.current = { value, w, onChange };
  const from = useRef(0);
  const shown = value ?? 0;
  // Steps that light up together ripple from the old value to the new one.
  const start = from.current;
  useEffect(() => { from.current = shown; }, [shown]);

  const gesture = useMemo(() => {
    const pick = (x: number) => {
      const n = effortAt(x, live.current.w);
      if (n === live.current.value) return;
      live.current.value = n;
      haptic.tap();
      live.current.onChange(n);
    };
    return Gesture.Race(
      Gesture.Pan().runOnJS(true).activeOffsetX([-4, 4]).failOffsetY([-14, 14]).onStart((e) => pick(e.x)).onUpdate((e) => pick(e.x)),
      Gesture.Tap().runOnJS(true).maxDuration(600).onEnd((e) => pick(e.x)),
    );
  }, []);

  const pop = useSharedValue(1);
  useEffect(() => {
    if (value && animate) pop.value = withSequence(withTiming(1.12, { duration: 70 }), withSpring(1, { damping: 12, stiffness: 260 }));
  }, [value, animate, pop]);
  const number = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const step = (by: number) => onChange(Math.max(1, Math.min(EFFORT_MAX, (value ?? 5) + by)));

  return (
    <View>
      <Animated.View style={[{ alignSelf: 'flex-start', transformOrigin: 'left' }, number]}>
        <Text style={[type.hero, value == null && { color: colors.muted }]}>{value ?? '–'}</Text>
      </Animated.View>
      <FsText variant="h2" style={value == null && { color: colors.muted }}>{value ? effortWord(value) : 'Slide across'}</FsText>
      <GestureDetector gesture={gesture}>
        <View
          style={[styles.steps, { height }]}
          onLayout={(e) => setW(e.nativeEvent.layout.width)}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Effort, 1 to 10"
          accessibilityValue={{ text: value ? `${value}, ${effortWord(value)}` : 'Not set' }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        >
          {Array.from({ length: EFFORT_MAX }, (_, i) => (
            <Step key={i} index={i} on={i < shown} top={i === shown - 1} delay={Math.max(0, i - start) * 25} animate={animate} />
          ))}
        </View>
      </GestureDetector>
    </View>
  );
}

function Step({ index, on, top, delay, animate }: { index: number; on: boolean; top: boolean; delay: number; animate: boolean }) {
  const y = useSharedValue(1);
  const was = useRef(on);
  useEffect(() => {
    if (on && !was.current && animate) {
      y.value = withDelay(delay, withSequence(withTiming(0.7, { duration: 60 }), withTiming(1.12, { duration: 120 }), withSpring(1, { damping: 11, stiffness: 240 })));
    }
    was.current = on;
    // The delay belongs to the moment it lit up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, animate]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: y.value }] }));
  return (
    <Animated.View
      style={[styles.step, { height: `${22 + index * 7.6}%`, backgroundColor: on ? (top ? colors.primaryHover : colors.primary) : colors.border }, style]}
    />
  );
}

const styles = themedStyles(() => StyleSheet.create({
  steps: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: 20 },
  step: { flex: 1, borderRadius: 8, transformOrigin: 'bottom' },
}));
