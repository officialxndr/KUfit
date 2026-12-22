/**
 * FitSelf design tokens — ported from the FitSelf Design System
 * (colors_and_type.css). Dark-first; one accent; flat aesthetic.
 *
 * **Theming:** `colors` / `tintBg` / `shadow` are *mutable* and get rebuilt in
 * place by `applyTheme()` (a chosen surface **preset** + an **accent**). Styles
 * must be wrapped in `themedStyles(() => StyleSheet.create({…}))` so they
 * transparently recompute when the theme changes (the returned object is a Proxy
 * that re-runs the factory after a theme bump — existing `styles.x` access is
 * unchanged). Inline `colors.x` reads stay correct because the shell remounts on
 * a theme change (see `themeStore`). The chosen theme is persisted to SQLite and
 * re-applied synchronously at module load, so the very first paint is themed.
 */
import { openDatabaseSync } from 'expo-sqlite';
import { Platform, type ViewStyle } from 'react-native';

export interface ThemeColors {
  bg: string;
  surface: string;
  surfaceHigh: string;
  border: string;
  text: string;
  muted: string;
  primary: string;
  primaryHover: string;
  success: string;
  warning: string;
  danger: string;
  macroProtein: string;
  macroCarbs: string;
  macroFat: string;
  ringTrack: string;
  white: string;
  /** Readable text/icon color on top of `primary`. */
  onPrimary: string;
  /** Meal/stack blocks, loudest to quietest, with the text color that sits on each. */
  block1: string; onBlock1: string;
  block2: string; onBlock2: string;
  block3: string; onBlock3: string;
}

/** Surface palettes (everything except the accent, which is layered on top). */
type Surface = Omit<ThemeColors, 'primary' | 'primaryHover' | 'macroProtein' | 'success' | 'onPrimary'>;

export interface SurfacePreset { key: string; label: string; dark: boolean; surface: Surface; }

const STATUS = { warning: '#ffc53d', danger: '#ff6b7a', white: '#ffffff' };
const DARK_BLOCKS = {
  macroCarbs: '#f6f6f7', macroFat: '#a0a0a8',
  block1: '#f6f6f7', onBlock1: '#0a0a0b', block2: '#b9b9c0', onBlock2: '#0a0a0b', block3: '#5f5f67', onBlock3: '#f6f6f7',
};
const LIGHT_BLOCKS = {
  macroCarbs: '#101012', macroFat: '#77777f',
  block1: '#101012', onBlock1: '#ffffff', block2: '#5f5f67', onBlock2: '#ffffff', block3: '#c4c4cb', onBlock3: '#101012',
};

export const SURFACE_PRESETS: Record<string, SurfacePreset> = {
  // The default "Mono" look. Keeps the original key so saved choices still resolve.
  charcoal: {
    key: 'charcoal', label: 'Mono', dark: true,
    surface: { bg: '#0a0a0b', surface: '#161618', surfaceHigh: '#242428', border: '#2a2a2e', text: '#f6f6f7', muted: '#a0a0a8', ringTrack: '#2a2a2e', ...STATUS, ...DARK_BLOCKS },
  },
  slate: {
    key: 'slate', label: 'Slate', dark: true,
    surface: { bg: '#0b0f14', surface: '#141b24', surfaceHigh: '#1f2935', border: '#283340', text: '#f1f5f9', muted: '#98a4b1', ringTrack: '#283340', ...STATUS, ...DARK_BLOCKS },
  },
  mocha: {
    key: 'mocha', label: 'Mocha', dark: true,
    surface: { bg: '#0f0b0a', surface: '#1c1614', surfaceHigh: '#2a211e', border: '#342825', text: '#f7f1ee', muted: '#b39c93', ringTrack: '#342825', ...STATUS, ...DARK_BLOCKS },
  },
  light: {
    key: 'light', label: 'Light', dark: false,
    surface: { bg: '#f4f4f6', surface: '#ffffff', surfaceHigh: '#e8e8ed', border: '#dcdce2', text: '#101012', muted: '#64646c', ringTrack: '#e0e0e6', ...STATUS, warning: '#a86400', danger: '#d1293d', ...LIGHT_BLOCKS },
  },
};

