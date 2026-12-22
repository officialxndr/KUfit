/**
 * Hale app-icon generator: an H that is also a loaded barbell. White uprights, plates and bar in the
 * accent color, on the app's near-black page with the accent glowing in from the top right.
 *
 *   node scripts/generate-icon.mjs
 *
 * assets/images/icon.png            1024  the icon (blue, the default accent)
 * assets/images/android-icon-*.png  1024  adaptive icon layers: mark, background, one-color mark
 * assets/images/splash-icon.png      512  mark only, transparent (shown on #0a0a0b)
 * assets/images/favicon.png          196  the icon (web)
 * assets/icons/accent-<key>.png     1024  the icon per accent, for "Match the app icon"
 */
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ASSETS = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets');

// Mirrors ACCENT_PRESETS in src/theme/tokens.ts. A new one also needs an entry in app.json
// (expo-alternate-app-icons) and in src/lib/appIcon.ts.
const ACCENTS = {
  blue: '#5b95ff', indigo: '#6366f1', violet: '#8b5cf6', sky: '#0ea5e9', emerald: '#10b981', amber: '#f59e0b', rose: '#f43f5e',
};

const mix = (hex, to, amount) => '#' + [1, 3, 5].map((i) => {
  const c = parseInt(hex.slice(i, i + 2), 16);
  return Math.round(c + (to - c) * amount).toString(16).padStart(2, '0');
}).join('');

const defs = (accent) => `<defs>
  <radialGradient id="glow" cx=".78" cy="0" r="1.05">
    <stop offset="0" stop-color="${accent}" stop-opacity=".5"/><stop offset=".5" stop-color="${accent}" stop-opacity=".13"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="plate" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(accent, 255, 0.28)}"/><stop offset="1" stop-color="${mix(accent, 0, 0.12)}"/></linearGradient>
  <linearGradient id="upright" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d9deea"/></linearGradient>
</defs>`;
const back = '<rect width="1024" height="1024" fill="#0a0a0b"/><rect width="1024" height="1024" fill="url(#glow)"/>';

/** The mark on a 1024 canvas, centered on 512,512. `one` draws it in a single color. */
function mark(scale = 1, one) {
  const upright = one ?? 'url(#upright)', plate = one ?? 'url(#plate)';
  const rect = (x, y, w, h, r, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
  return `<g transform="translate(512,512) scale(${scale}) translate(-512,-512)">
    ${rect(418, 460, 188, 104, 0, plate)}
    ${rect(274, 220, 158, 584, 79, upright)}${rect(592, 220, 158, 584, 79, upright)}
    ${rect(158, 344, 88, 336, 44, plate)}${rect(778, 344, 88, 336, 44, plate)}
  </g>`;
}

const svg = (accent, body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${defs(accent)}${body}</svg>`);
const { blue } = ACCENTS;
const icon = (accent) => svg(accent, back + mark());

const jobs = [
  [icon(blue), 'images/icon.png', 1024, true],
  [svg(blue, mark(0.76)), 'images/android-icon-foreground.png', 1024],
  [svg(blue, back), 'images/android-icon-background.png', 1024, true],
  [svg(blue, mark(0.76, '#ffffff')), 'images/android-icon-monochrome.png', 1024],
  [svg(blue, mark()), 'images/splash-icon.png', 512],
  [icon(blue), 'images/favicon.png', 196, true],
  ...Object.entries(ACCENTS).map(([key, accent]) => [icon(accent), `icons/accent-${key}.png`, 1024, true]),
];
await Promise.all(jobs.map(async ([source, file, size, opaque]) => {
  const image = sharp(source).resize(size, size);
  // Apple refuses icons with transparency.
  await (opaque ? image.removeAlpha() : image).png().toFile(join(ASSETS, file));
  console.log(`${file} (${size}px)`);
}));
