import React, { useState } from 'react';
import {
  View, Pressable, StyleSheet, ScrollView,
  ViewStyle, StyleProp, TextStyle, ActivityIndicator, PressableProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronRight, type LucideIcon } from 'lucide-react-native';

import { Text } from '@/components/ui/Text';
import { colors, radius, space, tintBg, PAGE_PADDING, themedStyles, pageGlow, cardGlow, veil } from '@/theme/tokens';
import { type } from '@/theme/text';
import { PressableScale } from '@/components/anim/PressableScale';
import { SlidingHighlight } from '@/components/anim/SlidingHighlight';

// ── Screen — page wrapper with safe area + scroll ─────────────────────────────

export function Screen({
  children,
  scroll = true,
  padded = true,
  contentStyle,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  contentStyle?: ViewStyle;
}) {
  const inner = (
    <View style={[styles.readable, padded && { paddingHorizontal: PAGE_PADDING }, contentStyle]}>
      {children}
    </View>
  );
  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={{ paddingBottom: space[8] * 2 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {inner}
        </ScrollView>
      ) : (
        inner
      )}
    </SafeAreaView>
  );
}

// ── Card ──────────────────────────────────────────────────────────────────────

export const Card = React.forwardRef<View, {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  outlined?: boolean;
  /** When true, the card renders nothing (used by Settings search to filter sections). */
  hidden?: boolean;
}>(function Card({ children, style, outlined = false, hidden = false }, ref) {
  if (hidden) return null;
  return <View ref={ref} style={[styles.card, outlined && styles.cardOutlined, style]}>{children}</View>;
});

// ── Typography helpers ─────────────────────────────────────────────────────────

type TextVariant = keyof typeof type;
export function FsText({
  variant = 'body',
  style,
  children,
  numberOfLines,
  adjustsFontSizeToFit,
}: {
  variant?: TextVariant;
  style?: StyleProp<TextStyle>;
  children: React.ReactNode;
  numberOfLines?: number;
  adjustsFontSizeToFit?: boolean;
}) {
  return (
    <Text numberOfLines={numberOfLines} adjustsFontSizeToFit={adjustsFontSizeToFit} style={[type[variant], style]}>
      {children}
    </Text>
  );
}

// ── Badge ───────────────────────────────────────────────────────────────────

export function Badge({
  label,
  tone = 'primary',
}: {
  label: string;
  tone?: 'primary' | 'success' | 'warning' | 'danger';
}) {
  return (
    <View style={[styles.badge, { backgroundColor: tintBg[tone] }]}>
      <Text style={[styles.badgeText, { color: colors[tone] }]}>{label}</Text>
    </View>
  );
}

// ── Chip ───────────────────────────────────────────────────────────────────

/** A pill filter. Selected = solid ink, so the accent stays free for data. */
export function Chip({
  label,
  selected,
  onPress,
  style,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={[styles.chip, selected && { backgroundColor: colors.text }, style]}
    >
      <Text numberOfLines={1} style={[styles.chipText, selected && { color: colors.bg }]}>{label}</Text>
    </Pressable>
  );
}

// ── Segmented — a single-choice switch in one track ─────────────────────────