export interface AccentPreset { key: string; label: string; hex: string; hover: string; }
export const ACCENT_PRESETS: AccentPreset[] = [
  { key: 'blue', label: 'Blue', hex: '#5b95ff', hover: '#86b1ff' },
  { key: 'indigo', label: 'Indigo', hex: '#6366f1', hover: '#818cf8' },
  { key: 'violet', label: 'Violet', hex: '#8b5cf6', hover: '#a78bfa' },
  { key: 'sky', label: 'Sky', hex: '#0ea5e9', hover: '#38bdf8' },
  { key: 'emerald', label: 'Emerald', hex: '#10b981', hover: '#34d399' },
  { key: 'amber', label: 'Amber', hex: '#f59e0b', hover: '#fbbf24' },
  { key: 'rose', label: 'Rose', hex: '#f43f5e', hover: '#fb7185' },
];

const DEFAULT_PRESET = 'charcoal';
const DEFAULT_ACCENT = 'blue';

// ── hex helpers ───────────────────────────────────────────────────────────────
function clamp(n: number) { return Math.max(0, Math.min(255, Math.round(n))); }
function parseHex(hex: string): [number, number, number] {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function rgba(hex: string, a: number) { const [r, g, b] = parseHex(hex); return `rgba(${r},${g},${b},${a})`; }
/** Black or white, whichever reads better on `hex`. */
export function readableOn(hex: string) {
  const [r, g, b] = parseHex(hex).map((c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#0a0a0b' : '#ffffff';
}
function lighten(hex: string, amt: number) {
  const [r, g, b] = parseHex(hex);
  const toHex = (n: number) => clamp(n).toString(16).padStart(2, '0');
  return `#${toHex(r + (255 - r) * amt)}${toHex(g + (255 - g) * amt)}${toHex(b + (255 - b) * amt)}`;
}

/** Resolve an accent (a preset key OR a custom `#rrggbb`) to its primary/hover. */
function resolveAccent(accent: string): { primary: string; primaryHover: string } {
  const preset = ACCENT_PRESETS.find((a) => a.key === accent);
  if (preset) return { primary: preset.hex, primaryHover: preset.hover };
  const hex = /^#?[0-9a-fA-F]{6}$/.test(accent) ? (accent.startsWith('#') ? accent : `#${accent}`) : ACCENT_PRESETS[0].hex;
  return { primary: hex, primaryHover: lighten(hex, 0.25) };
}

function buildColors(presetKey: string, accent: string): ThemeColors {
  const p = (SURFACE_PRESETS[presetKey] ?? SURFACE_PRESETS[DEFAULT_PRESET]).surface;
  const { primary, primaryHover } = resolveAccent(accent);
  // One accent does all the talking: "good" is the accent too, not a separate green.
  return { ...p, primary, primaryHover, macroProtein: primary, success: primary, onPrimary: readableOn(primary) };
}

// ── persistence (synchronous, so the first paint is already themed) ───────────
function readSavedTheme(): { preset: string; accent: string } {
  try {
    const db = openDatabaseSync('fitself.db');
    const row = db.getFirstSync("SELECT value FROM app_meta WHERE key = 'theme'") as { value?: string } | null;
    if (row?.value) { const v = JSON.parse(row.value); if (v?.preset && v?.accent) return v; }
  } catch { /* table not created yet (first launch) → defaults */ }
  return { preset: DEFAULT_PRESET, accent: DEFAULT_ACCENT };
}
export function saveThemeToDisk(preset: string, accent: string) {
  try {
    const db = openDatabaseSync('fitself.db');
    db.runSync("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('theme', ?)", [JSON.stringify({ preset, accent })]);
  } catch { /* ignore */ }
}

const saved = readSavedTheme();

/** ACTIVE theme — mutated in place by `applyTheme`. Never reassign the binding. */
export const colors: ThemeColors = buildColors(saved.preset, saved.accent);

/** Tinted status-badge backgrounds (10% wash). Rebuilt with the theme. */
export const tintBg = {
  success: rgba(colors.success, 0.1),
  warning: rgba(colors.warning, 0.1),
  danger: rgba(colors.danger, 0.1),
  primary: rgba(colors.primary, 0.1),
};

/** A wash of the accent at the given strength. Call it inside `themedStyles`/render, never at module level. */
export const tint = (alpha: number) => rgba(colors.primary, alpha);

// ── gradients ─────────────────────────────────────────────────────────────────
// Drawn by React Native itself (no library). Spread them into a style next to a plain
// `backgroundColor`, which stays as the fallback. Same rule as `tint`: inside `themedStyles`/render only.
const image = (css: string): ViewStyle =>
  (Platform.OS === 'web' ? { backgroundImage: css } : { experimental_backgroundImage: css }) as ViewStyle;
const isDark = () => (SURFACE_PRESETS[saved.preset] ?? SURFACE_PRESETS[DEFAULT_PRESET]).dark;

/** The accent (or another color, to try it out) shining in from the top right corner of a page. */
export const pageGlow = (hex = colors.primary) => {
  const [near, mid] = isDark() ? [0.42, 0.14] : [0.2, 0.07];
  return image(`radial-gradient(110% 46% at 82% 0%, ${rgba(hex, near)} 0%, ${rgba(hex, mid)} 48%, ${rgba(hex, 0)} 100%)`);
};
/** The color picker: every hue in a row, and the white and black laid over the hue in its square. */
export const hueBar = (turn = 90) => image(`linear-gradient(${turn}deg, #ff0000 0%, #ffff00 16.67%, #00ff00 33.33%, #00ffff 50%, #0000ff 66.67%, #ff00ff 83.33%, #ff0000 100%)`);
export const hueSquare = () => image('linear-gradient(0deg, rgba(0,0,0,1) 0%, rgba(0,0,0,0) 100%), linear-gradient(90deg, rgba(255,255,255,1) 0%, rgba(255,255,255,0) 100%)');
/** Fill for small controls that sit on the page itself: `surface`, but the glow shows through. */
export const veil = () => (isDark() ? 'rgba(255,255,255,0.07)' : colors.surface);
/** A card catching some of that light on its top right edge. */
export const cardGlow = () => image(`linear-gradient(200deg, ${tint(isDark() ? 0.15 : 0.08)} 0%, ${tint(0)} 62%)`);
/** A wash of accent across a block, left to right. */
export const washAcross = (from: number, to: number) => image(`linear-gradient(90deg, ${tint(from)} 0%, ${tint(to)} 100%)`);
/** Solid accent, light to deep. `down` for upright bars, `across` for progress lines. */
export const accentFade = (dir: 'down' | 'across') => {
  const deep = `rgba(${parseHex(colors.primary).map((c) => Math.round(c * 0.66)).join(',')},1)`;
  return image(dir === 'down' ? `linear-gradient(180deg, ${colors.primaryHover} 0%, ${deep} 100%)` : `linear-gradient(90deg, ${deep} 0%, ${colors.primaryHover} 100%)`);
};

export const radius = {
  sm: 12, // chips, small tiles
  md: 16, // inputs, inner tiles
  lg: 24, // cards, sheets
  xl: 32, // bottom sheets / modal top corners
  full: 9999, // pills, FAB, badges
} as const;

/** 4px spacing scale (Tailwind-derived). */
export const space = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
} as const;

export const shadow = {
  pop: {
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 25,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  fab: {
    shadowColor: colors.primary,
    shadowOpacity: 0.3,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
};

export const PAGE_PADDING = 20;

// ── runtime theming ───────────────────────────────────────────────────────────
let themeVersion = 0;
export const getActiveTheme = () => ({ preset: saved.preset, accent: saved.accent });

/** Rebuild `colors`/`tintBg`/`shadow` in place and bump the style version. */
export function applyTheme(presetKey: string, accent: string) {
  Object.assign(colors, buildColors(presetKey, accent));
  Object.assign(tintBg, {
    success: rgba(colors.success, 0.1),
    warning: rgba(colors.warning, 0.1),
    danger: rgba(colors.danger, 0.1),
    primary: rgba(colors.primary, 0.1),
  });
  shadow.fab.shadowColor = colors.primary;
  saved.preset = presetKey;
  saved.accent = accent;
  themeVersion++;
}

/**
 * Wrap a `StyleSheet.create(...)` factory so the resulting styles recompute
 * after a theme change. Returns a Proxy with the same shape — `styles.x` works
 * unchanged. The factory re-runs lazily the first time a style is read after a
 * `themeVersion` bump.
 */
export function themedStyles<T extends Record<string, unknown>>(factory: () => T): T {
  let cached: T | null = null;
  let builtAt = -1;
  return new Proxy({} as T, {
    get(_t, prop: string) {
      if (cached === null || builtAt !== themeVersion) { cached = factory(); builtAt = themeVersion; }
      return (cached as Record<string, unknown>)[prop];
    },
  });
}
