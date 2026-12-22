import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { useMotion } from '@/lib/useMotion';
import { EASE } from '@/theme/motion';

/** Uncovers its content from left to right, e.g. a line drawing itself. `play` false keeps it hidden. */
export function DrawIn({ play = true, duration = 1500, delay = 0, children }: { play?: boolean; duration?: number; delay?: number; children: ReactNode }) {
  const { animate } = useMotion();
  const [w, setW] = useState(0);
  const p = useSharedValue(animate ? 0 : 1);
  useEffect(() => {
    if (!animate) p.value = 1;
    else if (play) p.value = withDelay(delay, withTiming(1, { duration, easing: EASE.inOut }));
  }, [play, animate, duration, delay, p]);
  const cover = useAnimatedStyle(() => ({ width: w * p.value }));
  if (!animate) return <>{children}</>;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <Animated.View style={[{ overflow: 'hidden' }, cover]}>
        {w > 0 && <View style={{ width: w }}>{children}</View>}
      </Animated.View>
    </View>
  );
}

/**
 * Tells its content when it has been scrolled into view (once). `bottom` is how far down the page the
 * screen currently reaches; put it directly inside the page's scrolling column.
 */
export function WhenSeen({ bottom, children }: { bottom: number; children: (seen: boolean) => ReactNode }) {
  const [y, setY] = useState<number | null>(null);
  const was = useRef(false);
  if (y != null && bottom > y + 90) was.current = true;
  return <View onLayout={(e) => setY(e.nativeEvent.layout.y)}>{children(was.current)}</View>;
}
