import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { getNextTemplateId, pickNextVariant, useRoutineStore } from '@/stores/routineStore';
import type { WorkoutTemplate } from '@/types';

export interface UpNext {
  template: WorkoutTemplate;
  /** Set when the pick comes from the default routine's rotation. */
  routineId: string | null;
  /** First few exercises with their set count, for the preview panel. */
  lines: { name: string; sets: string }[];
}

/**
 * The workout to offer next: the default routine's next template, else the saved template that was
 * done least recently. Null when there are no templates. Read-only.
 */
export function pickUpNext(maxLines = 3): UpNext | null {
  const templates = workoutRepo.getTemplates();
  if (!templates.length) return null;
  const { routines, defaultRoutineId } = useRoutineStore.getState();
  const routine = routines.find((r) => r.id === defaultRoutineId);
  const routineTemplate = routine && templates.find((t) => t.id === getNextTemplateId(routine));
  let template = routineTemplate;
  if (!template) {
    template = [...templates].sort((a, b) => (a.lastPerformedAt ?? '').localeCompare(b.lastPerformedAt ?? ''))[0];
  }
  const variant = pickNextVariant(template.variants ?? [], template.variantLastDones ?? {});
  const list = template.exercises.filter((e) => !e.variant || e.variant === variant);
  const lines = list.slice(0, maxLines).map((e) => ({ name: e.exercise.name, sets: e.defaultReps ? `${e.defaultSets} × ${e.defaultReps}` : `${e.defaultSets} sets` }));
  if (list.length > maxLines) lines.push({ name: `${list.length - maxLines} more`, sets: '' });
  return { template, routineId: routineTemplate ? routine!.id : null, lines };
}
