import { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet, type LayoutRectangle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { Plus } from 'lucide-react-native';

import { SlidingHighlight } from '@/components/anim/SlidingHighlight';
import { FsText } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { useMotion } from '@/lib/useMotion';
import { SPRING } from '@/theme/motion';
import { colors, space, radius, themedStyles, tint } from '@/theme/tokens';
import { MAIN_SECTIONS, type Section, type SectionKey } from './config';

const FAB = 58;
/** The mark behind the current section: snug around its icon and name together. */
const MARK_W = 58;
const MARK_H = 54;

/**
 * The four sections around a center "+". On a wide screen (`rail`) the same items run down the
 * left edge with the "+" on top.
 */
export function BottomNav({
  active, onSelect, onFab, showFab, fabOpen = false, rail = false,
}: {
  active: SectionKey;
  onSelect: (key: SectionKey) => void;
  onFab: () => void;
  showFab: boolean;
  fabOpen?: boolean;
  rail?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { animate } = useMotion();
  const rot = useSharedValue(0);
  useEffect(() => {
    rot.value = animate ? withSpring(fabOpen ? 1 : 0, SPRING.snappy) : (fabOpen ? 1 : 0);
  }, [fabOpen, animate, rot]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${rot.value * 45}deg` }] }));

  // Where each section sits, so the mark can slide behind it.
  const [spots, setSpots] = useState<Partial<Record<SectionKey, { from: number; size: number }>>>({});
  const place = (key: SectionKey, l: LayoutRectangle) =>
    setSpots((s) => ({ ...s, [key]: rail ? { from: l.y + (l.height - MARK_H) / 2, size: MARK_H } : { from: l.x + (l.width - MARK_W) / 2, size: MARK_W } }));
  const mark = <SlidingHighlight axis={rail ? 'y' : 'x'} at={spots[active] ?? null} style={rail ? [styles.markRail, { left: insets.left + (87 - MARK_W) / 2 }] : styles.mark} />;

  const tab = (s: Section) => (
    <NavTab key={s.key} item={s} active={s.key === active} rail={rail} onLayout={(l) => place(s.key, l)} onPress={() => { haptic.tap(); onSelect(s.key); }} />
  );
  const fab = (
    <View style={rail ? styles.fabRail : styles.fabSlot}>
      {showFab && (
        <Pressable
          style={({ pressed }) => [styles.fab, pressed && { transform: [{ scale: 0.93 }] }]}
          onPress={() => { haptic.medium(); onFab(); }}
          accessibilityRole="button"
          accessibilityLabel="Quick actions"
        >
          <Animated.View style={spin}><Plus color={colors.bg} size={26} strokeWidth={2} /></Animated.View>
        </Pressable>
      )}
    </View>
  );

  if (rail) {
    return (
      <View style={[styles.rail, { paddingTop: insets.top + space[4], paddingLeft: insets.left, width: 88 + insets.left }]}>
        {mark}
        {fab}
        {MAIN_SECTIONS.map(tab)}
      </View>
    );
  }
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {mark}
      {MAIN_SECTIONS.slice(0, 2).map(tab)}
      {fab}
      {MAIN_SECTIONS.slice(2).map(tab)}
    </View>
  );
}

function NavTab({ item, active, rail, onPress, onLayout }: { item: Section; active: boolean; rail: boolean; onPress: () => void; onLayout: (l: LayoutRectangle) => void }) {
  const { animate } = useMotion();
  const Icon = item.icon;
  const ink = active ? colors.text : colors.muted;
  const scale = useSharedValue(1);
  useEffect(() => {
    const to = active ? 1.1 : 1;
    scale.value = animate ? withSpring(to, SPRING.snappy) : to;
  }, [active, animate, scale]);
  const pop = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable style={rail ? styles.railTab : styles.tab} onPress={onPress} onLayout={(e) => onLayout(e.nativeEvent.layout)} hitSlop={4} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected: active }}>
      <Animated.View style={pop}><Icon color={ink} size={23} strokeWidth={active ? 2.1 : 1.7} /></Animated.View>
      <FsText variant="nav" numberOfLines={1} style={{ color: ink, marginTop: 4, fontWeight: active ? '600' : '400' }}>{item.label}</FsText>
    </Pressable>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  bar: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bg,
    borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, paddingHorizontal: 8,
  },
  tab: { flex: 1, minHeight: 50, alignItems: 'center', justifyContent: 'center' },
  mark: { top: 10 + (FAB - MARK_H) / 2, height: MARK_H, borderRadius: 18, backgroundColor: tint(0.24) },
  markRail: { width: MARK_W, borderRadius: 18, backgroundColor: tint(0.24) },
  fabSlot: { width: FAB + 18, alignItems: 'center' },
  fab: { width: FAB, height: FAB, borderRadius: radius.full, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  rail: { backgroundColor: colors.bg, borderRightWidth: 1, borderRightColor: colors.border, alignItems: 'center', gap: space[2] },
  railTab: { width: 76, height: 64, alignItems: 'center', justifyContent: 'center' },
  fabRail: { height: FAB, marginBottom: space[4] },
}));
