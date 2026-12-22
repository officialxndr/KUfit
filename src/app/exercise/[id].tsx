import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, ScrollView, Switch, Alert } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { ChartNoAxesColumnIncreasing, Trash2 } from 'lucide-react-native';

import { ExerciseDemo } from '@/components/ExerciseDemo';
import { MuscleLine, Steps } from '@/components/ExerciseFacts';
import { LoadDropdown } from '@/components/LoadDropdown';
import { ModalHeader } from '@/components/ModalHeader';
import { PerArmDropdown } from '@/components/PerArmDropdown';
import { canSplitSides } from '@/lib/unilateral';
import { AreaChart, Columns } from '@/components/mono';
import { Button, FsText, Row, SectionHeader } from '@/components/ui';
import { TextInput } from '@/components/ui/Text';
import { isoLocalDay, shortDate } from '@/lib/date';
import { isPerSide } from '@/lib/load';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { formatWeight } from '@/lib/units';
import { useSettingsStore } from '@/stores/settingsStore';
import { MAX_CONTENT, useLayout } from '@/lib/useLayout';
import { colors, PAGE_PADDING, radius, space, themedStyles, pageGlow } from '@/theme/tokens';
import type { Exercise } from '@/types';

export default function ExerciseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { width, height, wide } = useLayout();
  const unit = useSettingsStore((s) => s.profile.unitSystem);
  const [exercise, setExercise] = useState<Exercise | null>(() => (id ? workoutRepo.getExerciseById(id) : null));
  const [noteText, setNoteText] = useState(exercise?.coachingNote ?? '');
  const [history, setHistory] = useState<ReturnType<typeof workoutRepo.getExerciseSessionHistory>>([]);

  useFocusEffect(useCallback(() => { if (id) setHistory(workoutRepo.getExerciseSessionHistory(id)); }, [id]));

  // The coaching-note field persists on blur, but onBlur doesn't reliably fire when the user
  // navigates away with the keyboard still open (swipe-back / hardware back / the back chevron
  // is outside the ScrollView) — so also flush the latest note on unmount. `flushNote` is a
  // "latest ref" reassigned each render so the unmount cleanup sees the current text.
  const flushNote = useRef<() => void>(() => {});
  useEffect(() => () => flushNote.current(), []);

  const best = useMemo(() => history.reduce<(typeof history)[number] | null>((b, h) => (!b || h.est1RM > b.est1RM ? h : b), null), [history]);

  if (!exercise) {
    return (
      <View style={styles.screen}>
        <ModalHeader back title="" onClose={() => router.back()} />
        <FsText variant="body" style={{ padding: PAGE_PADDING }}>This exercise isn’t in your library any more.</FsText>
      </View>
    );
  }

  const applyPerSide = (val: boolean) => {
    workoutRepo.setExercisePerSide(exercise.id, val);
    setExercise({ ...exercise, perSide: val });
  };
  const applyPerArm = (next: { unilateral: boolean; leadSide: 'L' | 'R' }) => {
    workoutRepo.setExerciseUnilateral(exercise.id, next.unilateral);
    if (next.unilateral) workoutRepo.setExerciseLeadSide(exercise.id, next.leadSide);
    setExercise({ ...exercise, unilateral: next.unilateral, ...(next.unilateral ? { leadSide: next.leadSide } : {}) });
  };
  const applyCoachingNote = () => {
    const t = noteText.trim() || null;
    if (t === (exercise.coachingNote ?? null)) return; // no change
    workoutRepo.setExerciseCoachingNote(exercise.id, t);
    const patch: Partial<Exercise> = { coachingNote: t };
    // Writing a note un-hides it, so a re-added note isn't stuck behind the "Show note" chip.
    if (t && exercise.coachingNoteHidden) { workoutRepo.setExerciseCoachingNoteHidden(exercise.id, false); patch.coachingNoteHidden = false; }
    setExercise({ ...exercise, ...patch });
  };
  // DB-only flush (no setState) for the unmount path; reassigned each render with the latest values.
  flushNote.current = () => {
    const t = noteText.trim() || null;
    if (t === (exercise.coachingNote ?? null)) return;
    workoutRepo.setExerciseCoachingNote(exercise.id, t);
    if (t && exercise.coachingNoteHidden) workoutRepo.setExerciseCoachingNoteHidden(exercise.id, false);
  };
  const applyNoteHidden = (hidden: boolean) => {
    workoutRepo.setExerciseCoachingNoteHidden(exercise.id, hidden);
    setExercise({ ...exercise, coachingNoteHidden: hidden });
  };
  const onDelete = () => {
    const u = workoutRepo.getExerciseUsage(exercise.id);
    const refs = [
      u.templates ? `${u.templates} template${u.templates === 1 ? '' : 's'}` : null,
      u.sessions ? `${u.sessions} logged workout${u.sessions === 1 ? '' : 's'}` : null,
    ].filter(Boolean);
    const warn = refs.length ? ` It’s used in ${refs.join(' and ')}, which will lose it.` : '';
    Alert.alert('Delete this exercise?', `“${exercise.name}” will be removed for good.${warn}`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { workoutRepo.deleteCustomExercise(exercise.id); router.back(); } },
    ]);
  };

  const demo = (
    <>
      <FsText variant="display" style={{ fontSize: wide ? 44 : 36, lineHeight: wide ? 48 : 40 }}>{exercise.name}</FsText>
      <FsText variant="caption" style={{ marginTop: 4 }}>{[exercise.equipment, exercise.muscleGroup].filter(Boolean).join(', ')}</FsText>
      <ExerciseDemo exercise={exercise} height={Math.min(wide ? 560 : width * 1.08, height * 0.52)} style={{ marginHorizontal: wide ? 0 : -PAGE_PADDING + 12, marginVertical: space[2] }} />
      <MuscleLine exercise={exercise} />
    </>
  );

  const rest = (
    <View style={{ gap: space[6], marginTop: wide ? 0 : space[6] }}>
      {!!best && (
        <View>
          <SectionHeader title="Your progress" action={<Button small variant="soft" icon={ChartNoAxesColumnIncreasing} title="Details" onPress={() => router.push({ pathname: '/exercise-progress', params: { id: exercise.id } })} />} />
          {history.length > 1 && <AreaChart points={history.map((h) => ({ y: h.est1RM }))} height={96} bleed={wide ? 0 : PAGE_PADDING} />}
          <FsText variant="body" style={{ marginTop: space[2] }}>
            {best.est1RM > 0
              ? `Best estimated single rep: ${formatWeight(best.est1RM, unit)}, on ${shortDate(isoLocalDay(new Date(best.date)))}.`
              : `Done in ${history.length} ${history.length === 1 ? 'workout' : 'workouts'}.`}
          </FsText>
        </View>
      )}
      {(exercise.instructions.length > 0 || !!exercise.description) && (
        <View>
          <SectionHeader title="How to do it" />
          {!!exercise.description && <FsText variant="body" style={{ marginBottom: exercise.instructions.length ? space[3] : 0 }}>{exercise.description}</FsText>}
          <Steps steps={exercise.instructions} />
          {exercise.tips.map((t, i) => <FsText key={i} variant="body" style={{ marginTop: space[3], color: colors.muted }}>{t}</FsText>)}
        </View>
      )}
      <View>
        <SectionHeader title="Your note" />
        <TextInput
          value={noteText}
          onChangeText={setNoteText}
          onBlur={applyCoachingNote}
          placeholder="A cue to remember, like “keep elbows soft”"
          placeholderTextColor={colors.muted}
          multiline
          style={styles.noteInput}
        />
        {!!exercise.coachingNote && (
          <Row
            first
            title="Show during workouts"
            right={<Switch value={!exercise.coachingNoteHidden} onValueChange={(v) => applyNoteHidden(!v)} trackColor={{ true: colors.primary, false: colors.border }} thumbColor={colors.white} />}
          />
        )}
      </View>
      <View>
        <SectionHeader title="How you log it" />
        {canSplitSides(exercise) && <Row first title="One side at a time" sub="Logs a left and a right set" right={<PerArmDropdown unilateral={exercise.unilateral} leadSide={exercise.leadSide} onChange={applyPerArm} />} />}
        <Row first={!canSplitSides(exercise)} title="Weight counts" sub="Choose per side when you hold one in each hand" right={<LoadDropdown perSide={isPerSide(exercise)} onChange={applyPerSide} />} />
      </View>
      {/* Only the user's own exercises can be deleted — app-provided ones have no delete. */}
      {exercise.isCustom && <Button variant="soft" icon={Trash2} title="Delete exercise" textColor={colors.danger} onPress={onDelete} />}
    </View>
  );

  return (
    <View style={styles.screen}>
      <ModalHeader back title="" onClose={() => router.back()} />
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
        <Columns left={demo} right={rest} />
      </ScrollView>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, ...pageGlow() },
  body: { paddingHorizontal: PAGE_PADDING, paddingBottom: 72, width: '100%', maxWidth: MAX_CONTENT, alignSelf: 'center' },
  noteInput: { backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 14, color: colors.text, fontSize: 15, lineHeight: 21, minHeight: 76, textAlignVertical: 'top' },
}));
