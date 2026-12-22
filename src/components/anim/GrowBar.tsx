import { useEffect } from 'react';
import { ViewStyle } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, withDelay } from 'react-native-reanimated';
import { CHART, EASE } from '@/theme/motion';
import { useMotion } from '@/lib/useMotion';

export const MELT_MS = 170;

/**
 * A bar that grows up from its baseline (height 0 → target) on mount, optionally
 * staggered by `index`. For column charts whose container is bottom-aligned, so
 * the growth reads as rising from the axis. Honors `useMotion()`.
 */
export function GrowBar({
  height,
  index = 0,
  from = 0,
  melt = false,
  style,
}: {
  height: number;
  index?: number;
  /** Height it starts at when it appears. */
  from?: number;
  /** Go straight and quickly to the new height: the old bars making way for others. */
  melt?: boolean;
  style?: ViewStyle | ViewStyle[];
}) {
  const { animate } = useMotion();
  const h = useSharedValue(animate ? from : height);
  useEffect(() => {
    h.value = animate
      ? melt ? withTiming(height, { duration: MELT_MS, easing: EASE.inOut }) : withDelay(Math.min(index, 8) * 45, withTiming(height, { duration: CHART.bar, easing: EASE.outStrong }))
      : height;
  }, [height, animate, index, melt, h]);
  const aStyle = useAnimatedStyle(() => ({ height: h.value }));
  return <Animated.View style={[style, aStyle]} />;
}
