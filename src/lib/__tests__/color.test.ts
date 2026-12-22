import { expect, test } from '@jest/globals';
import { contrast, hexToHsv, hsvToHex } from '@/lib/color';

test('colors survive the trip to the picker and back', () => {
  for (const hex of ['#ff7a59', '#5b95ff', '#000000', '#ffffff', '#808080', '#00ff00', '#0000ff', '#ff00ff', '#123456']) expect(hsvToHex(hexToHsv(hex))).toBe(hex);
});

test('the corners of the square are white, the full color and black', () => {
  expect([hsvToHex({ h: 240, s: 0, v: 1 }), hsvToHex({ h: 240, s: 1, v: 1 }), hsvToHex({ h: 240, s: 1, v: 0 })]).toEqual(['#ffffff', '#0000ff', '#000000']);
  expect(hsvToHex({ h: 360, s: 1, v: 1 })).toBe('#ff0000');
});

test('a gray keeps the hue it came from', () => {
  expect(hexToHsv('808080', 200).h).toBe(200);
});

test('contrast', () => {
  expect(contrast('#000000', '#ffffff')).toBeCloseTo(21);
  expect(contrast('#0a0a0b', '#1a1040')).toBeLessThan(3);
});
