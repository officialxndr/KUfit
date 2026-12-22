import { memo, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, G, LinearGradient, Mask, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Text } from '@/components/ui/Text';
import { BODY_OUTLINE, BODY_PARTS } from '@/lib/anatomy';
import { SITES, siteLabel, type SiteKey } from '@/lib/measureSites';
import { useMotion } from '@/lib/useMotion';
import { type } from '@/theme/text';
import { colors, getActiveTheme, SURFACE_PRESETS, themedStyles } from '@/theme/tokens';

/**
 * Where the tape goes, in the drawing's 724 x 1448 space, and where its label sits (fraction of the
 * height). Mirror view: your left side is on the left. Arms and thighs lean, so their rings do too.
 */
interface Ring { cx: number; cy: number; rx: number; ry: number; rot: number; label: number; right?: boolean }
const RINGS: Record<SiteKey, Ring> = {
  neck: { cx: 362, cy: 284, rx: 45, ry: 13, rot: 0, label: 0.06, right: true },
  shoulders: { cx: 362, cy: 345, rx: 180, ry: 26, rot: 0, label: 0.09 },
  chest: { cx: 362, cy: 418, rx: 124, ry: 26, rot: 0, label: 0.185, right: true },
  leftArm: { cx: 203, cy: 470, rx: 35, ry: 13, rot: 13, label: 0.23 },
  rightArm: { cx: 521, cy: 470, rx: 35, ry: 13, rot: -13, label: 0.31, right: true },
  waist: { cx: 362, cy: 560, rx: 100, ry: 23, rot: 0, label: 0.375 },
  hips: { cx: 362, cy: 690, rx: 122, ry: 26, rot: 0, label: 0.6, right: true },
  leftThigh: { cx: 296, cy: 822, rx: 62, ry: 19, rot: 3, label: 0.62 },
  rightThigh: { cx: 428, cy: 822, rx: 62, ry: 19, rot: -3, label: 0.72, right: true },
  leftCalf: { cx: 283, cy: 1105, rx: 43, ry: 14, rot: 0, label: 0.8 },
  rightCalf: { cx: 441, cy: 1105, rx: 43, ry: 14, rot: 0, label: 0.84, right: true },
};
const KEYS = SITES.map((s) => s.key);
const LABEL_H = 42;

interface Box { x: number; y: number; w: number; h: number }
const TOP = 92, TALL = 1310;

/** Half of a ring: the front passes over the body, the back is drawn before it. */
function half(r: Ring, front: boolean, scale = 1): string {
  const t = (r.rot * Math.PI) / 180, a = r.rx * scale, b = r.ry * scale;
  const dx = a * Math.cos(t), dy = a * Math.sin(t);
  return `M${r.cx - dx} ${r.cy - dy}A${a} ${b} ${r.rot} 0 ${front ? 0 : 1} ${r.cx + dx} ${r.cy + dy}`;
}
/** The end of a ring on its label's side. */
const tip = (r: Ring, scale = 1) => {
  const t = (r.rot * Math.PI) / 180, k = (r.right ? 1 : -1) * r.rx * scale;
  return { x: r.cx + k * Math.cos(t), y: r.cy + k * Math.sin(t) };
};

const TAU = Math.PI * 2;
/** Where the tape's white end sits: on the front, a little to the side. */
const TAPE_START = Math.PI * 0.36;
const tapeWidth = (r: Ring) => Math.min(22, Math.max(12, r.rx * 0.17));

