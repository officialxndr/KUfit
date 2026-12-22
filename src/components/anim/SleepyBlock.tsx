import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { FsText } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { useMotion } from '@/lib/useMotion';
import { type } from '@/theme/text';
import { colors, space } from '@/theme/tokens';

/** A block dozing where there's nothing to show yet. Tap it and it jumps awake for a moment. */
export function SleepyBlock() {
  const { animate } = useMotion();
  const [awake, setAwake] = useState(false);
  const breath = useSharedValue(0);
  const jump = useSharedValue(0);
  const squash = useSharedValue(1);
  const back = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (animate && !awake) breath.value = withRepeat(withTiming(1, { duration: 1500 }), -1, true);
    else { cancelAnimation(breath); breath.value = withTiming(0, { duration: 120 }); }
  }, [animate, awake, breath]);
  useEffect(() => () => { if (back.current) clearTimeout(back.current); }, []);
  const wake = () => {
    haptic.light();
    setAwake(true);
    if (animate) {
      squash.value = withSequence(withTiming(0.72, { duration: 100 }), withSpring(1, { damping: 7, stiffness: 220 }));
      jump.value = withDelay(90, withSequence(withTiming(-30, { duration: 170 }), withTiming(0, { duration: 160 })));
    }
    if (back.current) clearTimeout(back.current);
    back.current = setTimeout(() => setAwake(false), 2400);
  };
  const body = useAnimatedStyle(() => {
    const y = squash.value * (1 - breath.value * 0.09);
    return { transform: [{ translateY: jump.value }, { scaleY: y }, { scaleX: 1 + (1 - y) * 0.5 }] };
  });
  const ink = colors.onPrimary;
  return (
    <View style={{ width: 130, height: 104, justifyContent: 'flex-end' }}>
      <Pressable onPress={wake} accessibilityRole="button" accessibilityLabel="A sleeping block" hitSlop={10} style={{ width: 82 }}>
        <Animated.View style={[{ width: 82, height: 64, borderRadius: 18, backgroundColor: colors.primary, transformOrigin: 'bottom' }, body]}>
          <Svg width={82} height={64}>
            {awake ? (
              <>
                <Circle cx={28} cy={27} r={5} fill={ink} /><Circle cx={54} cy={27} r={5} fill={ink} />
                <Path d="M33 39q8 8 16 0" fill="none" stroke={ink} strokeWidth={3.5} strokeLinecap="round" />
              </>
            ) : <Path d="M22 28q6 5 12 0M48 28q6 5 12 0" fill="none" stroke={ink} strokeWidth={3.5} strokeLinecap="round" />}
          </Svg>
        </Animated.View>
      </Pressable>
      {!awake && <><Zed left={88} top={34} size={18} delay={0} animate={animate} /><Zed left={104} top={12} size={24} delay={450} animate={animate} /></>}
    </View>
  );
}

function Zed({ left, top, size, delay, animate }: { left: number; top: number; size: number; delay: number; animate: boolean }) {
  const p = useSharedValue(animate ? 0 : 0.5);
  useEffect(() => {
    if (animate) p.value = withDelay(delay, withRepeat(withTiming(1, { duration: 2800 }), -1));
    return () => cancelAnimation(p);
  }, [animate, delay, p]);
  const style = useAnimatedStyle(() => ({ opacity: Math.sin(Math.PI * p.value) * 0.9, transform: [{ translateY: 10 - 20 * p.value }] }));
  return <Animated.View pointerEvents="none" style={[{ position: 'absolute', left, top }, style]}><Text style={{ fontSize: size, lineHeight: size * 1.2, color: colors.muted }}>z</Text></Animated.View>;
}

/** What a list says before there is anything in it. */
export function EmptyState({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <View style={{ paddingVertical: space[6], alignItems: 'flex-start' }}>
      <SleepyBlock />
      <Text style={[type.display, { fontSize: 34, lineHeight: 40, marginTop: space[4] }]}>{title}</Text>
      {!!text && <FsText variant="body" style={{ color: colors.muted, marginTop: 6 }}>{text}</FsText>}
      {children}
    </View>
  );
}
