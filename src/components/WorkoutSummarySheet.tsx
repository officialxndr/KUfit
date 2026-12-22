import { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { Pencil, Plus } from 'lucide-react-native';

import { FsText, Badge, Button } from '@/components/ui';
import { NumberTile } from '@/components/ui/form';
import { BottomSheet, SheetScroll } from '@/components/BottomSheet';
import { WorkoutSummaryBody } from '@/components/WorkoutSummaryBody';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { formatWeight, toDisplay, toKg, UNIT_LABELS } from '@/lib/units';
import { colors, space, themedStyles } from '@/theme/tokens';
import type { UnitSystem, WorkoutSession, SessionExercise } from '@/types';

type EditTarget = { setId: string; weight: string; reps: string; deleteIds: string[] | null };

/**
 * Past-workout detail as a **bottom-sheet popup** (not the full-screen post-finish
 * celebration). Shares the summary stats via `WorkoutSummaryBody`, plus a per-exercise
 * breakdown. Used from Workout → History. Tapping **Edit** lets the user fix a mistyped
 * set (weight/reps), add a set, or delete one — persisted straight to the finished session
 * (volume/PRs/ghosts all recompute from the corrected sets). `onEdited` refreshes the caller.
 */
export function WorkoutSummarySheet({ session, unit, onClose, onEdited }: {
  session: WorkoutSession | null;
  unit: UnitSystem;
  onClose: () => void;
  onEdited?: () => void;
}) {
  const [live, setLive] = useState<WorkoutSession | null>(session);
  const [editing, setEditing] = useState(false);
  const [target, setTarget] = useState<EditTarget | null>(null);
  const dirty = useRef(false);

  // Re-seed from the prop when a different session is opened; reset edit state.
  useEffect(() => { setLive(session); setEditing(false); dirty.current = false; }, [session]);

  const reload = () => { if (session) setLive(workoutRepo.getSession(session.id)); dirty.current = true; };
  const close = () => { if (dirty.current) onEdited?.(); onClose(); };

  const openEdit = (e: SessionExercise, st: SessionExercise['sets'][number]) => {
    // Unilateral exercises store an L+R pair sharing a setNumber; delete removes the whole round
    // (both sides) to avoid a lopsided half-round, and only when more than one round remains.
    const rounds = new Set(e.sets.map((x) => x.setNumber)).size;
    const roundIds = e.sets.filter((x) => x.setNumber === st.setNumber).map((x) => x.id);
    setTarget({
      setId: st.id,
      weight: String(Math.round(toDisplay(st.weightKg, unit) * 10) / 10),
      reps: String(st.reps),
      deleteIds: rounds > 1 ? roundIds : null,
    });
  };
  const saveEdit = () => {
    if (!target) return;
    const w = parseFloat(target.weight.replace(',', '.'));
    const r = parseInt(target.reps, 10);
    workoutRepo.updateSet(target.setId, {
      weightKg: Number.isFinite(w) && w >= 0 ? toKg(w, unit) : undefined,
      reps: Number.isInteger(r) && r > 0 ? r : undefined,
    });
    reload();
    setTarget(null);
  };
  const removeSet = () => {
    if (!target?.deleteIds) return;
    target.deleteIds.forEach((id) => workoutRepo.deleteSet(id));
    reload();
    setTarget(null);
  };
  const addSet = (e: SessionExercise) => {
    const last = e.sets[e.sets.length - 1];
    workoutRepo.addSetToLoggedExercise(e.id, last?.weightKg ?? 0, last?.reps ?? 8);
    reload();
  };

  const s = live;
  return (
    <BottomSheet visible={!!session} onClose={close}>
      {s && (
        <>
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <FsText variant="h1" numberOfLines={2}>{s.name}</FsText>
              <FsText variant="body" style={{ color: colors.muted }}>
                {new Date(s.startedAt).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
              </FsText>
            </View>
            <Button small variant={editing ? 'primary' : 'soft'} title={editing ? 'Done' : 'Edit'} onPress={() => setEditing((v) => !v)} />
          </View>

          {/* One scroll region for the whole body: flexShrink lets it fill the sheet's capped
              height and scroll, so the summary + every exercise stay reachable (the head stays put). */}
          <SheetScroll style={{ flexShrink: 1 }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: space[2] }}>
            <WorkoutSummaryBody session={s} />

            {s.exercises.map((e) => (
              <View key={e.id} style={{ marginTop: space[5] }}>
                <FsText variant="cardTitle" style={{ marginBottom: space[1] }}>{e.exercise.name}</FsText>
                {e.sets.map((st, i) => (
                  <Pressable key={st.id} disabled={!editing} style={[styles.setRow, i > 0 && styles.line]} onPress={() => openEdit(e, st)}>
                    <FsText variant="body" style={{ width: 44, color: colors.muted }}>{st.setNumber}{st.side ?? ''}</FsText>
                    <FsText variant="body" style={{ flex: 1 }}>{formatWeight(st.weightKg, unit)} × {st.reps}</FsText>
                    {st.isPersonalBest && !editing && <Badge label="Best" tone="primary" />}
                    {editing && <Pencil color={colors.muted} size={16} />}
                  </Pressable>
                ))}
                {editing && <Button small variant="soft" icon={Plus} title="Add a set" onPress={() => addSet(e)} style={{ alignSelf: 'flex-start', marginTop: space[2], backgroundColor: colors.surfaceHigh }} />}
              </View>
            ))}
          </SheetScroll>
        </>
      )}

      <BottomSheet visible={!!target} onClose={() => setTarget(null)}>
        <FsText variant="h1" style={{ marginBottom: space[4] }}>Fix this set</FsText>
        <View style={{ flexDirection: 'row', gap: space[2] }}>
          <NumberTile label="Weight" unit={UNIT_LABELS[unit].weight} value={target?.weight ?? ''} onChangeText={(t) => setTarget((n) => (n ? { ...n, weight: t } : n))} size={44} style={{ backgroundColor: colors.surfaceHigh }} />
          <NumberTile label="Reps" value={target?.reps ?? ''} onChangeText={(t) => setTarget((n) => (n ? { ...n, reps: t } : n))} keyboardType="number-pad" size={44} style={{ backgroundColor: colors.surfaceHigh }} />
        </View>
        <View style={{ flexDirection: 'row', gap: space[2], marginTop: space[4] }}>
          {target?.deleteIds && <Button title={target.deleteIds.length > 1 ? 'Delete both sides' : 'Delete'} variant="soft" onPress={removeSet} style={{ flex: 1 }} />}
          <Button title="Save" onPress={saveEdit} style={{ flex: 1 }} />
        </View>
      </BottomSheet>
    </BottomSheet>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginBottom: space[4] },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 44 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
}));
