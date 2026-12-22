import type { Exercise } from '@/types';

const words = (s: string) => new Set(s.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !NOISE.has(w)));
const NOISE = new Set(['dumbbell', 'barbell', 'cable', 'machine', 'smith', 'band', 'kettlebell', 'lever', 'with', 'the', 'and', 'grip', 'arm', 'one', 'two', 'alternate', 'exercise', 'body', 'weight', 'version', 'side']);
const lower = (a: string[]) => a.map((x) => x.toLowerCase());

/** How well `b` stands in for `a`: same main muscle first, then helpers, then the same movement. */
export function similarity(a: Exercise, b: Exercise): number {
  const ap = lower(a.musclesPrimary), bp = lower(b.musclesPrimary);
  const samePrimary = ap.filter((m) => bp.includes(m)).length;
  if (!samePrimary) return 0;
  const as = lower(a.musclesSecondary), bs = lower(b.musclesSecondary);
  const shared = as.filter((m) => bs.includes(m)).length / Math.max(as.length, bs.length, 1);
  const aw = words(a.name), bw = words(b.name);
  let common = 0;
  aw.forEach((w) => { if (bw.has(w)) common++; });
  const move = common / Math.max(aw.size, bw.size, 1);
  return 3 * (samePrimary / Math.max(ap.length, bp.length)) + shared + 2.5 * move;
}

/**
 * Exercises that train the same thing, best match first. Results are spread across equipment so a
 * taken bench gives you a dumbbell, a cable and a machine option instead of five barbell ones.
 */
export function alternativesFor(ex: Exercise, all: Exercise[], limit = 12, skipIds: string[] = []): Exercise[] {
  const skip = new Set([ex.id, ...skipIds]);
  const scored = all
    .filter((e) => !skip.has(e.id))
    .map((e) => ({ e, s: similarity(ex, e) + (e.gifUrl ? 0.05 : 0) }))
    .filter((x) => x.s > 1)
    .sort((a, b) => b.s - a.s);
  const used = new Map<string, number>();
  if (ex.equipment) used.set(ex.equipment, 1);
  const out: Exercise[] = [];
  const pool = scored.slice(0, 120);
  while (out.length < limit && pool.length) {
    let best = 0, bestScore = -Infinity;
    pool.forEach((x, i) => {
      const v = x.s - 0.9 * (used.get(x.e.equipment ?? '') ?? 0);
      if (v > bestScore) { bestScore = v; best = i; }
    });
    const [picked] = pool.splice(best, 1);
    out.push(picked.e);
    used.set(picked.e.equipment ?? '', (used.get(picked.e.equipment ?? '') ?? 0) + 1);
  }
  return out;
}
