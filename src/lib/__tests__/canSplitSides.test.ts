import { expect, test } from '@jest/globals';
import { canSplitSides } from '@/lib/unilateral';

const all: { name: string; equipment: string; muscleGroup: string }[] = [
  ...require('../../../assets/exercises/catalog.json'),
  ...require('../../../assets/exercises/extra.json'),
];
const can = (name: string) => {
  const ex = all.find((e) => e.name === name);
  if (!ex) throw new Error(`Not in the catalog: ${name}`);
  return canSplitSides(ex);
};

test.each([
  'Dumbbell Biceps Curl', 'Dumbbell Bent Over Row', 'Dumbbell Lunge', 'Barbell Bulgarian Split Squat', 'Landmine Press',
  'Cable Lateral Raise', 'Cable Triceps Pushdown', 'Machine Leg Extension', 'Leg Press', 'Pistol Squat', 'Side Plank Hold',
  'Dumbbell Cross Body Hammer Curl', 'Single-Arm Lat Pulldown', 'Cable Hip Abduction',
])('%s can be done one side at a time', (name) => expect(can(name)).toBe(true));

test.each([
  'Barbell Bench Press', 'Barbell Squat', 'Barbell Deadlift', 'Barbell Curl', 'Push-Up', 'Pull-Up', 'Dumbbell Goblet Squat',
  'Dumbbell Pullover', 'Cable Face Pull', 'Cable Rope Pushdown', 'Smith Squat', 'Hack Squat', 'Crunch', 'Treadmill Run',
  'Machine Seated Hip Abduction', 'Trap Bar Deadlift', 'EZ Barbell Curl', 'Full Planche',
])('%s cannot', (name) => expect(can(name)).toBe(false));

test('anything named for one arm or leg can', () => {
  const missed = all.filter((e) => /\b(one|single)[- ](arm|leg)/i.test(e.name) && !canSplitSides(e)).map((e) => e.name);
  expect(missed).toEqual([]);
});

test('your own exercises, and ones already split, always can', () => {
  expect(canSplitSides({ name: 'Barbell Squat', equipment: 'Barbell', isCustom: true })).toBe(true);
  expect(canSplitSides({ name: 'Barbell Squat', equipment: 'Barbell', unilateral: true })).toBe(true);
});
