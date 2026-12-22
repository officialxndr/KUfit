import { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { TextInput } from '@/components/ui/Text';
import { Plus, Minus } from 'lucide-react-native';

import { FsText } from '@/components/ui';
import { colors, radius, space, themedStyles } from '@/theme/tokens';

/**
 * A number control with −/+ buttons and a **tappable, editable value** so the
 * user can type directly instead of stepping. Commits on blur / submit; the
 * buttons commit immediately. `value` is the source of truth (controlled).
 */
export function StepperField({
  value,
  onCommit,
  step = 1,
  min = 0,
  max = 100000,
  unit,
  decimals = 0,
}: {
  value: number;
  onCommit: (n: number) => void;
  step?: number;
  min?: number;
  max?: number;
  unit?: string;
  /** Decimal places to show and keep. */
  decimals?: number;
}) {
  const shown = String(Number(value.toFixed(decimals)));
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);

  const clamp = (n: number) => Number(Math.min(Math.max(n, min), max).toFixed(decimals));
  const commit = () => {
    if (text === shown) return; // just looking
    const n = Number(text.replace(',', '.'));
    if (text.trim() === '' || !Number.isFinite(n)) return setText(shown);
    onCommit(clamp(n));
    setText(String(clamp(n)));
  };
  const bump = (d: number) => onCommit(clamp(value + d));

  return (
    <View style={styles.row}>
      <Pressable style={styles.btn} onPress={() => bump(-step)} hitSlop={6} accessibilityRole="button" accessibilityLabel="Less">
        <Minus color={colors.text} size={16} />
      </Pressable>
      <View style={styles.valueWrap}>
        <TextInput
          value={text}
          onChangeText={setText}
          onEndEditing={commit}
          onBlur={commit}
          onSubmitEditing={commit}
          keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
          selectTextOnFocus
          returnKeyType="done"
          style={styles.input}
        />
        {unit ? <FsText variant="caption" style={{ marginLeft: 4 }}>{unit}</FsText> : null}
      </View>
      <Pressable style={styles.btn} onPress={() => bump(step)} hitSlop={6} accessibilityRole="button" accessibilityLabel="More">
        <Plus color={colors.text} size={16} />
      </Pressable>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  btn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  valueWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceHigh,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    minWidth: 76,
    height: 38,
  },
  input: {
    color: colors.text,
    fontSize: 17,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    width: 52,
    paddingVertical: 0,
  },
}));
