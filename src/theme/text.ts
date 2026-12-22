import { StyleSheet, TextStyle } from 'react-native';
import { colors, themedStyles } from './tokens';

/**
 * Semantic type scale ported from the design system (.fs-* classes).
 * Use as: <Text style={type.h1}>…</Text>. The family (Fredoka) and its
 * weight are resolved from size + `fontWeight` by `components/ui/Text` — big text is Light,
 * body is Regular, emphasis (600+) is Medium. Never set `fontFamily` by hand.
 *
 * Wrapped in `themedStyles` so the text/muted colors **rebuild on theme change**
 * — otherwise the colors captured at module load (e.g. dark theme's near-white
 * text) would stick, making text invisible after switching to a light theme.
 */
export const type = themedStyles(() => StyleSheet.create({
  /** The one huge number at the top of a screen. */
  hero: { fontSize: 88, lineHeight: 92, letterSpacing: -2.5, color: colors.text },
  display: { fontSize: 44, lineHeight: 50, letterSpacing: -0.8, color: colors.text },
  stat: { fontSize: 26, lineHeight: 32, letterSpacing: -0.3, color: colors.text },
  h1: { fontSize: 24, lineHeight: 30, fontWeight: '400', color: colors.text },
  h2: { fontSize: 20, lineHeight: 26, fontWeight: '400', color: colors.text },
  cardTitle: { fontSize: 18, lineHeight: 24, fontWeight: '400', color: colors.text },
  body: { fontSize: 15, lineHeight: 21, fontWeight: '400', color: colors.text },
  bodyMedium: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: colors.text },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400', color: colors.muted },
  nav: { fontSize: 12, lineHeight: 15, fontWeight: '400' },
  /** Small label above a value. Sentence case: the old shouting caps are gone. */
  overline: { fontSize: 13, lineHeight: 18, fontWeight: '400', color: colors.muted },
} as Record<string, TextStyle>));
