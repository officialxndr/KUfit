import { useEffect, useId, useRef, useState } from 'react';
import Svg, { ClipPath, Circle, Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';

import { useMotion } from '@/lib/useMotion';
import { colors } from '@/theme/tokens';

const N = 30;
const FULL = 0.94;

interface Bubble { x: number; y: number; r: number; p: number }

/**
 * A glass that fills through the day. The water is a row of springs that pull on their neighbours,
 * so a pour really makes waves and a second one on top makes bigger ones. It only runs while
 * something is moving.
 */
export function GlassWater({ level, width = 92, height = 128 }: { level: number; width?: number; height?: number }) {
  const { animate } = useMotion();
  const id = useId().replace(/\W/g, '');
  const target = Math.max(0, Math.min(1, level || 0));
  const s = useRef({
    y: new Float32Array(N), v: new Float32Array(N), at: target, speed: 0, to: target, pour: 0, bubbles: [] as Bubble[], t: 0, frame: 0, last: 0, calm: 0,
  }).current;
  const [, draw] = useState(0);
  const seen = useRef(false);

  useEffect(() => {
    const first = !seen.current;
    seen.current = true;
    if (!animate || first) { Object.assign(s, { at: target, to: target }); draw((n) => n + 1); return; }
    if (target === s.to && level <= 1) return;
    s.pour = target >= s.to ? Math.min(90, s.pour + 48) : 0;
    if (target < s.to) for (let i = 0; i < N; i++) s.v[i] += Math.sin((i / N) * Math.PI * 2) * 0.7;
    s.to = target;
    s.calm = 0;
    if (s.frame) return;
    s.last = 0;
    const kick = (at: number, f: number, r: number) => { for (let i = 0; i < N; i++) { const d = (i - at) / r; s.v[i] += f * Math.exp(-d * d); } };
    const tick = (now: number) => {
      // Always the same step, so it moves alike on a 60 and a 120 Hz screen.
      s.last ||= now;
      let steps = Math.min(4, Math.round((now - s.last) / 16.7));
      if (steps > 0) s.last = now;
      while (steps-- > 0) {
        s.t += 1 / 60;
        for (let k = 0; k < 2; k++) {
          for (let i = 0; i < N; i++) {
            const l = s.y[i ? i - 1 : 0], r = s.y[i < N - 1 ? i + 1 : N - 1];
            s.v[i] = (s.v[i] + 0.14 * (l + r - 2 * s.y[i]) - 0.012 * s.y[i]) * 0.982;
          }
          for (let i = 0; i < N; i++) s.y[i] += s.v[i];
        }
        if (s.pour > 0) {
          s.pour--;
          if (s.pour % 2 === 0) kick(N / 2 + Math.sin(s.t * 9) * 2, 0.35 + 0.35 * Math.abs(Math.sin(s.t * 23)), 2.4);
          if (s.pour % 4 === 0) s.bubbles.push({ x: 0.5 + Math.sin(s.t * 31) * 0.14, y: 8 + (s.pour % 9) * 3, r: 1.2 + (s.pour % 3) * 0.7, p: s.t * 7 });
        }
        s.speed = (s.speed + (s.to - s.at) * 0.014) * 0.86;
        s.at += s.speed;
        s.bubbles = s.bubbles.filter((b) => (b.y -= 0.35 + b.r * 0.2) > 1);
      }
      const moving = s.pour > 0 || s.bubbles.length > 0 || Math.abs(s.to - s.at) > 0.002 || s.v.some((x) => Math.abs(x) > 0.02) || s.y.some((x) => Math.abs(x) > 0.12);
      s.calm = moving ? 0 : s.calm + 1;
      if (s.calm > 8) { s.frame = 0; s.at = s.to; s.y.fill(0); s.v.fill(0); draw((n) => n + 1); return; }
      draw((n) => n + 1);
      s.frame = requestAnimationFrame(tick);
    };
    s.frame = requestAnimationFrame(tick);
  }, [level, target, animate, s]);
  useEffect(() => () => { cancelAnimationFrame(s.frame); s.frame = 0; }, [s]);

  const rim = 6, floor = height - 3, inside = floor - rim - 4;
  const top = floor - inside * FULL * s.at;
  const x = (i: number) => 2 + ((width - 4) * i) / (N - 1);
  const surface = (back: boolean) => Array.from({ length: N }, (_, i) =>
    `${x(i).toFixed(1)} ${Math.min(floor, top + (back ? -3 + s.y[N - 1 - i] * 0.55 : s.y[i])).toFixed(1)}`).join('L');
  const glass = `M2.5 ${rim}L10 ${floor - 9}Q11 ${floor} 20 ${floor}L${width - 20} ${floor}Q${width - 11} ${floor} ${width - 10} ${floor - 9}L${width - 2.5} ${rim}`;
  const front = surface(false);
  const stream = s.pour > 0 ? Math.min(1, s.pour / 8) : 0;
  const empty = s.at < 0.004;
  return (
    <Svg width={width} height={height}>
      <Defs>
        <ClipPath id={`in${id}`}><Path d={`${glass}Z`} /></ClipPath>
        <LinearGradient id={`water${id}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.primaryHover} /><Stop offset="0.3" stopColor={colors.primary} /><Stop offset="1" stopColor={colors.primary} stopOpacity={0.6} />
        </LinearGradient>
      </Defs>
      <Path d={`${glass}Z`} fill={colors.text} fillOpacity={0.05} />
      {stream > 0 && <Path d={`M${width / 2} 0V${top + s.y[N >> 1] + 3}`} stroke={colors.primaryHover} strokeWidth={6 * stream} strokeOpacity={0.9} />}
      <G clipPath={`url(#in${id})`}>
        {!empty && (
          <>
            <Path d={`M${surface(true)}L${width} ${floor}L0 ${floor}Z`} fill={colors.primary} fillOpacity={0.35} />
            <Path d={`M${front}L${width} ${floor}L0 ${floor}Z`} fill={`url(#water${id})`} />
            <Path d={`M${front}`} fill="none" stroke="#fff" strokeOpacity={0.7} strokeWidth={1.6} />
            {s.bubbles.map((b, i) => <Circle key={i} cx={width * b.x + Math.sin(s.t * 4 + b.p) * 3} cy={top + b.y} r={b.r} fill="#fff" fillOpacity={0.28} />)}
          </>
        )}
      </G>
      <Path d={glass} fill="none" stroke={colors.text} strokeOpacity={0.4} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      <Path d={`M${width * 0.17} ${rim + 14}L${width * 0.22} ${floor - 30}`} stroke={colors.text} strokeOpacity={0.18} strokeWidth={4} strokeLinecap="round" />
    </Svg>
  );
}
