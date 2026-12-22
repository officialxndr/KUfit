import { useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Path, Circle, Line, Defs, LinearGradient, Stop } from 'react-native-svg';

import { Text } from '@/components/ui/Text';
import { useMotion } from '@/lib/useMotion';
import { type } from '@/theme/text';
import { colors, themedStyles } from '@/theme/tokens';

export interface AreaPoint {
  /** Position along the axis (any unit, e.g. day number). Defaults to the index. */
  x?: number;
  y: number;
}

/** Smooth path through the points (monotone cubic, so it never overshoots a reading). */
function smooth(p: [number, number][]): string {
  const n = p.length;
  if (n < 2) return '';
  if (n === 2) return `M${p[0]}L${p[1]}`;
  const d: number[] = [], m: number[] = [];
  for (let i = 0; i < n - 1; i++) d[i] = (p[i + 1][1] - p[i][1]) / ((p[i + 1][0] - p[i][0]) || 1);
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  let s = `M${p[0][0]},${p[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = (p[i + 1][0] - p[i][0]) / 3;
    s += `C${p[i][0] + h},${p[i][1] + m[i] * h} ${p[i + 1][0] - h},${p[i + 1][1] - m[i + 1] * h} ${p[i + 1][0]},${p[i + 1][1]}`;
  }
  return s;
}

/**
 * Filled trend line that measures its own width. Also does the small sparkline (no labels) and the
 * full-width chart (`goal` line, dashed `projection` to a target, right-hand scale).
 */
export function AreaChart({
  points, faint, height = 150, goal, goalLabel, projection, scale = false, format = (n) => String(Math.round(n)), fill = true, dot = true, strokeWidth = 3, inspect, bleed = 0, drop = 0,
}: {
  points: AreaPoint[];
  /** Raw readings drawn quietly behind the main line. */
  faint?: AreaPoint[];
  height?: number;
  goal?: number | null;
  goalLabel?: string;
  /** Where the trend is heading: a dashed line from the last point. */
  projection?: { x: number; y: number; label?: string } | null;
  scale?: boolean;
  format?: (n: number) => string;
  fill?: boolean;
  dot?: boolean;
  strokeWidth?: number;
  /** Page padding to run past, so the line reaches the screen edges. */
  bleed?: number;
  /** Lets a finger scrub the line. Gets the point index while touching, null on release. */
  inspect?: (index: number | null) => void;
  /** Raise it when a reading was just added: its dot falls onto the line, which gives and springs back. */
  drop?: number;
}) {
  const [w, setW] = useState(0);
  const pts = points.map((p, i) => ({ x: p.x ?? i, y: p.y }));
  const bg = faint?.map((p, i) => ({ x: p.x ?? i, y: p.y })) ?? [];
  const all = [...pts, ...bg, ...(projection ? [projection] : [])];
  const ys = all.map((p) => p.y).concat(goal != null ? [goal] : []);
  const lo0 = Math.min(...ys), hi0 = Math.max(...ys), pad = (hi0 - lo0) * 0.14 || Math.max(1, Math.abs(hi0) * 0.02);
  // The projection's label goes on the far side of its line, with room kept for it.
  const falling = !!projection && projection.y <= (points[points.length - 1]?.y ?? projection.y);
  const room = projection?.label ? (hi0 - lo0) * 0.2 : 0;
  const lo = lo0 - pad - (falling ? room : 0), hi = hi0 + pad + (falling ? 0 : room);
  const x0 = Math.min(...all.map((p) => p.x)), x1 = Math.max(...all.map((p) => p.x));
  const right = scale ? 38 + bleed * 0.6 : dot ? 7 : 0;
  const X = (x: number) => ((x - x0) / ((x1 - x0) || 1)) * (w - right);
  const Y = (y: number) => height - ((y - lo) / (hi - lo)) * height;
  const { animate } = useMotion();
  const [land, setLand] = useState<{ fall: number; dip: number } | null>(null);
  useEffect(() => {
    if (!drop || !animate) return;
    let frame = 0, start = 0;
    const step = (now: number) => {
      start ||= now;
      const t = (now - start - 260) / 1000; // a beat, so the page is back in view first
      const since = t - 0.36;
      setLand(since < 0 ? { fall: Math.max(0, t / 0.36), dip: 0 } : { fall: 1, dip: 20 * Math.exp(-5.5 * since) * Math.sin(17 * since) });
      if (since < 1) frame = requestAnimationFrame(step); else setLand(null);
    };
    frame = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(frame); setLand(null); };
  }, [drop, animate]);
  // The end of the line gives under the dot; further back it holds still.
  const give = (x: number) => { const k = Math.max(0, 1 - (X(last.x) - x) / (w * 0.3)); return land ? land.dip * k * k : 0; };
  const last = pts[pts.length - 1];
  const line = smooth(pts.map((p) => [X(p.x), Y(p.y) + give(X(p.x))] as [number, number]));
  const [sel, setSel] = useState<number | null>(null);
  const at = useRef<(x: number) => void>(() => {});
  at.current = (px) => {
    if (pts.length < 2 || !w) return;
    let best = 0;
    pts.forEach((p, i) => { if (Math.abs(X(p.x) - px) < Math.abs(X(pts[best].x) - px)) best = i; });
    if (best !== sel) { setSel(best); inspect?.(best); }
  };
  const end = useRef(() => {});
  end.current = () => { setSel(null); inspect?.(null); };
  // Horizontal drags scrub; vertical ones still scroll the page.
  const pan = useMemo(() => Gesture.Pan().runOnJS(true).activeOffsetX([-6, 6]).failOffsetY([-12, 12])
    .onStart((e) => at.current(e.x)).onUpdate((e) => at.current(e.x)).onFinalize(() => end.current()), []);
  const ticks = scale ? [hi0, (hi0 + lo0) / 2, lo0] : [];
  const chart = (
    <View style={{ height, marginHorizontal: -bleed }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && pts.length >= 2 && (
        <Svg width={w} height={height}>
          <Defs>
            <LinearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.primary} stopOpacity={0.3} />
              <Stop offset="1" stopColor={colors.primary} stopOpacity={0.05} />
            </LinearGradient>
          </Defs>
          {fill && <Path d={`${line}L${X(last.x)},${height}L${X(pts[0].x)},${height}Z`} fill="url(#fill)" />}
          {ticks.map((t, i) => <Line key={i} x1={0} x2={w - right + 6} y1={Y(t)} y2={Y(t)} stroke={colors.border} strokeWidth={1} />)}
          {goal != null && <Line x1={0} x2={w - right} y1={Y(goal)} y2={Y(goal)} stroke={colors.muted} strokeDasharray="3 5" strokeWidth={1.2} />}
          {bg.length > 1 && <Path d={smooth(bg.map((p) => [X(p.x), Y(p.y)] as [number, number]))} stroke={colors.muted} strokeOpacity={0.45} strokeWidth={1.4} fill="none" />}
          {projection && <Line x1={X(last.x)} y1={Y(last.y) + give(X(last.x))} x2={X(projection.x)} y2={Y(projection.y)} stroke={colors.primary} strokeWidth={2} strokeDasharray="2 6" strokeLinecap="round" />}
          <Path d={line} stroke={colors.primary} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          {dot && scale && !land && <Circle cx={X(last.x)} cy={Y(last.y)} r={11} fill={colors.primary} fillOpacity={0.25} />}
          {dot && <Circle cx={X(last.x)} cy={land ? (Y(last.y) + 12) * land.fall ** 2 - 12 + give(X(last.x)) : Y(last.y)} r={land ? 6.5 : 5} fill={land ? colors.text : colors.primary} />}
          {sel != null && pts[sel] && <Line x1={X(pts[sel].x)} x2={X(pts[sel].x)} y1={0} y2={height} stroke={colors.muted} strokeWidth={1} />}
          {sel != null && pts[sel] && <Circle cx={X(pts[sel].x)} cy={Y(pts[sel].y)} r={6} fill={colors.text} />}
          {projection && <Circle cx={X(projection.x) - 1} cy={Y(projection.y)} r={4.5} fill={colors.bg} stroke={colors.primary} strokeWidth={2} />}
        </Svg>
      )}
      {w > 0 && pts.length < 2 && <Text style={[type.caption, styles.empty]}>Two entries and your trend starts here.</Text>}
      {ticks.map((t, i) => (
        <Text key={i} style={[type.nav, styles.tick, { right: bleed * 0.6, top: Math.min(height - 16, Math.max(0, Y(t) - 8)) }]}>{format(t)}</Text>
      ))}
      {goal != null && !!goalLabel && w > 0 && (
        <Text style={[type.nav, styles.goal, { left: bleed, top: Math.min(height - 16, Math.max(0, Y(goal) - 17)) }]}>{goalLabel}</Text>
      )}
      {!!projection?.label && w > 0 && (
        <Text style={[type.nav, styles.proj, { top: Math.max(0, Math.min(height - 16, Y(projection.y) + (falling ? 9 : -25))), right: right + 12 }]}>{projection.label}</Text>
      )}
    </View>
  );
  return inspect ? <GestureDetector gesture={pan}>{chart}</GestureDetector> : chart;
}

const styles = themedStyles(() => StyleSheet.create({
  empty: { position: 'absolute', left: 0, right: 0, top: '42%', textAlign: 'center' },
  tick: { position: 'absolute', right: 0, color: colors.muted },
  goal: { position: 'absolute', left: 0, color: colors.muted },
  proj: { position: 'absolute', color: colors.text, fontWeight: '600' },
}));
