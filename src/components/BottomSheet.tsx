import { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, Modal, Animated, PanResponder, useWindowDimensions, Keyboard, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, space, themedStyles } from '@/theme/tokens';

/**
 * Shared draggable bottom sheet: slides up on open, dims the backdrop (tap to
 * dismiss), and exposes a generous grab strip you can drag down to dismiss
 * (release past a threshold / quick flick closes; a short drag springs back).
 * The sheet is capped a clear gap below the notch. Closing — whether via the
 * grab gesture, the backdrop, a child button calling `onClose`, or the parent
 * flipping `visible` — always animates out (the sheet stays mounted until the
 * slide-out finishes).
 *
 * Children supply their own content below the grab strip. The sheet is capped
 * at `maxHeight`, so for tall content wrap the scrollable part in a `ScrollView`
 * with `flexShrink: 1` (keeping any fixed header as a sibling above it): it fills
 * the remaining capped space and scrolls, independently of the drag gesture. (An
 * explicit `maxHeight` on the inner ScrollView also works but over-constrains it.)
 */
export function BottomSheet({
  visible,
  onClose,
  children,
  contentStyle,
}: {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  /** Extra style for the sheet body (e.g. custom padding). */
  contentStyle?: object;
}) {
  const insets = useSafeAreaInsets();
  // Read live: a foldable changes size while the sheet is open.
  const { width: winW, height: SCREEN_H } = useWindowDimensions();
  const [kbHeight, setKbHeight] = useState(0);
  const sheetMaxHeight = SCREEN_H - insets.top - 24 - kbHeight;
  const [mounted, setMounted] = useState(visible);

  // Lift the sheet above the keyboard so a focused input (e.g. a measurement goal field) stays visible.
  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvt, (e) => setKbHeight(e.endCoordinates?.height ?? 0));
    const hide = Keyboard.addListener(hideEvt, () => setKbHeight(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const translateY = useRef(new Animated.Value(SCREEN_H)).current;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Drive slide-in / slide-out from `visible`; stay mounted through the exit.
  useEffect(() => {
    if (visible) {
      setMounted(true);
      translateY.setValue(SCREEN_H);
      Animated.spring(translateY, { toValue: 0, useNativeDriver: true, bounciness: 3, speed: 14 }).start();
    } else {
      Animated.timing(translateY, { toValue: SCREEN_H, duration: 200, useNativeDriver: true })
        .start(({ finished }) => { if (finished) setMounted(false); });
    }
    // Only opening and closing should move the sheet, not a resize.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, translateY]);

  const handlePan = useRef(
    PanResponder.create({
      // The grab strip has no tappable children, so claim the touch immediately.
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_e, g) => translateY.setValue(Math.max(0, g.dy)),
      onPanResponderRelease: (_e, g) => {
        if (g.dy > 110 || g.vy > 0.5) closeRef.current();
        else Animated.spring(translateY, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
      },
      onPanResponderTerminate: () => {
        Animated.spring(translateY, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
      },
    })
  ).current;

  // The full-screen dim never moves — its opacity is driven by the sheet's travel
  // so it fades in as the sheet slides up (and lightens as you drag it down).
  const backdropOpacity = translateY.interpolate({
    inputRange: [0, SCREEN_H],
    outputRange: [0.55, 0],
    extrapolate: 'clamp',
  });

  return (
    <Modal visible={mounted} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1 }}>
        {/* Dim backdrop (fades in, full screen) + a transparent tap layer to dismiss. */}
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]} pointerEvents="none" />
        <Pressable style={styles.backdropTouch} onPress={onClose} />
        <View style={[styles.wrap, { paddingBottom: kbHeight }]} pointerEvents="box-none">
          <Animated.View
            style={[
              styles.sheet,
              { maxHeight: sheetMaxHeight, paddingBottom: (kbHeight > 0 ? space[4] : insets.bottom + space[4]), transform: [{ translateY }] },
              winW >= 640 && styles.floating,
              contentStyle,
            ]}
          >
            {/* Drag strip — grab the bar and swipe down to dismiss. */}
            <View style={styles.grabStrip} {...handlePan.panHandlers}>
              <View style={styles.grabber} />
            </View>
            {children}
          </Animated.View>
        </View>
      </View>
    </Modal>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000' },
  backdropTouch: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  wrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl,
    paddingHorizontal: space[5],
  },
  floating: { width: 600, alignSelf: 'center' },
  grabStrip: { alignItems: 'center', paddingTop: space[1], paddingBottom: space[3] },
  grabber: { width: 44, height: 5, borderRadius: radius.full, backgroundColor: colors.border },
}));
