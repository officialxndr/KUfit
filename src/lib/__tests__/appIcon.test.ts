import { expect, test } from '@jest/globals';
import app from '../../../app.json';
import { iconPreset } from '@/lib/appIcon';
import { ACCENT_PRESETS } from '@/theme/tokens';

test('a color of your own gets the closest ready-made icon', () => {
  expect(['#ff7a59', '#ffd000', '#00aa55', '#ff0040', '#808080', 'violet'].map(iconPreset)).toEqual(['rose', 'amber', 'emerald', 'rose', 'blue', 'violet']);
});

test('every ready-made color has an icon in the build', () => {
  const plugin = app.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-alternate-app-icons') as [string, { ios: string }[]];
  expect(plugin[1].map((i) => i.ios.replace(/.*accent-|\.png/g, '')).sort()).toEqual(ACCENT_PRESETS.map((a) => a.key).sort());
});
