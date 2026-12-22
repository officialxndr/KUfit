import { createContext, useContext, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { View, StyleSheet, Pressable, Modal, Animated, ScrollView, useWindowDimensions, Keyboard, Platform, type ScrollViewProps } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView, type GestureType } from 'react-native-gesture-handler';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, space, themedStyles, cardGlow } from '@/theme/tokens';

/** Lets a scrolling area inside a sheet share its touches with the sheet's own drag. */
interface SheetDrag { pan: RefObject<GestureType | undefined>; scroll: RefObject<GestureType | undefined>; offset: RefObject<number>; touched: RefObject<boolean> }
export const SheetDragContext = createContext<SheetDrag | null>(null);

/**
 * Use this instead of `ScrollView` for anything that scrolls up and down inside a `BottomSheet`.
 * While it's scrolled to the top, pulling down moves the sheet; otherwise it scrolls as usual.
 * A plain ScrollView in there would fight the sheet for the drag.
 */
export function SheetScroll({ ref, onScroll, ...props }: ScrollViewProps & { ref?: RefObject<ScrollView | null> }) {
  const drag = useContext(SheetDragContext);
  const native = useMemo(() => {
    const g = Gesture.Native().runOnJS(true);
    if (drag) g.withRef(drag.scroll as RefObject<GestureType | undefined>).simultaneousWithExternalGesture(drag.pan as RefObject<GestureType>).onBegin(() => { drag.touched.current = true; });
    return g;
  }, [drag]);
  return (
    <GestureDetector gesture={native} touchAction="pan-y">
      <ScrollView
        ref={ref}
        bounces={false}
        overScrollMode="never"
        scrollEventThrottle={16}
        {...props}
        onScroll={(e) => { if (drag) drag.offset.current = e.nativeEvent.contentOffset.y; onScroll?.(e); }}
      />
    </GestureDetector>
  );
}

/** Phones cancel the press under a drag. A browser still clicks on release, so drop that one click. */
function swallowClick() {
  if (Platform.OS !== 'web') return;
  const stop = (e: Event) => { e.stopPropagation(); e.preventDefault(); };
  window.addEventListener('click', stop, { capture: true, once: true });
  window.addEventListener('pointerup', () => setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 50), { capture: true, once: true });
}

/**
 * Shared draggable bottom sheet: slides up on open, dims the backdrop (tap to dismiss), and can be
 * pulled down from anywhere on it (past a threshold or with a flick it closes, otherwise it springs
 * back). It stays a clear gap below the notch. Closing always animates out, whatever triggers it:
 * the sheet stays mounted until the slide-out finishes.
 *
 * The sheet is capped at `maxHeight`, so for tall content wrap the scrollable part in `SheetScroll`
 * with `flexShrink: 1` (keeping any fixed header as a sibling above it).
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
  // A page that opens as a card reports no top inset, but this covers the whole screen.
  const top = Math.max(insets.top, initialWindowMetrics?.insets.top ?? 0);
  const sheetMaxHeight = SCREEN_H - top - 24 - kbHeight;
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
  const panRef = useRef<GestureType | undefined>(undefined);
  const scrollRef = useRef<GestureType | undefined>(undefined);
  const offset = useRef(0);
  const touched = useRef(false);
  const drag = useMemo<SheetDrag>(() => ({ pan: panRef, scroll: scrollRef, offset, touched }), []);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Drive slide-in / slide-out from `visible`; stay mounted through the exit.
  useEffect(() => {
    if (visible) {
      setMounted(true);
      offset.current = 0;
      translateY.setValue(SCREEN_H);
      Animated.spring(translateY, { toValue: 0, useNativeDriver: true, bounciness: 3, speed: 14 }).start();
    } else {
      Animated.timing(translateY, { toValue: SCREEN_H, duration: 200, useNativeDriver: true })
        .start(({ finished }) => { if (finished) setMounted(false); });
    }
    // Only opening and closing should move the sheet, not a resize.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, translateY]);

  // The gesture callbacks below get copied by the worklets plugin, plain variables included, so what
  // they share has to live in a ref.
  const pull = useRef({ from: 0, y: 0 });

  // Only a downward pull starts it, so taps, sideways swipes and charts keep working.
  const pan = useMemo(() => {
    const springBack = () => Animated.spring(translateY, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
    return Gesture.Pan()
      .runOnJS(true)
      .withRef(panRef)
      .activeOffsetY(8)
      .failOffsetX([-16, 16])
      .onStart((e) => { pull.current.from = e.translationY; pull.current.y = 0; swallowClick(); })
      .onUpdate((e) => {
        const p = pull.current;
        // The list under the finger scrolls back to its top first, then the sheet follows.
        if (p.y === 0 && touched.current && offset.current > 0) { p.from = e.translationY; return; }
        p.y = Math.max(0, e.translationY - p.from);
        if (p.y === 0) p.from = Math.min(p.from, e.translationY);
        translateY.setValue(p.y);
      })
      .onFinalize((e, ok) => {
        const { y } = pull.current;
        pull.current.y = 0;
        touched.current = false;
        if (ok && (y > 110 || (y > 12 && e.velocityY > 500))) closeRef.current();
        else if (y > 0) springBack();
      });
  }, [translateY]);

  // The full-screen dim never moves — its opacity is driven by the sheet's travel
  // so it fades in as the sheet slides up (and lightens as you drag it down).
  const backdropOpacity = translateY.interpolate({
    inputRange: [0, SCREEN_H],
    outputRange: [0.55, 0],
    extrapolate: 'clamp',
  });

  return (
    <Modal visible={mounted} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      {/* A modal is its own window, so gestures need their own root in it. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        {/* Dim backdrop (fades in, full screen) + a transparent tap layer to dismiss. */}
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]} pointerEvents="none" />
        <Pressable style={styles.backdropTouch} onPress={onClose} />
        <View style={[styles.wrap, { paddingBottom: kbHeight }]} pointerEvents="box-none">
          <GestureDetector gesture={pan} touchAction="none">
          <Animated.View
            style={[
              styles.sheet,
              { maxHeight: sheetMaxHeight, paddingBottom: (kbHeight > 0 ? space[4] : insets.bottom + space[4]), transform: [{ translateY }] },
              winW >= 640 && styles.floating,
              contentStyle,
            ]}
          >
            <View style={styles.grabStrip}>
              <View style={styles.grabber} />
            </View>
            <SheetDragContext.Provider value={drag}>{children}</SheetDragContext.Provider>
          </Animated.View>
          </GestureDetector>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000' },
  backdropTouch: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  wrap: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface, ...cardGlow(), borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl,
    paddingHorizontal: space[5],
  },
  floating: { width: 600, alignSelf: 'center' },
  grabStrip: { alignItems: 'center', paddingTop: 8, paddingBottom: 6 },
  grabber: { width: 44, height: 5, borderRadius: radius.full, backgroundColor: colors.border },
}));