export function Segmented<K extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const [width, setWidth] = useState(0);
  const each = (width - 8) / options.length;
  const i = options.findIndex((o) => o.key === value);
  return (
    <View style={[styles.seg, style]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <SlidingHighlight at={width > 0 && i >= 0 ? { from: 4 + i * each, size: each } : null} style={styles.segOn} />
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={styles.segItem}
          >
            <Text numberOfLines={1} style={[styles.segText, on && styles.segTextOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ── Button ───────────────────────────────────────────────────────────────────

/**
 * primary = solid ink (the one main action) · accent/success = accent fill · soft = quiet tile ·
 * ghost = text only.
 */
export function Button({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  small = false,
  icon: Icon,
  style,
  textColor,
  ...rest
}: {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'accent' | 'success' | 'soft' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  small?: boolean;
  icon?: LucideIcon;
  style?: StyleProp<ViewStyle>;
  /** Only for buttons sitting on a colored panel. */
  textColor?: string;
} & Omit<PressableProps, 'style'>) {
  const [bg, ink] = {
    primary: [colors.text, colors.bg],
    accent: [colors.primary, colors.onPrimary],
    success: [colors.primary, colors.onPrimary],
    soft: [colors.surfaceHigh, colors.text],
    ghost: ['transparent', colors.text],
  }[variant];
  const fg = textColor ?? ink;
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={[
        styles.btn,
        small && styles.btnSmall,
        { backgroundColor: bg },
        (disabled || loading) && { opacity: 0.45 },
        style,
      ] as ViewStyle[]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {Icon && <Icon color={fg} size={small ? 16 : 18} strokeWidth={2} />}
          <Text numberOfLines={1} style={[styles.btnText, small && { fontSize: 14, lineHeight: 18 }, { color: fg }]}>{title}</Text>
        </>
      )}
    </PressableScale>
  );
}

// ── IconButton — round, 40pt ───────────────────────────────────────────────────

export function IconButton({
  icon: Icon,
  onPress,
  label,
  tone = 'soft',
  size = 40,
  style,
  disabled,
}: {
  icon: LucideIcon;
  onPress?: () => void;
  /** Read out by screen readers. */
  label: string;
  tone?: 'soft' | 'ink' | 'accent';
  size?: number;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}) {
  const [bg, fg] = { soft: [veil(), colors.text], ink: [colors.text, colors.bg], accent: [colors.primary, colors.onPrimary] }[tone];
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: bg }, disabled && { opacity: 0.35 }, style] as ViewStyle[]}
    >
      <Icon color={fg} size={Math.round(size * 0.48)} strokeWidth={1.9} />
    </PressableScale>
  );
}

// ── Row — one line of a list, hairline between rows ─────────────────────────

export function Row({
  title,
  sub,
  value,
  right,
  left,
  onPress,
  onLongPress,
  first,
  chevron,
}: {
  title: string;
  sub?: string | null;
  value?: string | null;
  right?: React.ReactNode;
  left?: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  first?: boolean;
  chevron?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={300}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, !first && styles.rowLine, pressed && { opacity: 0.6 }]}
    >
      {left}
      <View style={{ flex: 1 }}>
        <Text numberOfLines={2} style={type.body}>{title}</Text>
        {!!sub && <Text numberOfLines={2} style={[type.caption, { marginTop: 1 }]}>{sub}</Text>}
      </View>
      {value != null && <Text style={type.bodyMedium}>{value}</Text>}
      {right}
      {chevron && <ChevronRight color={colors.muted} size={18} />}
    </Pressable>
  );
}

// ── SectionHeader ──────────────────────────────────────────────────────────

export function SectionHeader({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={type.h2}>{title}</Text>
      {action}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, ...pageGlow() },
  readable: { width: '100%', maxWidth: 680, alignSelf: 'center' },
  card: {
    backgroundColor: colors.surface,
    ...cardGlow(),
    borderRadius: radius.lg,
    padding: 18,
  },
  cardOutlined: { borderWidth: 1, borderColor: colors.border },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: radius.full,
    paddingVertical: 3,
    paddingHorizontal: 10,
  },
  badgeText: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
  chip: {
    backgroundColor: colors.surfaceHigh,
    borderRadius: radius.full,
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 15,
  },
  chipText: { fontSize: 14, lineHeight: 18, color: colors.text },
  seg: { flexDirection: 'row', backgroundColor: veil(), borderRadius: radius.md, padding: 4 },
  segItem: { flex: 1, minHeight: 36, borderRadius: 13, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  segOn: { top: 4, bottom: 4, borderRadius: 13, backgroundColor: colors.border },
  segText: { fontSize: 14, lineHeight: 18, color: colors.muted },
  segTextOn: { color: colors.text, fontWeight: '600' },
  btn: {
    flexDirection: 'row',
    gap: 8,
    borderRadius: radius.full,
    minHeight: 54,
    paddingVertical: 8,
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnSmall: { minHeight: 40, paddingVertical: 4, paddingHorizontal: 16, gap: 6 },
  btnText: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: 12, minHeight: 48 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space[2],
    marginBottom: space[3],
  },
}));
