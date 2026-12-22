import { useState } from 'react';
import { View } from 'react-native';
import Body, { type ExtendedBodyPart, type Slug } from 'react-native-body-highlighter';

import { Segmented } from '@/components/ui';
import { colors, tint } from '@/theme/tokens';

/**
 * Anatomical muscle heatmap (react-native-body-highlighter). Each muscle group's
 * weekly set count vs `target` (default 12) picks an accent intensity: more sets,
 * stronger color. `counts` is keyed by lowercased Exercise.muscleGroup (body part).
 */

// Our catalog body-part groups → the library's muscle slugs.
const GROUP_TO_SLUGS: Record<string, Slug[]> = {
  chest: ['chest'],
  shoulders: ['deltoids'],
  'upper arms': ['biceps', 'triceps'],
  'lower arms': ['forearm'],
  waist: ['abs', 'obliques'],
  'upper legs': ['quadriceps', 'hamstring', 'gluteal', 'adductors'],
  'lower legs': ['calves'],
  neck: ['neck'],
  back: ['upper-back', 'lower-back', 'trapezius'],
};

/**
 * Accent fill for a muscle, as a non-linear function of progress
 * toward the weekly set target. Eased so a single set reads faint and color only
 * approaches full as you near the goal (not "done" after one set).
 */
function fillFor(sets: number, target: number): string | null {
  if (sets <= 0) return null;
  const ratio = Math.min(sets / target, 1);
  const eased = Math.pow(ratio, 1.6); // slow start, ramps toward the goal
  const alpha = 0.1 + 0.9 * eased; // keep a faint floor so 1 set is barely visible
  return tint(alpha);
}

export function MuscleMap({ counts, target = 12 }: { counts: Record<string, number>; target?: number }) {
  const [side, setSide] = useState<'front' | 'back'>('front');

  const data: ExtendedBodyPart[] = [];
  for (const [group, slugs] of Object.entries(GROUP_TO_SLUGS)) {
    const color = fillFor(counts[group] ?? 0, target);
    if (!color) continue;
    for (const slug of slugs) data.push({ slug, color });
  }

  return (
    <View style={{ alignItems: 'center' }}>
      <Segmented options={[{ key: 'front', label: 'Front' }, { key: 'back', label: 'Back' }]} value={side} onChange={setSide} style={{ width: 200, marginBottom: 12 }} />

      <Body
        data={data}
        side={side}
        gender="male"
        scale={1.15}
        border={colors.border}
        defaultFill={colors.surfaceHigh}
      />
    </View>
  );
}
