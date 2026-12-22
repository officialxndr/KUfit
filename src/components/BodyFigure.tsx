import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Text } from '@/components/ui/Text';
import { SITES, type SiteKey } from '@/lib/measureSites';
import { type } from '@/theme/text';
import { colors, themedStyles } from '@/theme/tokens';

/** Width / height of assets/figure/front.png (made by trainer/figure.mjs, which also prints these spots). */
const RATIO = 600 / 1400;
/** Where the tape sits, as fractions of the picture. His left side is on the right of the picture. */
const TAPE: Record<SiteKey, { y: number; x: [number, number]; side: 'l' | 'r' }> = {
  neck: { y: 0.176, x: [0.43, 0.57], side: 'r' },
  shoulders: { y: 0.2452, x: [0.172, 0.828], side: 'l' },
  chest: { y: 0.298, x: [0.275, 0.725], side: 'r' },
  leftArm: { y: 0.3227, x: [0.725, 0.85], side: 'r' },
  rightArm: { y: 0.3227, x: [0.15, 0.275], side: 'l' },
  waist: { y: 0.4051, x: [0.3, 0.7], side: 'l' },
  hips: { y: 0.4845, x: [0.27, 0.73], side: 'r' },
  leftThigh: { y: 0.5655, x: [0.51, 0.765], side: 'r' },
  rightThigh: { y: 0.5655, x: [0.235, 0.49], side: 'l' },
  leftCalf: { y: 0.7626, x: [0.598, 0.742], side: 'r' },
  rightCalf: { y: 0.7626, x: [0.258, 0.402], side: 'l' },
};
const LABEL_H = 44;

/** Label centres per side: next to their ring, pushed apart so they never overlap. */
function labelRows(h: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const side of ['l', 'r'] as const) {
    const keys = SITES.map((s) => s.key).filter((k) => TAPE[k].side === side).sort((a, b) => TAPE[a].y - TAPE[b].y);
    const ys = keys.map((k) => TAPE[k].y * h);
    for (let pass = 0; pass < 30; pass++) {
      for (let i = 1; i < ys.length; i++) {
        const over = LABEL_H + 2 - (ys[i] - ys[i - 1]);
        if (over > 0) { ys[i - 1] -= over / 2; ys[i] += over / 2; }
      }
    }
    keys.forEach((k, i) => { out[k] = ys[i]; });
  }
  return out;
}

/**
 * The trainer, front on, with a tape ring at every measured spot. With `values` each ring carries its
 * number at the side; without, it only shows where the `selected` tape goes.
 */
export function BodyFigure({ values, selected, onPress, height = 560 }: {
  values?: Partial<Record<SiteKey, string | null>>;
  selected?: SiteKey | null;
  onPress?: (key: SiteKey) => void;
  height?: number;
}) {
  const [w, setW] = useState(0);
  const figW = height * RATIO;
  const left = (w - figW) / 2;
  const rows = labelRows(height);
  return (
    <View style={{ height }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && (
        <>
          <Image source={require('../../assets/figure/front.png')} style={{ position: 'absolute', left, width: figW, height }} accessibilityIgnoresInvertColors />
          <Svg width={w} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
            {SITES.map(({ key }) => {
              const t = TAPE[key];
              const on = selected ? selected === key : values?.[key] != null;
              const x0 = left + t.x[0] * figW, x1 = left + t.x[1] * figW, y = t.y * height;
              const rx = (x1 - x0) / 2, ry = Math.max(3, rx * 0.17);
              const stroke = on ? colors.primary : colors.muted;
              const ly = rows[key];
              const edge = t.side === 'l' ? x0 : x1;
              const tip = t.side === 'l' ? 62 : w - 62;
              const from = t.side === 'l' ? Math.min(tip, edge) : Math.max(tip, edge);
              if (selected && !on && !values) return <Path key={key} d={`M${x0} ${y}A${rx} ${ry} 0 0 0 ${x1} ${y}`} stroke={colors.muted} strokeOpacity={0.35} strokeWidth={1} fill="none" />;
              return [
                <Path key={`${key}b`} d={`M${x0} ${y}A${rx} ${ry} 0 0 1 ${x1} ${y}`} stroke={stroke} strokeOpacity={0.22} strokeWidth={1.5} fill="none" />,
                <Path key={`${key}f`} d={`M${x0} ${y}A${rx} ${ry} 0 0 0 ${x1} ${y}`} stroke={stroke} strokeOpacity={on ? 1 : 0.6} strokeWidth={on ? 2.5 : 1.5} strokeLinecap="round" fill="none" />,
                values && <Path key={`${key}l`} d={`M${from} ${ly}L${edge} ${y}`} stroke={colors.muted} strokeOpacity={0.55} strokeWidth={1} />,
              ];
            })}
          </Svg>
          {values && SITES.map(({ key, label }) => {
            const l = TAPE[key].side === 'l';
            return (
              <Pressable
                key={key}
                onPress={onPress && (() => onPress(key))}
                accessibilityRole="button"
                accessibilityLabel={`${label}, ${values[key] ?? 'not measured'}`}
                style={({ pressed }) => [styles.label, { top: rows[key] - LABEL_H / 2 }, l ? { left: 0 } : { right: 0, alignItems: 'flex-end' }, pressed && { opacity: 0.6 }]}
              >
                <Text numberOfLines={1} style={[type.nav, { color: colors.muted }]}>{label}</Text>
                <Text numberOfLines={1} style={[type.cardTitle, values[key] == null && { color: colors.muted }]}>{values[key] ?? '–'}</Text>
              </Pressable>
            );
          })}
        </>
      )}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  label: { position: 'absolute', width: 70, height: LABEL_H, justifyContent: 'center' },
}));
