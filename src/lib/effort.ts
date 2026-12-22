/** How hard a workout felt, on a 1 to 10 scale. */
export const EFFORT_MAX = 10;

export function effortWord(n: number): string {
  if (n <= 3) return 'Easy';
  if (n <= 6) return 'Moderate';
  if (n <= 8) return 'Hard';
  return 'All out';
}

/** The step under a touch at `x` on a control `width` wide. */
export function effortAt(x: number, width: number): number {
  if (!(width > 0)) return 1;
  return Math.min(EFFORT_MAX, Math.max(1, Math.ceil((x / width) * EFFORT_MAX)));
}

export function averageEffort(list: { effort?: number | null }[]): number | null {
  const rated = list.map((s) => s.effort).filter((n): n is number => n != null);
  return rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : null;
}
