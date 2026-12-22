import { useContext, useEffect, useMemo, useRef } from 'react';
import { View, StyleSheet, Pressable, Animated } from 'react-native';
import { Gesture, GestureDetector, type GestureType } from 'react-native-gesture-handler';
import type { RefObject } from 'react';

import { SheetDragContext } from '@/components/BottomSheet';
import { Text } from '@/components/ui/Text';
import { haptic } from '@/lib/haptics';
import { useMotion } from '@/lib/useMotion';
import { colors, themedStyles } from '@/theme/tokens';

const ROW = 44;

/**
 * The word beside a big number, as a small dial: roll it or tap a neighbour to change the unit.
 * The words above and below fade out, so you can see there's more. Works inside a `BottomSheet`,
 * where it takes the drag before the sheet or its scroll area can.
 */
export function UnitDial({ units, value, onChange, label = 'Unit' }: {
  units: { key: string; label: string }[];
  value: string;
  onChange: (key: string) => void;
  label?: string;
}) {
  const { animate } = useMotion();
  const sheet = useContext(SheetDragContext);
  const at = Math.max(0, units.findIndex((u) => u.key === value));
  const y = useRef(new Animated.Value(-at * ROW)).current;
  // The gesture callbacks are copied once, so everything they need is read through this.
  const live = useRef({ units, at, onChange, animate, from: 0, dragging: false });
  useEffect(() => { Object.assign(live.current, { units, at, onChange, animate }); });

  useEffect(() => {
    if (live.current.dragging) return;
    if (animate) Animated.spring(y, { toValue: -at * ROW, useNativeDriver: true, bounciness: 2, speed: 18 }).start();
    else y.setValue(-at * ROW);
  }, [at, animate, y]);

  const pan = useMemo(() => {
    const clampRow = (n: number) => Math.max(0, Math.min(live.current.units.length - 1, n));
    const go = (row: number) => {
      const l = live.current;
      if (row === l.at) return;
      l.at = row;
      haptic.tap();
      l.onChange(l.units[row].key);
    };
    const settle = () => {
      const l = live.current;
      l.dragging = false;
      if (l.animate) Animated.spring(y, { toValue: -l.at * ROW, useNativeDriver: true, bounciness: 2, speed: 18 }).start();
      else y.setValue(-l.at * ROW);
    };
    const g = Gesture.Pan().runOnJS(true).activeOffsetY([-5, 5])
      .onStart(() => { live.current.dragging = true; live.current.from = -live.current.at * ROW; })
      .onUpdate((e) => {
        const l = live.current;
        const max = (l.units.length - 1) * ROW;
        const pos = Math.max(-max - 14, Math.min(14, l.from + e.translationY));
        y.setValue(pos);
        go(clampRow(Math.round(-pos / ROW)));
      })
      .onEnd((e) => { if (Math.abs(e.velocityY) > 500) go(clampRow(live.current.at - Math.sign(e.velocityY) * Math.min(3, Math.round(Math.abs(e.velocityY) / 700)))); })
      .onFinalize(settle);
    if (sheet) g.blocksExternalGesture(sheet.pan as RefObject<GestureType>, sheet.scroll as RefObject<GestureType>);
    return g;
  }, [sheet, y]);

  const step = (by: number) => { const u = units[at + by]; if (u) onChange(u.key); };
  return (
    <GestureDetector gesture={pan} touchAction="none">
      <View
        style={styles.dial}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: units[at]?.label }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      >
        <Animated.View style={{ transform: [{ translateY: y }] }}>
          {units.map((u, i) => (
            <Animated.View key={u.key} style={{ opacity: y.interpolate({ inputRange: [-(i + 1.45) * ROW, -i * ROW, -(i - 1.45) * ROW], outputRange: [0, 1, 0], extrapolate: 'clamp' }) }}>
              <Pressable onPress={() => { if (i !== at) { haptic.tap(); onChange(u.key); } }} style={styles.row}>
                <Text numberOfLines={1} style={[styles.word, { color: i === at ? colors.primary : colors.muted }]}>{u.label}</Text>
              </Pressable>
            </Animated.View>
          ))}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  dial: { height: ROW * 3, paddingTop: ROW, overflow: 'hidden', flexGrow: 1, flexShrink: 1, minWidth: 96 },
  row: { height: ROW, justifyContent: 'center' },
  word: { fontSize: 28, lineHeight: 34 },
}));
