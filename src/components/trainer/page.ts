import type { Exercise } from '@/types';
import { colors } from '@/theme/tokens';

/**
 * The 3D trainer is one offline page (built by `trainer/build.mjs`). The app only tells it which
 * exercise to show; the page works out the movement from the name and equipment, so exercises
 * people add themselves move too.
 */
export type TrainerExercise = Pick<Exercise, 'id' | 'name' | 'equipment' | 'muscleGroup' | 'musclesPrimary' | 'musclesSecondary'>;

export interface TrainerProps {
  exercise: TrainerExercise;
  /** False holds the end position of the rep. */
  playing: boolean;
  /** The figure is on screen. */
  onReady: () => void;
  /** No movement for this exercise, or the page can't run on this phone. */
  onUnavailable: () => void;
}

/** Someone's own exercise only has a broad group, so light the group's main muscles. */
const GROUP: Record<string, string[]> = {
  chest: ['Pectorals'], back: ['Lats', 'Upper back'], shoulders: ['Delts'], 'upper arms': ['Biceps', 'Triceps'],
  biceps: ['Biceps'], triceps: ['Triceps'], arms: ['Biceps', 'Triceps'], 'lower arms': ['Forearms'], forearms: ['Forearms'],
  waist: ['Abs'], core: ['Abs'], abs: ['Abs'], 'upper legs': ['Quads', 'Hamstrings', 'Glutes'], legs: ['Quads', 'Hamstrings', 'Glutes'],
  glutes: ['Glutes'], quads: ['Quads'], hamstrings: ['Hamstrings'], 'lower legs': ['Calves'], calves: ['Calves'], neck: ['Neck'],
};

export function loadMessage(ex: TrainerExercise, playing: boolean): string {
  const primary = ex.musclesPrimary.length ? ex.musclesPrimary : GROUP[(ex.muscleGroup ?? '').trim().toLowerCase()] ?? [];
  return JSON.stringify({
    hale: 1,
    cmd: 'load',
    arg: { id: ex.id, name: ex.name, equipment: ex.equipment ?? '', primary, secondary: ex.musclesSecondary, accent: colors.primary, play: playing },
  });
}
/** The fingers on the figure right now, as [id, x, y]. An empty list means they all let go. */
export type Finger = [number, number, number];
export const touchMessage = (fingers: Finger[]) => JSON.stringify({ hale: 1, cmd: 'touch', arg: fingers });
export const playMessage = (playing: boolean) => JSON.stringify({ hale: 1, cmd: 'play', arg: playing });

/** Acts on a message from the page. */
export function readMessage(raw: unknown, on: { ready: () => void; shown: () => void; missing: () => void }) {
  let m: { hale?: number; type?: string; supported?: boolean };
  try { m = typeof raw === 'string' ? JSON.parse(raw) : (raw as typeof m); } catch { return; }
  if (!m?.hale) return;
  if (m.type === 'ready') on.ready();
  else if (m.type === 'loaded') (m.supported ? on.shown : on.missing)();
  else if (m.type === 'fail') on.missing();
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
export const TRAINER_PAGE: number = require('@/assets/trainer/trainer.html');
