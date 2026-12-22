import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import { Trash2 } from 'lucide-react-native';

import { Burst } from '@/components/anim/Burst';
import { FsText } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { useMotion } from '@/lib/useMotion';
import { EASE } from '@/theme/motion';
import { colors, radius, space, themedStyles } from '@/theme/tokens';

/** Total reveal width of the delete action (button + its left gutter). */
const ACTION_W = 80 + space[2];

/**
 * Wraps a row/card so swiping left reveals a red Delete button that confirms
 * before calling `onDelete`. The standard delete affordance for user-entered
 * lists across the app. The button tracks the finger as you swipe (via
 * Reanimated) so it's revealed smoothly rather than popping in. Once confirmed the row is squashed
 * flat, pops, and the list closes over it, all in under half a second.
 */
export function SwipeToDelete({
  onDelete,
  confirmTitle = 'Delete?',
  confirmMessage = "This can't be undone.",
  marginBottom = space[3],
  children,
}: {
  onDelete: () => void;
  confirmTitle?: string;
  confirmMessage?: string;
  marginBottom?: number;
  children: React.ReactNode;
}) {
  const { animate } = useMotion();
  const box = useRef({ width: 0, height: 0 });
  const [popped, setPopped] = useState(false);
  const squash = useSharedValue(1);
  const room = useSharedValue(-1);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const remove = () => {
    if (!animate || !box.current.height) return onDelete();
    if (popped) return;
    setPopped(true);
    haptic.light();
    squash.value = withTiming(0.12, { duration: 120, easing: EASE.inOut });
    room.value = box.current.height;
    room.value = withDelay(130, withTiming(0, { duration: 200, easing: EASE.inOut }));
    timers.current.push(setTimeout(onDelete, 360));
    // Still here (the screen chose to keep it): put it back.
    timers.current.push(setTimeout(() => { squash.value = withTiming(1, { duration: 150 }); room.value = -1; setPopped(false); }, 1100));
  };
  const outer = useAnimatedStyle(() => (room.value < 0 ? {} : { height: room.value }));
  const inner = useAnimatedStyle(() => ({ opacity: squash.value < 0.13 ? 0 : 1, transform: [{ scaleY: squash.value }] }));

  const confirm = () => {
    haptic.warning();
    Alert.alert(confirmTitle, confirmMessage, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: remove },
    ]);
  };
  return (
    <Animated.View style={[popped && { zIndex: 5 }, outer]} onLayout={(e) => { if (!popped) box.current = e.nativeEvent.layout; }}>
      <Animated.View style={inner}>
        <ReanimatedSwipeable
          overshootRight={false}
          rightThreshold={ACTION_W / 2}
          renderRightActions={(_progress, translation) => (
            <RightAction translation={translation} marginBottom={marginBottom} onPress={confirm} />
          )}
        >
          {children}
        </ReanimatedSwipeable>
      </Animated.View>
      {popped && [0.18, 0.5, 0.82].map((at) => (
        <Burst key={at} x={box.current.width * at} y={box.current.height / 2} count={7} reach={46} size={6} palette={[colors.muted, colors.block3, colors.block2]} />
      ))}
    </Animated.View>
  );
}

function RightAction({
  translation,
  marginBottom,
  onPress,
}: {
  translation: SharedValue<number>;
  marginBottom: number;
  onPress: () => void;
}) {
  // `translation` runs 0 (closed) → -ACTION_W (open); slide the button in lockstep.
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: translation.value + ACTION_W }],
  }));
  return (
    <View style={{ width: ACTION_W, marginBottom }}>
      <Animated.View style={[{ flex: 1 }, style]}>
        <Pressable style={styles.action} onPress={onPress}>
          <Trash2 color={colors.onPrimary} size={18} />
          <FsText variant="caption" style={{ color: colors.onPrimary }}>Delete</FsText>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  action: {
    flex: 1,
    width: 80,
    backgroundColor: colors.danger,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    marginLeft: space[2],
  },
}));
