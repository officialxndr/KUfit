import type { ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';

import { FsText } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { AnimatedNumber } from '@/components/anim/AnimatedNumber';
import { useLayout } from '@/lib/useLayout';
import { type } from '@/theme/text';
import { colors, space, themedStyles } from '@/theme/tokens';

export interface HeroSide { label: string; value: string; accent?: boolean }

/**
 * The one big number a screen opens with, a plain-words caption under it, and up to two
 * supporting figures on the right. The number shrinks to fit instead of wrapping.
 */
export function Hero({
  value,
  format,
  suffix,
  caption,
  captionMuted,
  side,
  countUp,
  children,
}: {
  /** A number rolls to its new value; a string renders as is. */
  value: number | string;
  format?: (n: number) => string;
  /** Small unit right after the number, e.g. "%". */
  suffix?: string;
  caption: string;
  captionMuted?: string;
  side?: HeroSide[];
  /** Count up from zero when it first appears, over this many ms. */
  countUp?: number;
  children?: ReactNode;
}) {
  const { width, wide } = useLayout();
  const text = typeof value === 'number' ? (format ? format(value) : String(Math.round(value))) : value;
  // ~0.56em per digit at this weight; leave room for the side column.
  const room = (wide ? 420 : width - 40) - (side?.length ? 96 : 0) - (suffix ? 34 : 0);
  const size = Math.max(44, Math.min(wide ? 128 : 124, room / (Math.max(text.length, 3) * 0.54)));
  const big = { fontSize: size, lineHeight: size, letterSpacing: -size * 0.035 };
  return (
    <View style={styles.wrap}>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
          {typeof value === 'number'
            ? <AnimatedNumber value={value} format={format} variant="hero" style={big} {...(countUp ? { duration: countUp, animateOnMount: true } : null)} />
            : <Text style={[type.hero, big]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>}
          {!!suffix && <Text style={[type.display, { fontSize: size * 0.42, lineHeight: size * 0.5, color: colors.muted }]}>{suffix}</Text>}
        </View>
        <FsText variant="body" style={{ marginTop: 2 }}>
          {caption}
          {!!captionMuted && <Text style={[type.body, { color: colors.muted }]}>{` ${captionMuted}`}</Text>}
        </FsText>
        {children}
      </View>
      {!!side?.length && (
        <View style={styles.side}>
          {side.map((s) => (
            <View key={s.label} style={{ alignItems: 'flex-end' }}>
              <FsText variant="caption">{s.label}</FsText>
              <Text numberOfLines={1} style={[type.h2, s.accent && { color: colors.primary }]}>{s.value}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: space[3], gap: space[2] },
  side: { gap: 6, maxWidth: 130 },
}));
