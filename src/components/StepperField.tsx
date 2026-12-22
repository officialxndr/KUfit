import { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { TextInput } from '@/components/ui/Text';
import { Plus, Minus } from 'lucide-react-native';

import { FsText, IconButton } from '@/components/ui';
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
  big,
  note,
  next,
}: {
  value: number;
  onCommit: (n: number) => void;
  step?: number;
  min?: number;
  max?: number;
  unit?: string;
  /** Decimal places to show and keep. */
  decimals?: number;
  /** The main number on a page: giant, buttons at the edges, `note` underneath. */
  big?: boolean;
  note?: string;
  /** What the buttons go to, when it isn't just one `step` away. */
  next?: (value: number, dir: 1 | -1) => number;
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
  const bump = (d: number) => onCommit(clamp(next ? next(value, d > 0 ? 1 : -1) : value + d));

  if (big) {
    return (
      <View style={{ alignItems: 'center' }}>
        <View style={styles.bigRow}>
          <IconButton icon={Minus} label="Less" size={56} onPress={() => bump(-step)} />
          <View style={styles.bigValue}>
            <TextInput
              value={text}
              onChangeText={setText}
              onEndEditing={commit}
              onBlur={commit}
              onSubmitEditing={commit}
              keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
              selectTextOnFocus
              returnKeyType="done"
              accessibilityLabel={note ?? unit}
              style={[styles.bigInput, { width: Math.max(text.length, 1) * 39 + 12 }]}
            />
            {!!unit && <FsText variant="h2" style={{ color: colors.muted }}>{unit}</FsText>}
          </View>
          <IconButton icon={Plus} label="More" size={56} onPress={() => bump(step)} />
        </View>
        {!!note && <FsText variant="body" style={{ color: colors.muted, textAlign: 'center' }}>{note}</FsText>}
      </View>
    );
  }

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
  bigRow: { flexDirection: 'row', alignItems: 'center', width: '100%' },
  bigValue: { flex: 1, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 4 },
  bigInput: { color: colors.text, fontSize: 68, fontWeight: '300', textAlign: 'center', paddingVertical: 0, paddingHorizontal: 0, flexShrink: 1 },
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
