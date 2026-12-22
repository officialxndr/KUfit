import { foodRepo } from '@/lib/repositories/FoodRepo';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { getNextTemplateId, useRoutineStore } from '@/stores/routineStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { daysAgo, todayLocal } from '@/lib/date';
import { resolveTargets } from '@/lib/targets';
import { formatWeight } from '@/lib/units';

/** The routine workout that "Start routine" would start, if there is one. */
export function nextRoutineWorkout() {
  const { routines, defaultRoutineId } = useRoutineStore.getState();
  const routine = routines.find((r) => r.id === defaultRoutineId) ?? routines[0];
  const nextId = routine ? getNextTemplateId(routine) : null;
  const template = nextId ? workoutRepo.getTemplates().find((t) => t.id === nextId) : null;
  return routine && template ? { routine, template } : null;
}

/** The small line under a quick action: where you stand right now, in a few words. */
export function quickActionNote(key: string): string | null {
  const profile = useSettingsStore.getState().profile;
  switch (key) {
    case 'log-food':
    case 'search-food': {
      const target = resolveTargets(profile).calorieTarget;
      if (!target) return null;
      const left = Math.round(target - foodRepo.getDayTotals(todayLocal()).calories);
      return left >= 0 ? `${left.toLocaleString()} calories left today` : `${Math.abs(left).toLocaleString()} calories over today`;
    }
    case 'scan-barcode': return 'Point at a package';
    case 'estimate-meal': return 'From a photo or a few words';
    case 'quick-add': return 'Just a number';
    case 'log-weight': {
      const last = healthRepo.getLatestWeightEntry();
      return last ? `Last ${formatWeight(last.weightKg, profile.unitSystem)}` : 'Your first one';
    }
    case 'log-measurement': return 'Waist, arms, chest';
    case 'log-skinfold': return 'Body fat by caliper';
    case 'proportions': return 'Your targets by body part';
    case 'start-routine': return nextRoutineWorkout()?.template.name ?? 'Set one up';
    case 'start-workout': {
      const [last] = workoutRepo.getSessions(1);
      return last ? `Last one ${daysAgo(last.startedAt)}` : 'Your first one';
    }
    case 'start-empty': return 'Add exercises as you go';
    case 'start-template': {
      const n = workoutRepo.getTemplates().length;
      return n ? `${n} saved` : 'Pick a ready-made one';
    }
    default: return null;
  }
}
