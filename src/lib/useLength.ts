import { UNIT_LABELS, inchesToCm } from '@/lib/units';
import { useSettingsStore } from '@/stores/settingsStore';

/** Display units for body lengths, which are stored in centimeters. */
export function useLength() {
  const unit = useSettingsStore((s) => s.profile.unitSystem);
  const imperial = unit === 'IMPERIAL';
  return {
    imperial,
    label: UNIT_LABELS[unit].smallLength,
    name: imperial ? 'inches' : 'centimeters',
    to: (cm: number) => (imperial ? cm / 2.54 : cm),
    from: (v: number) => (imperial ? inchesToCm(v) : v),
  };
}
export type Length = ReturnType<typeof useLength>;

/** "+0.4", "–1.1" or "0". */
export const signed = (d: number) => (Math.abs(d) < 0.05 ? '0' : `${d > 0 ? '+' : '–'}${Math.abs(d).toFixed(1)}`);