/** A measuring tape around one spot. `loose` 1 hangs open and 0 is snug; `wrap` is how far round it has gone. */
interface TapePose { wrap: number; loose: number; roll: number }
function tapeShape(r: Ring, { wrap, loose, roll }: TapePose) {
  const t = (r.rot * Math.PI) / 180, W = tapeWidth(r);
  const a = r.rx * (1 + 0.2 * loose), b = r.ry * (1 + 0.5 * loose);
  const at = (q: number, off: number) => {
    const x = a * Math.cos(q), y = b * Math.sin(q) + off;
    return `${(r.cx + x * Math.cos(t) - y * Math.sin(t)).toFixed(1)} ${(r.cy + x * Math.sin(t) + y * Math.cos(t)).toFixed(1)}`;
  };
  const strip = (from: number, to: number, drop = 0) => {
    if (to - from < 0.01) return '';
    const n = Math.max(2, Math.ceil((to - from) / 0.12));
    const top: string[] = [], low: string[] = [];
    for (let i = 0; i <= n; i++) { const q = from + ((to - from) * i) / n; top.push(at(q, drop - W / 2)); low.unshift(at(q, drop + W / 2)); }
    return `M${top.join('L')}L${low.join('L')}Z`;
  };
  // Angles grow from the front, round the left side, behind the body and back to the front.
  const end = TAPE_START + TAU * wrap;
  const pieces = (drop = 0) => strip(TAPE_START, Math.min(end, Math.PI), drop) + strip(TAU, end, drop);
  let marks = '';
  for (let k = 0; k < 72; k++) {
    const q = TAPE_START + ((((k / 72) * TAU + roll) % TAU) + TAU) % TAU;
    if (q > end || Math.sin(q) < 0.08) continue;
    marks += `M${at(q, -W / 2)}L${at(q, -W / 2 + W * (k % 4 ? 0.34 : 0.62))}`;
  }
  const tab = wrap < 1 ? end : TAPE_START;
  return {
    W, front: pieces(), shadow: pieces(W * 0.45), marks,
    back: strip(Math.PI, Math.min(end, TAU)),
    tab: Math.sin(tab) > 0 && wrap > 0 ? `M${at(tab, -W / 2 - 2)}L${at(tab, W / 2 + 2)}` : '',
    x1: r.cx - a, x2: r.cx + a,
  };
}

/** Wraps the tape on whenever the spot changes, then lets it out or pulls it snug with a little give. */
function useTapePose(site: SiteKey, loose: number | null, cm: number | null, animate: boolean): TapePose | null {
  const [pose, setPose] = useState<TapePose>({ wrap: animate ? 0 : 1, loose: loose ?? 0, roll: 0 });
  const live = useRef({ ...pose, v: 0, frame: 0, to: 0, rollTo: 0, wait: 0.25 });
  const on = loose != null;
  const run = useRef(() => {});
  run.current = () => {
    const s = live.current;
    if (s.frame) return;
    let last = 0;
    const step = (now: number) => {
      const dt = Math.min(0.032, last ? (now - last) / 1000 : 0.016);
      last = now;
      if (s.wait > 0) s.wait -= dt;
      else s.wrap = Math.min(1, s.wrap + dt / 0.9);
      s.v += (-170 * (s.loose - s.to) - 12 * s.v) * dt;
      s.loose += s.v * dt;
      s.roll += (s.rollTo - s.roll) * Math.min(1, dt * 9);
      const still = s.wrap >= 1 && Math.abs(s.v) < 0.01 && Math.abs(s.loose - s.to) < 0.003 && Math.abs(s.rollTo - s.roll) < 0.003;
      if (still) { s.loose = s.to; s.roll = s.rollTo; s.v = 0; }
      setPose({ wrap: s.wrap * s.wrap * (3 - 2 * s.wrap), loose: s.loose, roll: s.roll });
      s.frame = still ? 0 : requestAnimationFrame(step);
    };
    s.frame = requestAnimationFrame(step);
  };
  useLayoutEffect(() => {
    if (!on || !animate) return;
    Object.assign(live.current, { wrap: 0, wait: 0.25 });
    setPose((p) => ({ ...p, wrap: 0 }));
    run.current();
  }, [site, on, animate]);
  useEffect(() => {
    if (loose == null) return;
    const s = live.current;
    s.to = loose;
    // The markings slide along as the real tape is pulled.
    if (cm != null) s.rollTo = -cm * 0.12;
    if (animate) run.current();
    else { Object.assign(s, { wrap: 1, loose, roll: s.rollTo, v: 0 }); setPose({ wrap: 1, loose, roll: s.rollTo }); }
  }, [loose, cm, animate]);
  useEffect(() => () => { cancelAnimationFrame(live.current.frame); live.current.frame = 0; }, []);
  return on ? pose : null;
}

const SOFT = new Set(['hands', 'feet', 'head', 'knees', 'ankles', 'neck']);

