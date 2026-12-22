import { useEffect, type ReactNode } from 'react';
import { View, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { FsText } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { GrowBar } from '@/components/anim/GrowBar';
import { useLayout } from '@/lib/useLayout';
import { useMotion } from '@/lib/useMotion';
import { CHART, EASE } from '@/theme/motion';
import { type } from '@/theme/text';
import { colors, radius, space, themedStyles } from '@/theme/tokens';

/** Thin progress line. `tone` ink for supporting values, accent for the one that matters. */
export function Meter({ value, tone = 'ink', height = 4, color }: { value: number; tone?: 'ink' | 'accent'; height?: number; color?: string }) {
  const pct = Math.max(0, Math.min(1, value || 0));
  const { animate } = useMotion();
  const p = useSharedValue(animate ? 0 : pct);
  useEffect(() => {
    p.value = animate ? withTiming(pct, { duration: CHART.bar, easing: EASE.outStrong }) : pct;
  }, [pct, animate, p]);
  const fill = useAnimatedStyle(() => ({ width: `${p.value * 100}%` }));
  return (
    <View style={{ height, borderRadius: height, backgroundColor: colors.border, overflow: 'hidden' }}>
      <Animated.View style={[{ height, borderRadius: height, backgroundColor: color ?? (tone === 'accent' ? colors.primary : colors.text) }, fill]} />
    </View>
  );
}

/** Protein / carbs / fat side by side. */
export function MacroRow({ items, style }: { items: { label: string; value: number; target?: number | null; unit?: string }[]; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: 'row', gap: 14, marginBottom: space[4] }, style]}>
      {items.map((m, i) => (
        <View key={m.label} style={{ flex: 1 }}>
          <FsText variant="caption">{m.label}</FsText>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[type.cardTitle, { marginBottom: 6 }]}>
            {Math.round(m.value)}
            <Text style={[type.caption, { fontSize: 13 }]}>{m.target ? ` / ${Math.round(m.target)}${m.unit ?? 'g'}` : m.unit ?? 'g'}</Text>
          </Text>
          <Meter value={m.target ? m.value / m.target : 0} tone={i === 0 ? 'accent' : 'ink'} />
        </View>
      ))}
    </View>
  );
}

/** A row of ticks that fill up, e.g. water or progress to a goal. */
export function Ticks({ value, count = 24, height = 16, style }: { value: number; count?: number; height?: number; style?: StyleProp<ViewStyle> }) {
  const on = Math.round(Math.max(0, Math.min(1, value || 0)) * count);
  return (
    <View style={[{ flexDirection: 'row', gap: 3 }, style]}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ flex: 1, height, borderRadius: 3, backgroundColor: i < on ? colors.primary : colors.border }} />
      ))}
    </View>
  );
}

export interface Bar { label: string; value: number; highlight?: boolean }
/** Rounded bars, one highlighted. `line` draws a dashed goal. */
export function Bars({ bars, height = 96, line, showLabels = true, onPress }: { bars: Bar[]; height?: number; line?: number | null; showLabels?: boolean; onPress?: (i: number) => void }) {
  const max = Math.max(line ?? 0, ...bars.map((b) => b.value), 1);
  const gap = bars.length > 20 ? 2 : bars.length > 10 ? 4 : 6;
  return (
    <View>
      <View style={{ height, flexDirection: 'row', alignItems: 'flex-end', gap }}>
        {bars.map((b, i) => (
          <Pressable key={i} disabled={!onPress} onPress={() => onPress?.(i)} style={{ flex: 1, justifyContent: 'flex-end', height }}>
            <GrowBar
              index={i}
              height={b.value > 0 ? Math.max((b.value / max) * height, 6) : 3}
              style={{ borderRadius: bars.length > 20 ? 3 : 8, backgroundColor: b.value <= 0 ? colors.border : b.highlight ? colors.primary : colors.block3 }}
            />
          </Pressable>
        ))}
        {!!line && line > 0 && <View pointerEvents="none" style={[styles.goalLine, { bottom: (line / max) * height }]} />}
      </View>
      {showLabels && (
        <View style={{ flexDirection: 'row', gap, marginTop: 6 }}>
          {bars.map((b, i) => (
            <Text key={i} numberOfLines={1} style={[type.nav, { flex: 1, textAlign: 'center', color: b.highlight ? colors.text : colors.muted }]}>{b.label}</Text>
          ))}
        </View>
      )}
    </View>
  );
}

/** Label over value, in a tile. */
export function StatTile({ label, value, sub, accent, onPress, style }: { label: string; value: string; sub?: string | null; accent?: boolean; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={[styles.tile, style]}>
      <FsText variant="caption" numberOfLines={1}>{label}</FsText>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[type.h2, { marginTop: 2 }, accent && { color: colors.primary }]}>{value}</Text>
      {!!sub && <FsText variant="caption" numberOfLines={1}>{sub}</FsText>}
    </Pressable>
  );
}

/** Tiles that wrap: 2-3 across on a phone, more when there is room. */
export function TileGrid({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginBottom: space[3] }}>{children}</View>;
}

/** The single loud block on a screen: solid accent, dark type. Use once per screen at most. */
export function LoudPanel({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.loud, style]}>{children}</View>;
}

/** Stacks on a phone, sits side by side when unfolded. */
export function Columns({ left, right, ratio = 1 }: { left: ReactNode; right: ReactNode; ratio?: number }) {
  const { wide } = useLayout();
  if (!wide) return <>{left}{right}</>;
  return (
    <View style={{ flexDirection: 'row', gap: space[6], alignItems: 'flex-start' }}>
      <View style={{ flex: ratio }}>{left}</View>
      <View style={{ flex: 1 }}>{right}</View>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  goalLine: { position: 'absolute', left: 0, right: 0, height: 0, borderTopWidth: 1, borderStyle: 'dashed', borderColor: colors.muted },
  tile: { flexGrow: 1, flexBasis: '30%', minWidth: 96, backgroundColor: colors.surface, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16 },
  loud: { backgroundColor: colors.primary, borderRadius: radius.xl, padding: 22, marginBottom: space[3] },
}));
