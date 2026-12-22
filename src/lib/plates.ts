import type { UnitSystem } from '@/types';

/**
 * Plate loading, warm-up sets and the "ready for more?" check. Pure math in *display* units
 * (lbs or kg), because plates come in those sizes.
 */
export const PLATES: Record<UnitSystem, number[]> = {
  IMPERIAL: [45, 35, 25, 10, 5, 2.5],
  METRIC: [25, 20, 15, 10, 5, 2.5, 1.25],
};
export const BARS: Record<UnitSystem, number[]> = { IMPERIAL: [45, 35, 25, 15], METRIC: [20, 15, 10, 7.5] };

export interface PlateLoad {
  /** Plates for ONE side, heaviest first. */
  perSide: number[];
  /** What the bar weighs with those plates on. */
  total: number;
  /** Target minus `total`: what the available plates can't make. */
  short: number;
}

/** Plates per side to reach `target` on a `bar`, never going over. */
export function platesFor(target: number, bar: number, system: UnitSystem): PlateLoad {
  let side = Math.max(0, (target - bar) / 2);
  const perSide: number[] = [];
  for (const p of PLATES[system]) while (side >= p - 1e-6) { perSide.push(p); side -= p; }
  const total = bar + perSide.reduce((a, b) => a + b, 0) * 2;
  return { perSide, total, short: Math.max(0, Math.round((target - total) * 100) / 100) };
}

export interface WarmupSet { weight: number; reps: number }

/**
 * Warm-up sets up to a working weight: the empty bar, then about 50%, 70% and 85%. Rounded to
 * loadable jumps. Steps that round to the same weight, or to the working weight, are dropped, so
 * a light day gets fewer sets. `bar` = 0 for dumbbells and machines (no empty-bar set).
 */
export function warmupSets(working: number, bar: number, system: UnitSystem): WarmupSet[] {
  const jump = system === 'IMPERIAL' ? 5 : 2.5;
  const out: WarmupSet[] = [];
  if (bar > 0 && working > bar) out.push({ weight: bar, reps: 10 });
  for (const [pct, reps] of [[0.5, 6], [0.7, 4], [0.85, 2]] as const) {
    const w = Math.round((working * pct) / jump) * jump;
    const prev = out[out.length - 1]?.weight ?? 0;
    if (w > prev && w >= bar && w < working && w > 0) out.push({ weight: w, reps });
  }
  return out;
}

/**
 * Suggest a small jump only when last time earned it: at least two sets, all at the same weight,
 * and every one reached `goalReps`. Returns the new weight in display units, or null.
 */
export function nextWeight(
  last: { weight: number; reps: number }[],
  goalReps: number,
  system: UnitSystem,
  lowerBody: boolean
): number | null {
  if (last.length < 2 || goalReps <= 0) return null;
  const w = last[0].weight;
  if (w <= 0 || last.some((s) => Math.abs(s.weight - w) > 0.05 || s.reps < goalReps)) return null;
  const jump = system === 'IMPERIAL' ? (lowerBody && w >= 100 ? 10 : 5) : lowerBody && w >= 45 ? 5 : 2.5;
  // Land on a loadable number even when last time's weight wasn't (e.g. converted from kg).
  const step = system === 'IMPERIAL' ? 5 : 2.5;
  const next = Math.floor((w + 0.05) / step) * step + jump;
  return Math.round(next * 100) / 100;
}