/** The body itself: every muscle shaded from the upper left. Memoised, since only the view box moves. */
const Anatomy = memo(function Anatomy({ dark }: { dark: boolean }) {
  const c = dark
    ? { base: ['#4b4b53', '#34343a', '#1b1b1f'], muscle: ['#8f8f9a', '#62626b', '#3a3a41'], soft: ['#777781', '#3b3b42'], hair: '#1c1c20', shade: 0.42 }
    : { base: ['#a9a9b3', '#92929d', '#777782'], muscle: ['#e6e6ec', '#c6c6cf', '#a0a0ab'], soft: ['#dcdce3', '#a9a9b4'], hair: '#5d5d68', shade: 0.2 };
  return (
    <G>
      <Defs>
        <LinearGradient id="bodyBase" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={c.base[0]} /><Stop offset="0.45" stopColor={c.base[1]} /><Stop offset="1" stopColor={c.base[2]} />
        </LinearGradient>
        <RadialGradient id="bodyMuscle" cx="0.34" cy="0.26" r="0.85" fx="0.34" fy="0.26">
          <Stop offset="0" stopColor={c.muscle[0]} /><Stop offset="0.5" stopColor={c.muscle[1]} /><Stop offset="1" stopColor={c.muscle[2]} />
        </RadialGradient>
        <RadialGradient id="bodySoft" cx="0.36" cy="0.3" r="0.8" fx="0.36" fy="0.3">
          <Stop offset="0" stopColor={c.soft[0]} /><Stop offset="1" stopColor={c.soft[1]} />
        </RadialGradient>
        <LinearGradient id="bodySide" gradientUnits="userSpaceOnUse" x1="180" y1="0" x2="600" y2="0">
          <Stop offset="0" stopColor="#fff" stopOpacity={0.07} /><Stop offset="0.45" stopColor="#000" stopOpacity={0} /><Stop offset="1" stopColor="#000" stopOpacity={c.shade} />
        </LinearGradient>
      </Defs>
      <Path d={BODY_OUTLINE} fill="url(#bodyBase)" />
      {BODY_PARTS.map((p) => <Path key={p.slug} d={p.d} fill={p.slug === 'hair' ? c.hair : SOFT.has(p.slug) ? 'url(#bodySoft)' : 'url(#bodyMuscle)'} />)}
      <Path d={BODY_OUTLINE} fill="url(#bodySide)" />
    </G>
  );
});

export type RingTone = 'accent' | 'plain' | 'quiet';
const toneColor = (t: RingTone) => (t === 'accent' ? colors.primary : t === 'plain' ? colors.text : colors.muted);
const useDark = () => SURFACE_PRESETS[getActiveTheme().preset]?.dark ?? true;

/**
 * The whole body with a tape ring at every spot. With `values` each ring has its number at the side
 * and both can be tapped; without, it only shows where the `selected` tape goes.
 */
