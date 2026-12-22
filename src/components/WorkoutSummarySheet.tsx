import { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { Pencil, Plus } from 'lucide-react-native';

import { FsText, Button, Row } from '@/components/ui';
import { NumberTile } from '@/components/ui/form';
import { BottomSheet, SheetScroll } from '@/components/BottomSheet';
import { ExerciseBlocks, exerciseVolume } from '@/components/ExerciseBlocks';
import { HeartRatePanel } from '@/components/HeartRatePanel';
import { EffortSteps } from '@/components/EffortSteps';
import { effortWord } from '@/lib/effort';
import { sessionMinutes } from '@/lib/workoutRecap';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { ageFromBirthDate } from '@/lib/targets';
import { useSettingsStore } from '@/stores/settingsStore';
import { formatWeight, toDisplay, toKg, UNIT_LABELS } from '@/lib/units';
import { colors, radius, space, themedStyles } from '@/theme/tokens';
import type { UnitSystem, WorkoutSession, SessionExercise } from '@/types';

type EditTarget = { setId: string; weight: string; reps: string; deleteIds: string[] | null };

/**
 * Past-workout detail as a **bottom-sheet popup** (not the full-screen post-finish
 * celebration): the weight lifted, a block per exercise, and the sets of whichever block is
 * tapped. Used from Workout → History. Tapping **Edit** lets the user fix a mistyped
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
  /** The exercise whose sets are shown; the first one until a block is tapped. */
  const [openId, setOpenId] = useState<string | null>(null);
  /** The rating being changed; undefined while that sheet is closed. */
  const [effort, setEffort] = useState<number | null | undefined>(undefined);
  const birthDate = useSettingsStore((st) => st.profile.birthDate);
  const dirty = useRef(false);

  // Re-seed from the prop when a different session is opened; reset edit state.
  useEffect(() => { setLive(session); setEditing(false); setOpenId(null); dirty.current = false; }, [session]);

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
  // Counted from the sets, so an edit shows up right away and the blocks add up to the big number.
  const volume = s ? s.exercises.reduce((n, e) => n + exerciseVolume(e), 0) : 0;
  const sets = s ? s.exercises.reduce((n, e) => n + e.sets.length, 0) : 0;
  const reps = s ? s.exercises.reduce((n, e) => n + e.sets.reduce((m, st) => m + st.reps, 0), 0) : 0;
  const open = s?.exercises.find((e) => e.id === openId) ?? s?.exercises[0];
  const minutes = s ? sessionMinutes(s) : null;
  const facts = [
    minutes != null && `${minutes} min`,
    `${sets} ${sets === 1 ? 'set' : 'sets'}`,
    s?.caloriesBurned != null && `${Math.round(s.caloriesBurned)} calories`,
  ].filter((f): f is string => !!f);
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
            <View style={styles.hero}>
              <FsText style={styles.big} numberOfLines={1} adjustsFontSizeToFit>
                {volume > 0 ? Math.round(toDisplay(volume, unit)).toLocaleString() : reps}
              </FsText>
              <FsText variant="body" style={{ color: colors.muted, marginBottom: 8 }}>
                {volume > 0 ? `${UNIT_LABELS[unit].weight} lifted` : 'reps'}
              </FsText>
            </View>
            <ExerciseBlocks exercises={s.exercises} unit={unit} selected={open?.id ?? null} onSelect={setOpenId} />
            <View style={styles.facts}>
              {facts.map((f) => <FsText key={f} variant="body" style={{ color: colors.muted }}>{f}</FsText>)}
            </View>

            <View style={styles.effort}>
              <Row first title="Effort" value={s.effort != null ? `${s.effort}, ${effortWord(s.effort).toLowerCase()}` : 'Add'} chevron onPress={() => setEffort(s.effort ?? null)} />
            </View>

            {open && (
              <View style={styles.card}>
                <View style={styles.cardHead}>
                  <View style={{ flex: 1 }}>
                    <FsText variant="cardTitle">{open.exercise.name}</FsText>
                    {!!open.attachment && <FsText variant="caption">{open.attachment}</FsText>}
                  </View>
                  {!editing && open.sets.some((st) => st.isPersonalBest) && <FsText variant="body" style={{ color: colors.primary }}>New best</FsText>}
                </View>
                {open.sets.map((st, i) => {
                  const best = st.isPersonalBest && !editing;
                  return (
                    <Pressable
                      key={st.id}
                      disabled={!editing}
                      style={[styles.setRow, i > 0 && styles.line]}
                      onPress={() => openEdit(open, st)}
                      accessibilityRole={editing ? 'button' : undefined}
                    >
                      <FsText variant="body" style={{ width: 34, color: colors.muted }}>{st.setNumber}{st.side ?? ''}</FsText>
                      <FsText variant="body" style={{ flex: 1, color: best ? colors.primary : colors.text }}>
                        {st.weightKg > 0 ? `${formatWeight(st.weightKg, unit)} × ${st.reps}` : `${st.reps} reps`}
                      </FsText>
                      {editing && <Pencil color={colors.muted} size={16} />}
                    </Pressable>
                  );
                })}
                {editing && <Button small variant="soft" icon={Plus} title="Add a set" onPress={() => addSet(open)} style={{ alignSelf: 'flex-start', marginVertical: space[2], backgroundColor: colors.surface }} />}
              </View>
            )}

            {s.avgHeartRate != null && (
              <HeartRatePanel
                avg={s.avgHeartRate}
                min={s.minHeartRate ?? null}
                max={s.maxHeartRate ?? null}
                samples={s.heartRateSamples ?? null}
                age={ageFromBirthDate(birthDate)}
                style={{ marginTop: space[2], backgroundColor: colors.surfaceHigh, borderRadius: radius.lg }}
              />
            )}
          </SheetScroll>
        </>
      )}

      <BottomSheet visible={effort !== undefined} onClose={() => setEffort(undefined)}>
        <FsText variant="h1" style={{ marginBottom: space[3] }}>How hard was it?</FsText>
        <EffortSteps value={effort ?? null} onChange={setEffort} />
        <View style={{ flexDirection: 'row', gap: space[2], marginTop: space[5] }}>
          {s?.effort != null && <Button title="Remove" variant="soft" onPress={() => { workoutRepo.setSessionEffort(s.id, null); reload(); setEffort(undefined); }} style={{ flex: 1 }} />}
          <Button title="Save" disabled={effort == null} onPress={() => { if (s && effort) { workoutRepo.setSessionEffort(s.id, effort); reload(); } setEffort(undefined); }} style={{ flex: 1 }} />
        </View>
      </BottomSheet>

      <BottomSheet visible={!!target} onClose={() => setTarget(null)}>
        <FsText variant="h1" style={{ marginBottom: space[4] }}>Fix this set</FsText>
        <View style={{ flexDirection: 'row', gap: space[2] }}>
          <NumberTile label="Weight" unit={UNIT_LABELS[unit].weight} value={target?.weight ?? ''} onChangeText={(t) => setTarget((n) => (n ? { ...n, weight: t } : n))} size={36} style={{ backgroundColor: colors.surfaceHigh }} />
          <NumberTile label="Reps" value={target?.reps ?? ''} onChangeText={(t) => setTarget((n) => (n ? { ...n, reps: t } : n))} keyboardType="number-pad" size={36} style={{ backgroundColor: colors.surfaceHigh }} />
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
  hero: { flexDirection: 'row', alignItems: 'flex-end', gap: space[2], marginBottom: space[3] },
  big: { fontSize: 72, lineHeight: 78, letterSpacing: -2, flexShrink: 1 },
  facts: { flexDirection: 'row', justifyContent: 'space-between', gap: space[3], marginBottom: space[4] },
  card: { backgroundColor: colors.surfaceHigh, borderRadius: radius.lg, paddingHorizontal: 16, paddingVertical: 10 },
  effort: { backgroundColor: colors.surfaceHigh, borderRadius: radius.lg, paddingHorizontal: 16, marginBottom: space[2] },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 40 },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 44 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
}));
