import {
  Text as RNText, TextInput as RNTextInput, StyleSheet,
  type TextProps, type TextInputProps, type TextStyle, type StyleProp,
} from 'react-native';
import type { Ref } from 'react';

/**
 * The app's `Text` and `TextInput`. Import these, never React Native's own, so every piece of
 * text is set in Fredoka. Each weight is its own font file and Android can't pick one from
 * `fontWeight`, so the weight is resolved here and stripped from the style:
 *   - 26pt and up: Light (the look the design is built on)
 *   - weight 600+: Medium
 *   - everything else: Regular
 */
export const FONTS = {
  light: 'Fredoka_300Light',
  regular: 'Fredoka_400Regular',
  medium: 'Fredoka_500Medium',
} as const;

const HEAVY = new Set(['600', '700', '800', '900', 'bold']);

export function fontFor(size = 14, weight?: TextStyle['fontWeight']): string {
  if (size >= 26) return FONTS.light;
  return HEAVY.has(String(weight)) ? FONTS.medium : FONTS.regular;
}

function resolve(style: StyleProp<TextStyle>): TextStyle {
  const { fontWeight, ...rest } = StyleSheet.flatten(style) ?? {};
  // Nested <Text> without a size inherits from its parent; only set a family when we know better.
  return { ...rest, fontFamily: rest.fontFamily ?? fontFor(rest.fontSize, fontWeight) };
}

/** Big display type already fills its space, so it grows less with the system text size. */
const maxScale = (size = 14) => (size >= 40 ? 1.1 : size >= 26 ? 1.2 : 1.6);

export function Text({ style, ...rest }: TextProps & { ref?: Ref<RNText> }) {
  const s = resolve(style);
  return <RNText maxFontSizeMultiplier={maxScale(s.fontSize)} {...rest} style={[base.text, s]} />;
}

export function TextInput({ style, ...rest }: TextInputProps & { ref?: Ref<RNTextInput> }) {
  const s = resolve(style);
  return <RNTextInput maxFontSizeMultiplier={maxScale(s.fontSize)} {...rest} style={[base.text, s]} />;
}
export type TextInput = RNTextInput;
export type Text = RNText;

const base = StyleSheet.create({ text: { includeFontPadding: false } });