export function BodyFigure({ values, tone, selected, onPress, height = 440 }: {
  values?: Partial<Record<SiteKey, string | null>>;
  tone?: (key: SiteKey) => RingTone;
  selected?: SiteKey | null;
  onPress?: (key: SiteKey) => void;
  height?: number;
}) {
  const dark = useDark();
  const [w, setW] = useState(0);
  // The hands may reach under the label columns a little, never past them.
  const h = w ? Math.min(height, (w - (values ? 84 : 0)) / 0.51) : height;
  const k = h / TALL, left = w / 2 - 362 * k;
  const px = (x: number) => left + x * k, py = (y: number) => (y - TOP) * k;
  const toneOf = (key: SiteKey): RingTone => (selected ? (selected === key ? 'accent' : 'quiet') : values?.[key] == null ? 'quiet' : tone?.(key) ?? 'plain');
  const shown = values ? KEYS : KEYS.filter((s) => s === selected);
  return (
    <View style={{ height: h }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && (
        <>
          <Svg width={w} height={h}>
            <Defs>
              <RadialGradient id="bodyGlow" cx="0.5" cy="0.5" r="0.5" fx="0.5" fy="0.5">
                <Stop offset="0" stopColor={dark ? '#2b2b31' : '#000'} stopOpacity={dark ? 1 : 0.07} /><Stop offset="1" stopColor={dark ? '#2b2b31' : '#000'} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Ellipse cx={w / 2} cy={h * 0.45} rx={Math.min(w / 2, h * 0.42)} ry={h * 0.5} fill="url(#bodyGlow)" />
            <G transform={`translate(${left} ${-TOP * k}) scale(${k})`}>
              {shown.map((s) => <Path key={s} d={half(RINGS[s], false)} fill="none" stroke={toneColor(toneOf(s))} strokeOpacity={0.45} strokeWidth={5} strokeLinecap="round" />)}
              <Anatomy dark={dark} />
              {shown.map((s) => (
                <G key={s}>
                  <Path d={half(RINGS[s], true)} transform="translate(0 7)" fill="none" stroke="#000" strokeOpacity={dark ? 0.35 : 0.14} strokeWidth={11} />
                  <Path d={half(RINGS[s], true)} fill="none" stroke={toneColor(toneOf(s))} strokeWidth={selected ? 13 : 7} strokeLinecap="round" />
                </G>
              ))}
            </G>
            {values && KEYS.map((s) => {
              const r = RINGS[s], t = tip(r);
              return <Path key={s} d={`M${r.right ? w - 60 : 60} ${r.label * h + 6}L${px(t.x)} ${py(t.y)}`} stroke={colors.muted} strokeOpacity={0.6} strokeWidth={1} />;
            })}
            {/* Wide, unseen strokes make the thin rings easy to hit. */}
            {!!onPress && (
              <G transform={`translate(${left} ${-TOP * k}) scale(${k})`}>
                {KEYS.map((s) => <Path key={s} d={half(RINGS[s], true)} fill="none" stroke="#000" strokeOpacity={0.001} strokeWidth={80} onPress={() => onPress(s)} />)}
              </G>
            )}
          </Svg>
          {values && KEYS.map((s) => {
            const r = RINGS[s];
            return (
              <Pressable
                key={s}
                onPress={onPress && (() => onPress(s))}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel={`${siteLabel(s)}, ${values[s] ?? 'not measured'}`}
                style={({ pressed }) => [styles.label, { top: r.label * h - LABEL_H / 2 }, r.right ? { right: 0, alignItems: 'flex-end' } : { left: 0 }, pressed && { opacity: 0.6 }]}
              >
                <Text numberOfLines={1} style={[type.nav, { color: colors.muted }]}>{siteLabel(s)}</Text>
                <Text numberOfLines={1} style={[type.cardTitle, { color: toneColor(toneOf(s)) }]}>{values[s] ?? '–'}</Text>
              </Pressable>
            );
          })}
        </>
      )}
    </View>
  );
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * The same body, zoomed to one spot. It glides in from the full figure, and from spot to spot when
 * another ring is tapped. `before` adds a dotted ring for an earlier size; the gap is exaggerated,
 * because half an inch would be too thin to see. `tape` draws a measuring tape instead of the ring:
 * `loose` 1 to 0 pulls it snug, and its markings slide with `cm`.
 */
export function BodyZoom({ site, value, before, onPick, tape, height = 320 }: {
  site: SiteKey;
  value?: number | null;
  before?: { value: number; size: string; date: string } | null;
  onPick?: (key: SiteKey) => void;
  tape?: { loose: number; cm?: number | null };
  height?: number;
}) {
  const dark = useDark();
  const { animate } = useMotion();
  const uid = useId().replace(/\W/g, ''); // two of these can be on screen while a page slides in
  const pose = useTapePose(site, tape ? tape.loose : null, tape?.cm ?? null, animate);
  const [w, setW] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const now = useRef<Box | null>(null);
  const r = RINGS[site];

  useEffect(() => {
    if (!w) return;
    const vw = Math.min(600, Math.max(330, r.rx * 4.8));
    const vh = (vw * height) / w;
    const to: Box = { x: r.cx - vw / 2, y: r.cy - vh / 2, w: vw, h: vh };
    const fullW = (TALL * w) / height;
    const from = now.current ?? { x: 362 - fullW / 2, y: TOP, w: fullW, h: TALL };
    const put = (b: Box) => { now.current = b; setBox(b); };
    if (!animate) return put(to);
    let frame = 0, start = 0;
    const step = (t: number) => {
      start ||= t;
      const p = Math.min(1, (t - start) / 520), e = 1 - Math.pow(1 - p, 4);
      // Zoom by ratio so it feels even, and keep the centre on a straight line.
      const nw = from.w * Math.pow(to.w / from.w, e), nh = (nw * height) / w;
      const cx = lerp(from.x + from.w / 2, to.x + to.w / 2, e), cy = lerp(from.y + from.h / 2, to.y + to.h / 2, e);
      put({ x: cx - nw / 2, y: cy - nh / 2, w: nw, h: nh });
      if (p < 1) frame = requestAnimationFrame(step);
    };
    put(from);
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [r, w, height, animate]);

  const gap = before && value ? before.value / value - 1 : 0;
  const scale = Math.abs(gap) < 0.003 ? null : 1 + Math.sign(gap) * Math.min(0.24, 0.07 + Math.abs(gap) * 1.4);
  const k = box ? w / box.w : 1;
  const end = tip(r, Math.max(1, scale ?? 1));
  const band = pose && tapeShape(r, pose);
  const chipX = box ? (end.x - box.x) * k : 0;
  return (
    <View style={{ height, overflow: 'hidden' }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {box && (
        <Svg width={w} height={height} viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} accessibilityLabel={`${siteLabel(site)} on the body`}>
          <Defs>
            <LinearGradient id={`bodyFade${uid}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#000" /><Stop offset="0.2" stopColor="#fff" />
              <Stop offset="0.78" stopColor="#fff" /><Stop offset="1" stopColor="#000" />
            </LinearGradient>
            {/* Fades the body itself, so the page's glow carries on behind it. */}
            <Mask id={`bodyMask${uid}`} maskUnits="userSpaceOnUse" x={box.x} y={box.y} width={box.w} height={box.h}>
              <Rect x={box.x} y={box.y} width={box.w} height={box.h} fill={`url(#bodyFade${uid})`} />
            </Mask>
          </Defs>
          <G mask={`url(#bodyMask${uid})`}>
          {scale && <Path d={half(r, false, scale)} fill="none" stroke={colors.muted} strokeWidth={2 / k} strokeDasharray={[2.5 / k, 6 / k]} strokeLinecap="round" />}
          {band ? (
            <>
              <Defs>
                <LinearGradient id={`tapeShade${uid}`} gradientUnits="userSpaceOnUse" x1={band.x1} y1="0" x2={band.x2} y2="0">
                  <Stop offset="0" stopColor="#000" stopOpacity={0.5} /><Stop offset="0.3" stopColor="#000" stopOpacity={0.08} />
                  <Stop offset="0.45" stopColor="#fff" stopOpacity={0.12} /><Stop offset="0.7" stopColor="#000" stopOpacity={0.06} /><Stop offset="1" stopColor="#000" stopOpacity={0.55} />
                </LinearGradient>
              </Defs>
              <Path d={band.back} fill={colors.primary} />
              <Path d={band.back} fill="#000" fillOpacity={0.6} />
            </>
          ) : <Path d={half(r, false)} fill="none" stroke={colors.primary} strokeOpacity={0.5} strokeWidth={6 / k} />}
          <Anatomy dark={dark} />
          {KEYS.filter((s) => s !== site).map((s) => (
            <Path key={s} d={half(RINGS[s], true)} fill="none" stroke={colors.text} strokeOpacity={0.35} strokeWidth={2 / k} strokeLinecap="round" />
          ))}
          {band ? (
            <>
              <Path d={band.shadow} fill="#000" fillOpacity={dark ? 0.4 : 0.16} />
              <Path d={band.front} fill={colors.primary} />
              <Path d={band.front} fill={`url(#tapeShade${uid})`} />
              <Path d={band.marks} fill="none" stroke="#0a0a0b" strokeOpacity={0.8} strokeWidth={1.1} />
              <Path d={band.tab} fill="none" stroke="#f6f6f7" strokeWidth={band.W * 0.55} strokeLinecap="round" />
            </>
          ) : (
            <>
              <Path d={half(r, true)} transform={`translate(0 ${6 / k})`} fill="none" stroke="#000" strokeOpacity={dark ? 0.4 : 0.14} strokeWidth={13 / k} />
              <Path d={half(r, true)} fill="none" stroke={colors.primary} strokeWidth={9 / k} strokeLinecap="round" />
            </>
          )}
          {scale && <Path d={half(r, true, scale)} fill="none" stroke={colors.text} strokeWidth={2 / k} strokeDasharray={[2.5 / k, 6 / k]} strokeLinecap="round" />}
          </G>
          {!!onPick && KEYS.filter((s) => s !== site).map((s) => (
            <Path key={s} d={half(RINGS[s], true)} fill="none" stroke="#000" strokeOpacity={0.001} strokeWidth={40 / k} onPress={() => onPick(s)} />
          ))}
        </Svg>
      )}
      {box && before && scale && (
        <View pointerEvents="none" style={[styles.chip, { top: (end.y - box.y) * k - 21 }, r.right || r.cx === 362 ? { left: Math.min(w - 82, Math.max(8, chipX0(r, scale, box, k) + 10)) } : { right: Math.min(w - 82, Math.max(8, w - chipX + 10)) }]}>
          <Text style={[type.nav, { color: colors.muted }]}>{before.date}</Text>
          <Text style={[type.cardTitle, { lineHeight: 20 }]}>{before.size}</Text>
        </View>
      )}
    </View>
  );
}
/** Right-hand end of the wider ring, in points. */
const chipX0 = (r: Ring, scale: number, box: Box, k: number) => (r.cx + r.rx * Math.max(1, scale) * Math.cos((r.rot * Math.PI) / 180) - box.x) * k;

const styles = themedStyles(() => StyleSheet.create({
  label: { position: 'absolute', width: 74, height: LABEL_H, justifyContent: 'center' },
  chip: { position: 'absolute', minWidth: 62, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: `${colors.bg}d9` },
}));
