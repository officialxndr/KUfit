import { expect, test } from '@jest/globals';

import { averageEffort, effortAt, effortWord } from '@/lib/effort';
import { compareTo, lastTime, towerBlocks } from '@/lib/workoutRecap';
import type { SessionExercise, WorkoutSession } from '@/types';

const ex = (id: string, kg: number, reps: number, best = false) => ({
  id, exercise: { name: id, perSide: false, unilateral: false, equipment: 'Barbell' },
  sets: [{ weightKg: kg, reps, isPersonalBest: best }],
}) as unknown as SessionExercise;
const session = (id: string, name: string, day: string, exercises: SessionExercise[], effort: number | null = null) => ({
  id, name, startedAt: `2026-01-${day}T10:00:00.000Z`, finishedAt: `2026-01-${day}T10:40:00.000Z`, exercises, effort,
}) as unknown as WorkoutSession;

test('personal bests go on top, then the heaviest', () => {
  expect(towerBlocks([ex('a', 10, 10), ex('b', 50, 10), ex('c', 5, 5, true)]).map((b) => b.key)).toEqual(['c', 'b', 'a']);
});

test('a long workout folds its smallest exercises into one block', () => {
  const list = Array.from({ length: 10 }, (_, i) => ex(`e${i}`, 10 + i, 10));
  const blocks = towerBlocks(list, 7);
  expect(blocks).toHaveLength(7);
  expect(blocks[6].name).toBe('4 more');
  expect(blocks.reduce((n, b) => n + b.volumeKg, 0)).toBe(list.reduce((n, e) => n + e.sets[0].weightKg * 10, 0));
});

test('compares with the latest earlier workout of the same name', () => {
  const now = session('3', 'Push', '20', [ex('a', 20, 10)], 7);
  const old = session('1', 'Push', '10', [ex('a', 10, 10)], 8);
  const all = [now, session('2', 'Pull', '15', [ex('a', 1, 1)]), old, session('0', 'Push', '05', [ex('a', 1, 1)]), session('4', 'Push', '25', [ex('a', 1, 1)])];
  expect(lastTime(now, all)?.id).toBe('1');
  expect(compareTo(now, old).map((r) => [r.label, r.now, r.then])).toEqual([['Lifted', 200, 100], ['Minutes', 40, 40], ['Effort', 7, 8]]);
  expect(compareTo({ ...now, effort: null }, old).some((r) => r.label === 'Effort')).toBe(false);
  expect(lastTime(session('9', 'Workout', '20', []), [session('8', 'Workout', '10', [ex('a', 1, 1)])])).toBeNull();
});

test('effort scale', () => {
  expect([1, 3, 4, 6, 7, 8, 9, 10].map(effortWord)).toEqual(['Easy', 'Easy', 'Moderate', 'Moderate', 'Hard', 'Hard', 'All out', 'All out']);
  expect([effortAt(-5, 300), effortAt(1, 300), effortAt(150, 300), effortAt(400, 300)]).toEqual([1, 1, 5, 10]);
  expect(averageEffort([{ effort: 6 }, { effort: null }, { effort: 8 }])).toBe(7);
  expect(averageEffort([{}])).toBeNull();
});
