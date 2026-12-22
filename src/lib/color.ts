/** Hue 0-360, saturation and brightness 0-1: the way the color picker thinks. */
export interface Hsv { h: number; s: number; v: number }

export const HEX_RE = /^#?[0-9a-f]{6}$/i;

const parts = (hex: string) => [0, 2, 4].map((i) => parseInt(hex.replace('#', '').slice(i, i + 2), 16) / 255);

export function hsvToHex({ h, s, v }: Hsv): string {
  return '#' + [5, 3, 1].map((n) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1)))).toString(16).padStart(2, '0');
  }).join('');
}

/** Grays have no hue of their own, so they keep `hue` and the picker's slider stays where it was. */
export function hexToHsv(hex: string, hue = 0): Hsv {
  const [r, g, b] = parts(hex);
  const v = Math.max(r, g, b), d = v - Math.min(r, g, b);
  const h = !d ? hue : 60 * (v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4);
  return { h, s: v ? d / v : 0, v };
}

const luminance = (hex: string) => {
  const [r, g, b] = parts(hex).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** How far apart two colors are, 1 (the same) to 21 (black on white). Shapes need about 3 to be seen. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
