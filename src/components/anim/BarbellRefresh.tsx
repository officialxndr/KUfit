import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, useDerivedValue, useSharedValue, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { colors } from '@/theme/tokens';

const APath = Animated.createAnimatedComponent(Path);
const W = 210, MID = 32;

/**
 * Sits behind the top of a page. As the page is pulled down the bar comes into view and bends under
 * its plates; letting go to refresh snaps it straight. `pull` is how far the page is past its top.
 */
export function BarbellRefresh({ pull, refreshing }: { pull: SharedValue<number>; refreshing: boolean }) {
  const snap = useSharedValue(0);
  const held = useSharedValue(0);
  useEffect(() => {
    held.value = refreshing ? 1 : 0;
    if (refreshing) snap.value = withSequence(withTiming(-15, { duration: 70 }), withSpring(0, { damping: 3, stiffness: 420, mass: 0.6 }));
  }, [refreshing, snap, held]);
  const bend = useDerivedValue(() => (held.value ? snap.value : Math.min(20, Math.max(0, pull.value - 12) * 0.26)));
  const bar = useAnimatedProps(() => {
    const b = bend.value;
    return { d: `M8 ${MID + b * 0.9}Q${W / 2} ${MID - b} ${W - 8} ${MID + b * 0.9}` };
  });
  const left = useAnimatedStyle(() => { const b = bend.value; return { transform: [{ translateY: b * 0.42 }, { rotate: `${-b * 0.9}deg` }] }; });
  const right = useAnimatedStyle(() => { const b = bend.value; return { transform: [{ translateY: b * 0.42 }, { rotate: `${b * 0.9}deg` }] }; });
  const seen = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, pull.value - 10) / 36) }));
  const plates = [[0, 54, colors.primary], [10, 40, colors.text], [20, 27, colors.block3]] as const;
  return (
    <Animated.View pointerEvents="none" style={[styles.wrap, seen]}>
      <Svg width={W} height={MID * 2} style={StyleSheet.absoluteFill}>
        <APath animatedProps={bar} fill="none" stroke={colors.block2} strokeWidth={4} strokeLinecap="round" />
      </Svg>
      {[-1, 1].map((side) => (
        <Animated.View key={side} style={[styles.end, side < 0 ? { left: 14 } : { right: 14 }, side < 0 ? left : right]}>
          {plates.map(([x, h, color]) => (
            <Animated.View key={h} style={{ position: 'absolute', [side < 0 ? 'right' : 'left']: x, top: MID - h / 2, width: 8, height: h, borderRadius: 3, backgroundColor: color }} />
          ))}
        </Animated.View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, alignSelf: 'center', width: W, height: MID * 2 },
  end: { position: 'absolute', top: 0, width: 30, height: MID * 2 },
});
