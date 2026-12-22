import { expect, test } from '@jest/globals';
// @ts-expect-error React Native ships no types for this internal file
import processBackgroundImage from 'react-native/Libraries/StyleSheet/processBackgroundImage';
import { accentFade, applyTheme, cardGlow, hueBar, hueSquare, pageGlow, washAcross } from '@/theme/tokens';

/** React Native drops a gradient it can't read without a word, so check that it reads ours. */
test.each(['charcoal', 'light'])('the native side understands every gradient (%s)', (preset: string) => {
  applyTheme(preset, 'blue');
  const all = { page: pageGlow(), card: cardGlow(), wash: washAcross(0, 0.2), down: accentFade('down'), across: accentFade('across') };
  for (const [name, style] of Object.entries(all)) {
    const css = (style as { experimental_backgroundImage: string }).experimental_backgroundImage;
    const [g] = processBackgroundImage(css) as { type: string; colorStops: { color: unknown }[] }[];
    expect([name, g?.type]).toEqual([name, name === 'page' ? 'radial-gradient' : 'linear-gradient']);
    expect(g.colorStops.length).toBeGreaterThan(1);
    expect(g.colorStops.every((s) => s.color != null)).toBe(true);
  }
});

test('the native side understands the color picker', () => {
  const read = (style: object) => processBackgroundImage((style as { experimental_backgroundImage: string }).experimental_backgroundImage) as { colorStops: { color: unknown }[] }[];
  expect(read(hueBar())[0].colorStops).toHaveLength(7);
  expect(read(hueBar(135))[0].colorStops.every((s) => s.color != null)).toBe(true);
  expect(read(hueSquare()).map((g) => g.colorStops.length)).toEqual([2, 2]);
});
