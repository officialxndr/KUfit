import { View, Pressable, StyleSheet } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { Plus } from 'lucide-react-native';

import { Text } from '@/components/ui/Text';
import { useLayout } from '@/lib/useLayout';
import { useMotion } from '@/lib/useMotion';
import { type } from '@/theme/text';
import { colors, radius, space, themedStyles, tint, washAcross } from '@/theme/tokens';

export interface Block {
  key: string;
  label: string;
  /** Sets the width. */
  value: number;
  /** Shown instead of the rounded value. */
  display?: string;
  /** The open slot: accent wash with a "+". */
  open?: boolean;
}

/**
 * The day as one bar: each meal is a block as wide as its share, and what is left to eat is the
 * tinted block with a "+". Zero-value blocks are left out (nothing eaten = nothing drawn).
 */
export function Blocks({ blocks, onPress, height = 66 }: { blocks: Block[]; onPress?: (key: string) => void; height?: number }) {
  const { animate } = useMotion();
  const { width } = useLayout();
  const shown = blocks.filter((b) => b.value > 0 || b.open);
  const total = shown.reduce((s, b) => s + Math.max(b.value, 0), 0) || 1;
  const shades = [
    [colors.block1, colors.onBlock1], [colors.block2, colors.onBlock2],
    [colors.block3, colors.onBlock3], [colors.block2, colors.onBlock2],
  ];
  let filled = 0;
  return (
    <View style={[styles.row, { height }]}>
      {shown.map((b, i) => {
        const [bg, fg] = b.open ? [tint(0.2), colors.primary] : shades[filled++ % shades.length];
        // Every block stays wide enough to read its label and to tap.
        const grow = Math.max(b.value / total, 0.001);
        return (
          <Animated.View
            key={b.key}
            layout={animate ? LinearTransition.duration(260) : undefined}
            style={[
              { flexGrow: grow, flexBasis: 0, minWidth: Math.min(68, Math.min(345, width - 24) / shown.length - 3), backgroundColor: bg, overflow: 'hidden' },
              b.open ? washAcross(0.16, 0) : washAcross(0, 0.2),
              i === 0 && styles.first, i === shown.length - 1 && styles.last, i > 0 && i < shown.length - 1 && { borderRadius: 6 },
            ]}
          >
            <Pressable
              style={styles.block}
              onPress={onPress ? () => onPress(b.key) : undefined}
              accessibilityRole="button"
              accessibilityLabel={`${b.label}, ${b.display ?? Math.round(b.value)}`}
            >
              <Text numberOfLines={1} style={[type.cardTitle, { color: fg }]}>{b.display ?? Math.round(b.value).toLocaleString()}</Text>
              <Text numberOfLines={1} style={[type.nav, { fontSize: 11.5, color: fg }]}>{b.label}</Text>
              {b.open && <Plus color={fg} size={18} style={styles.plus} />}
            </Pressable>
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  row: { flexDirection: 'row', gap: 3, marginHorizontal: -8, marginBottom: space[4] },
  first: { borderRadius: 6, borderTopLeftRadius: radius.md, borderBottomLeftRadius: radius.md },
  last: { borderTopRightRadius: radius.md, borderBottomRightRadius: radius.md, borderTopLeftRadius: 6, borderBottomLeftRadius: 6 },
  block: { flex: 1, paddingHorizontal: 6, justifyContent: 'center' },
  plus: { position: 'absolute', right: 8, top: 10 },
}));
