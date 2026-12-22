import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View, type KeyboardTypeOptions, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check } from 'lucide-react-native';

import { ModalHeader } from '@/components/ModalHeader';
import { FsText, Row } from '@/components/ui';
import { TextInput } from '@/components/ui/Text';
import { colors, PAGE_PADDING, radius, space, themedStyles, pageGlow, cardGlow } from '@/theme/tokens';

/** Modal page with a header, a scrolling body and an optional pinned bottom action. */
export function FormPage({ title, onClose, right, footer, children, back }: {
  title: string; onClose: () => void; right?: ReactNode; footer?: ReactNode; children: ReactNode; back?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.screen}>
      <ModalHeader title={title} onClose={onClose} right={right} back={back} />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[styles.body, { paddingBottom: footer ? space[6] : insets.bottom + space[8] }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
      {!!footer && <View style={[styles.foot, { paddingBottom: insets.bottom + space[3] }]}>{footer}</View>}
    </View>
  );
}

/** A number in a tile: small label, big figure, unit. Two or three fit side by side. */
export function NumberTile({ label, value, unit, onChangeText, onEndEditing, placeholder = '–', autoFocus, keyboardType = 'decimal-pad', size = 34, style }: {
  label: string;
  value: string;
  unit?: string;
  onChangeText: (t: string) => void;
  onEndEditing?: () => void;
  placeholder?: string;
  autoFocus?: boolean;
  keyboardType?: KeyboardTypeOptions;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.tile, style]}>
      <FsText variant="caption" numberOfLines={1}>{label}</FsText>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          onEndEditing={onEndEditing}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          keyboardType={keyboardType}
          autoFocus={autoFocus}
          accessibilityLabel={label}
          style={[styles.tileInput, { fontSize: size }]}
        />
        {!!unit && <FsText variant="body" style={{ color: colors.muted }}>{unit}</FsText>}
      </View>
    </View>
  );
}

/** One list line with a number to fill in on the right. The hint shows while you're in it. */
export function NumberRow({ label, hint, note, value, placeholder = '–', onChangeText, first, unit, keyboardType = 'decimal-pad' }: {
  label: string; hint?: string; note?: string; value: string; placeholder?: string; onChangeText: (t: string) => void; first?: boolean; unit?: string; keyboardType?: KeyboardTypeOptions;
}) {
  const [on, setOn] = useState(false);
  return (
    <Row
      first={first}
      title={label}
      sub={on && hint ? hint : note}
      right={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <TextInput
            value={value}
            onChangeText={onChangeText}
            onFocus={() => setOn(true)}
            onBlur={() => setOn(false)}
            keyboardType={keyboardType}
            placeholder={placeholder}
            placeholderTextColor={colors.muted}
            accessibilityLabel={label}
            style={[styles.rowInput, on && { borderColor: colors.primary }]}
          />
          {!!unit && <FsText variant="caption" style={{ minWidth: 20 }}>{unit}</FsText>}
        </View>
      }
    />
  );
}

/** Borderless big input for the thing's name. */
export function NameInput({ style, ...rest }: TextInputProps) {
  return <TextInput placeholderTextColor={colors.muted} style={[styles.name, style]} {...rest} />;
}

/** Labelled text box. */
export function TextField({ label, style, ...rest }: TextInputProps & { label?: string }) {
  return (
    <View style={{ gap: 6 }}>
      {!!label && <FsText variant="caption">{label}</FsText>}
      <TextInput
        placeholderTextColor={colors.muted}
        accessibilityLabel={label}
        style={[styles.text, rest.multiline && { minHeight: 96, textAlignVertical: 'top' }, style]}
        {...rest}
      />
    </View>
  );
}

/** Switch in the app's colors on both platforms. */
export function Toggle({ value, onValueChange, label, disabled }: { value: boolean; onValueChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <Switch
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      accessibilityLabel={label}
      trackColor={{ true: colors.primary, false: colors.border }}
      thumbColor={colors.white}
      ios_backgroundColor={colors.border}
      {...({ activeThumbColor: colors.white } as object)}
    />
  );
}

export function SwitchRow({ title, sub, value, onValueChange, first, disabled }: {
  title: string; sub?: string; value: boolean; onValueChange: (v: boolean) => void; first?: boolean; disabled?: boolean;
}) {
  return (
    <View style={[styles.switch, !first && styles.line]}>
      <View style={{ flex: 1 }}>
        <FsText variant="body">{title}</FsText>
        {!!sub && <FsText variant="caption" style={{ marginTop: 1 }}>{sub}</FsText>}
      </View>
      <Toggle value={value} onValueChange={onValueChange} label={title} disabled={disabled} />
    </View>
  );
}

/** One option out of a few, with a check on the chosen one. */
export function ChoiceRow({ title, sub, selected, onPress, first, action }: {
  title: string; sub?: string; selected: boolean; onPress: () => void; first?: boolean; action?: ReactNode;
}) {
  return (
    <View style={[styles.switch, !first && styles.line]}>
      <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: selected }} style={styles.choice}>
        <View style={[styles.radio, selected && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
          {selected && <Check color={colors.onPrimary} size={14} strokeWidth={3.5} />}
        </View>
        <View style={{ flex: 1 }}>
          <FsText variant="body" style={{ fontWeight: selected ? '600' : '400' }}>{title}</FsText>
          {!!sub && <FsText variant="caption" style={{ marginTop: 1 }}>{sub}</FsText>}
        </View>
      </Pressable>
      {action}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, ...pageGlow() },
  body: { paddingHorizontal: PAGE_PADDING, paddingTop: space[2], width: '100%', maxWidth: 720, alignSelf: 'center' },
  foot: { paddingHorizontal: PAGE_PADDING, paddingTop: space[2], width: '100%', maxWidth: 720, alignSelf: 'center' },
  tile: { flex: 1, backgroundColor: colors.surface, ...cardGlow(), borderRadius: radius.lg, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 8 },
  tileInput: { flex: 1, minWidth: 0, color: colors.text, paddingVertical: 2, paddingHorizontal: 0 },
  rowInput: {
    width: 104, height: 48, textAlign: 'center', fontSize: 22, color: colors.text,
    backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.surface, paddingVertical: 0,
  },
  name: { color: colors.text, fontSize: 34, paddingVertical: space[2], paddingHorizontal: 0 },
  text: { backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 13, color: colors.text, fontSize: 16 },
  switch: { flexDirection: 'row', alignItems: 'center', gap: space[4], paddingVertical: 12, minHeight: 52 },
  choice: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[3] },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
}));
