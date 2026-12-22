import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

import { HEX_RE, hexToHsv } from '@/lib/color';
import { ACCENT_PRESETS } from '@/theme/tokens';

/**
 * Switches the iOS app icon to match the chosen **accent** (Settings → Appearance). Each preset
 * accent has a pre-generated icon (its color on the plates and the glow, `scripts/generate-icon.mjs`,
 * registered as an alternate icon by the `expo-alternate-app-icons` config plugin). Blue is the
 * default icon (`null`). A custom color gets the preset icon closest to it.
 *
 * Switching goes through our own native module (`HaleLiveActivity.setAppIcon`), which uses the private
 * `_setAlternateIconName:` to **skip iOS's "you changed the icon" alert** — Apple's public API always
 * shows it. We read the current icon first and only switch when it actually differs. No-op off iOS.
 */
const Native = requireOptionalNativeModule<{
  getAppIcon(): string | null;
  setAppIcon(name: string | null): void;
}>('HaleLiveActivity');

// Preset accent key → alternate icon name (PascalCase, matching the app.json plugin config).
const ACCENT_ICON: Record<string, string> = {
  indigo: 'Indigo',
  violet: 'Violet',
  sky: 'Sky',
  emerald: 'Emerald',
  amber: 'Amber',
  rose: 'Rose',
};

/** The preset whose icon suits this accent. iPhones can only switch between icons that ship with the app. */
export function iconPreset(accent: string): string {
  if (!HEX_RE.test(accent)) return accent;
  const { h, s, v } = hexToHsv(accent);
  if (s < 0.15 || v < 0.15) return 'blue'; // grays have no color to match
  const away = (hex: string) => { const d = Math.abs(hexToHsv(hex).h - h); return Math.min(d, 360 - d); };
  return ACCENT_PRESETS.reduce((a, b) => (away(b.hex) < away(a.hex) ? b : a)).key;
}

const iconFor = (accent: string): string | null => ACCENT_ICON[iconPreset(accent)] ?? null;
/** The icon in use. "Blue" was its own icon before blue became the default; they look the same. */
const current = (): string | null => { const name = Native?.getAppIcon() ?? null; return name === 'Blue' ? null : name; };

export function applyAccentIcon(accent: string): void {
  if (Platform.OS !== 'ios' || !Native) return;
  const target = iconFor(accent);
  try {
    if (current() === target) return;
    Native.setAppIcon(target);
  } catch {
    /* best-effort — never let an icon swap break theme changes */
  }
}

/** Whether the app icon already matches the given accent (so the "Match icon" button can reflect state). */
export function iconMatchesAccent(accent: string): boolean {
  if (Platform.OS !== 'ios' || !Native) return false;
  try {
    return current() === iconFor(accent);
  } catch {
    return false;
  }
}
