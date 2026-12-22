import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { Button, FsText } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { GrowBar, MELT_MS } from '@/components/anim/GrowBar';
import { useLayout } from '@/lib/useLayout';
import { useMotion } from '@/lib/useMotion';
import { CHART, EASE } from '@/theme/motion';
import { type } from '@/theme/text';
import { colors, radius, space, themedStyles, cardGlow, accentFade } from '@/theme/tokens';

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
      <Animated.View style={[{ height, borderRadius: height, backgroundColor: color ?? (tone === 'accent' ? colors.primary : colors.text) }, !color && tone === 'accent' && accentFade('across'), fill]} />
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

/**
 * A row of ticks that fill up, e.g. water or progress to a goal. `wave` (a delay in ms) lights the
 * last one and sends a jump along the row, for reaching the goal.
 */
export function Ticks({ value, count = 24, height = 16, style, wave }: { value: number; count?: number; height?: number; style?: StyleProp<ViewStyle>; wave?: number }) {
  const on = Math.round(Math.max(0, Math.min(1, value || 0)) * count);
  return (
    <View style={[{ flexDirection: 'row', gap: 3 }, style]}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ flex: 1, height, borderRadius: Math.min(9, height / 4), backgroundColor: i < on && !(wave != null && i === on - 1) ? colors.primary : colors.border }}>
          {wave != null && i < on && <Jump delay={wave + 260 + i * 80} light={i === on - 1 ? wave : null} height={height} />}
        </View>
      ))}
    </View>
  );
}

/** The lit part of a tick jumping up and landing again. */
function Jump({ delay, light, height }: { delay: number; light: number | null; height: number }) {
  const { animate } = useMotion();
  const y = useSharedValue(0);
  const on = useSharedValue(light == null || !animate ? 1 : 0);
  useEffect(() => {
    if (!animate) { on.value = 1; return; }
    if (light != null) on.value = withDelay(light, withTiming(1, { duration: 200 }));
    y.value = withDelay(delay, withSequence(withTiming(-14, { duration: 150, easing: EASE.out }), withTiming(2, { duration: 150 }), withSpring(0, { damping: 10, stiffness: 300 })));
    // Plays once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({ opacity: on.value, transform: [{ translateY: y.value }, { scaleY: 1 - y.value * 0.011 }] }));
  return <Animated.View style={[{ height, borderRadius: Math.min(9, height / 4), backgroundColor: colors.primary }, style]} />;
}

export interface Bar { label: string; value: number; highlight?: boolean }
/** Rounded bars, one highlighted. `line` draws a dashed goal. */
export function Bars({ bars: next, height = 96, line, showLabels = true, onPress }: { bars: Bar[]; height?: number; line?: number | null; showLabels?: boolean; onPress?: (i: number) => void }) {
  // Another number of bars (a week becoming a month): the old ones sink, then the new ones rise
  // from there.
  const { animate } = useMotion();
  const drawn = useRef(next);
  const melted = useRef(false);
  const [, redraw] = useState(0);
  const melting = animate && drawn.current.length > 0 && next.length > 0 && drawn.current.length !== next.length;
  const bars = melting ? drawn.current : next;
  const coming = useRef(next);
  useEffect(() => { coming.current = next; if (!melting) drawn.current = next; });
  useEffect(() => {
    if (!melting) return;
    const t = setTimeout(() => { drawn.current = coming.current; melted.current = true; redraw((n) => n + 1); }, MELT_MS + 10);
    return () => clearTimeout(t);
  }, [melting]);
  const low = height * 0.14;
  const max = Math.max(line ?? 0, ...bars.map((b) => b.value), 1);
  const gap = bars.length > 20 ? 2 : bars.length > 10 ? 4 : 6;
  return (
    <View>
      <View key={bars.length} style={{ height, flexDirection: 'row', alignItems: 'flex-end', gap }}>
        {bars.map((b, i) => (
          <Pressable key={i} disabled={!onPress} onPress={() => onPress?.(i)} style={{ flex: 1, justifyContent: 'flex-end', height }}>
            <GrowBar
              index={i}
              melt={melting}
              from={melted.current ? low : 0}
              height={melting ? low : b.value > 0 ? Math.max((b.value / max) * height, 6) : 3}
              style={{ borderRadius: bars.length > 20 ? 3 : 8, backgroundColor: b.value <= 0 ? colors.border : b.highlight ? colors.primary : colors.block3, ...(b.value > 0 && b.highlight && accentFade('down')) }}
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

/**
 * The next workout. `compact` keeps it to a title and a Start pill; the full card lists the exercises.
 */
export function PlanCard({ label, aside, title, lines, note, action, onStart, compact }: {
  label: string;
  /** Quiet text on the right of the label, e.g. when it was last done. */
  aside?: string | null;
  title: string;
  lines?: { name: string; sets: string }[];
  note?: string;
  action: string;
  onStart: () => void;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <View style={styles.plan}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <View style={{ flex: 1 }}>
            <FsText variant="caption">{label}</FsText>
            <Text numberOfLines={1} style={type.h1}>{title}</Text>
          </View>
          <Button title={action} onPress={onStart} style={{ paddingHorizontal: 26 }} />
        </View>
        <FsText variant="caption" numberOfLines={2} style={{ marginTop: 6 }}>{lines?.length ? lines.map((l) => l.name).join(', ') : note}</FsText>
      </View>
    );
  }
  return (
    <View style={styles.plan}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <FsText variant="caption">{label}</FsText>
        {!!aside && <FsText variant="caption">{aside}</FsText>}
      </View>
      <Text numberOfLines={2} style={[type.display, { marginBottom: 6 }]}>{title}</Text>
      {lines?.map((l) => (
        <View key={l.name} style={{ flexDirection: 'row', gap: space[3], paddingVertical: 4 }}>
          <Text numberOfLines={1} style={[type.body, { flex: 1 }]}>{l.name}</Text>
          <Text style={[type.body, { color: colors.muted }]}>{l.sets}</Text>
        </View>
      ))}
      {!!note && !lines?.length && <FsText variant="body" style={{ color: colors.muted }}>{note}</FsText>}
      <Button title={action} onPress={onStart} style={{ marginTop: space[4] }} />
    </View>
  );
}

/** The single loud block on a screen: solid accent, dark type. Kept for wins such as a new record. */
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
  tile: { flexGrow: 1, flexBasis: '30%', minWidth: 96, backgroundColor: colors.surface, ...cardGlow(), borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16 },
  plan: { backgroundColor: colors.surface, ...cardGlow(), borderRadius: radius.xl, padding: 18, marginBottom: space[3] },
  loud: { backgroundColor: colors.primary, borderRadius: radius.xl, padding: 22, marginBottom: space[3] },
}));
