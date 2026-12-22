import { loadFactor } from '@/lib/load';
import type { SessionExercise, WorkoutSession } from '@/types';

export const volumeOf = (e: SessionExercise) => e.sets.reduce((n, s) => n + s.weightKg * s.reps, 0) * loadFactor(e.exercise);
export const repsOf = (e: SessionExercise) => e.sets.reduce((n, s) => n + s.reps, 0);

export const sessionMinutes = (s: WorkoutSession) => (s.finishedAt
  ? Math.max(1, Math.round((new Date(s.finishedAt).getTime() - new Date(s.startedAt).getTime()) / 60000))
  : null);

export interface TowerBlock {
  key: string;
  name: string;
  /** Weight moved in kg, 0 for bodyweight work. */
  volumeKg: number;
  reps: number;
  /** The record set, when this exercise got one. */
  best: { weightKg: number; reps: number } | null;
}

/**
 * The finish page's tower, top block first: personal bests on top (they land last), then the rest,
 * heaviest first. Past `max` blocks the smallest are folded into one.
 */
export function towerBlocks(exercises: SessionExercise[], max = 7): TowerBlock[] {
  const all = exercises.filter((e) => e.sets.length).map((e): TowerBlock => {
    const pr = e.sets.filter((s) => s.isPersonalBest).sort((a, b) => b.weightKg - a.weightKg || b.reps - a.reps)[0];
    return { key: e.id, name: e.exercise.name, volumeKg: volumeOf(e), reps: repsOf(e), best: pr ? { weightKg: pr.weightKg, reps: pr.reps } : null };
  }).sort((a, b) => Number(!!b.best) - Number(!!a.best) || b.volumeKg - a.volumeKg || b.reps - a.reps);
  if (all.length <= max) return all;
  const rest = all.slice(max - 1);
  return [...all.slice(0, max - 1), {
    key: 'rest', name: `${rest.length} more`, volumeKg: rest.reduce((n, b) => n + b.volumeKg, 0), reps: rest.reduce((n, b) => n + b.reps, 0), best: null,
  }];
}

/** The last time this same workout was done before `s`: the same name. */
export function lastTime(s: WorkoutSession, history: WorkoutSession[]): WorkoutSession | null {
  if (s.name === 'Workout') return null; // started empty: two of those have nothing in common
  return history
    .filter((h) => h.id !== s.id && h.startedAt < s.startedAt && h.name === s.name && h.exercises.length > 0)
    .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))[0] ?? null;
}

export interface Compare { label: string; now: number; then: number; kind: 'weight' | 'plain' }
export function compareTo(now: WorkoutSession, then: WorkoutSession): Compare[] {
  const sum = (s: WorkoutSession, f: (e: SessionExercise) => number) => s.exercises.reduce((n, e) => n + f(e), 0);
  const rows: Compare[] = [];
  const v = [sum(now, volumeOf), sum(then, volumeOf)];
  if (v[0] > 0 && v[1] > 0) rows.push({ label: 'Lifted', now: v[0], then: v[1], kind: 'weight' });
  else rows.push({ label: 'Reps', now: sum(now, repsOf), then: sum(then, repsOf), kind: 'plain' });
  const m = [sessionMinutes(now), sessionMinutes(then)];
  if (m[0] != null && m[1] != null) rows.push({ label: 'Minutes', now: m[0], then: m[1], kind: 'plain' });
  if (now.effort != null && then.effort != null) rows.push({ label: 'Effort', now: now.effort, then: then.effort, kind: 'plain' });
  return rows;
}
