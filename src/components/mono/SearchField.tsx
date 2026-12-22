import type { ReactNode } from 'react';
import { View, StyleSheet, Pressable, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { Search, X } from 'lucide-react-native';

import { TextInput } from '@/components/ui/Text';
import { colors, radius, themedStyles } from '@/theme/tokens';

/** The pill search box used everywhere, with a clear button once there's text. */
export function SearchField({ value, onChangeText, placeholder, right, style, ...rest }: {
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
  right?: ReactNode;
  style?: StyleProp<ViewStyle>;
} & Omit<TextInputProps, 'style' | 'value' | 'onChangeText'>) {
  return (
    <View style={[styles.box, style]}>
      <Search color={colors.muted} size={18} />
      <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={colors.muted} style={styles.input} autoCorrect={false} accessibilityLabel={placeholder} {...rest} />
      {!!value && <Pressable onPress={() => onChangeText('')} hitSlop={12} accessibilityRole="button" accessibilityLabel="Clear"><X color={colors.muted} size={18} /></Pressable>}
      {right}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderRadius: radius.full, backgroundColor: colors.surface, paddingHorizontal: 17 },
  input: { flex: 1, minWidth: 0, color: colors.text, paddingVertical: 11, fontSize: 16 },
}));
