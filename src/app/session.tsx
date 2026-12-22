import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, ScrollView, Alert } from 'react-native';
import { BottomSheet } from '@/components/BottomSheet';
import { Text, TextInput } from '@/components/ui/Text';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Swipeable, GestureHandlerRootView } from 'react-native-gesture-handler';
import { useRouter } from 'expo-router';
import { ArrowUp, Check, ChevronDown, ChevronUp, Delete, Eye, EyeOff, Flame, Lightbulb, Link2, Link2Off, Minus, Plus, Repeat2, Scale, StickyNote, Timer, Trash2, Weight, X } from 'lucide-react-native';

import { FsText, Button, IconButton } from '@/components/ui';
import { Ticks } from '@/components/mono';
import { ExerciseInfoSheet } from '@/components/ExerciseInfoSheet';
import { SwapSheet } from '@/components/session/SwapSheet';
import { MOMENT, RestCountdown, SetMoment } from '@/components/session/SetMoments';
import { WarmupSheet } from '@/components/session/WarmupSheet';
import { epley1RM } from '@/lib/epley';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { useMotion } from '@/lib/useMotion';
import { nextWeight } from '@/lib/plates';
import { type } from '@/theme/text';
import { KebabMenu } from '@/components/KebabMenu';
import { AttachmentDropdown } from '@/components/AttachmentDropdown';
import { PerArmDropdown } from '@/components/PerArmDropdown';
import { canSplitSides } from '@/lib/unilateral';
import { useSessionStore } from '@/stores/sessionStore';
import { useRestStore } from '@/stores/restStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useNavStore } from '@/stores/navStore';
import { updateLiveActivity, setLiveActivityRest } from '@/lib/liveActivity';
import { watchLiveCalories, setWatchFocus } from '@/lib/watch';
import { cancelRestEndNotification } from '@/lib/reminders';
import { finishActiveWorkout } from '@/lib/finishWorkout';
import { isPerSide } from '@/lib/load';
import { toDisplay, toKg, UNIT_LABELS } from '@/lib/units';
import { haptic, playRestEndHaptic } from '@/lib/haptics';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { health } from '@/lib/health';
import { caloriesBurnedFromDuration } from '@/lib/activities';
import { buildSetSequence, nextSetCell, restAfterSet, supersetRuns, supersetLabels } from '@/lib/supersets';
import { colors, radius, space, tintBg, themedStyles, tint, PAGE_PADDING, pageGlow } from '@/theme/tokens';
import type { LocalExercise, LocalSet } from '@/types';

type Field = 'w' | 'r';
interface Focus { ex: string; set: string; field: Field; }

const mmss = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
function elapsed(startedAt: string | null): string {
  if (!startedAt) return '0:00';
  return mmss(Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000));
}

export default function SessionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { animate } = useMotion();
  const unit = useSettingsStore((s) => s.profile.unitSystem);
  const weightLabel = UNIT_LABELS[unit].weight;
  const {
    active, name, startedAt, exercises,
    addSet, updateSet, removeSet, removeExercise, setNotes, setRestSeconds,
    setExercisePerSide, setAttachment, setUnilateral, setLeadSide, startSuperset, ungroup, discard,
    setCoachingNote, setCoachingNoteHidden, swapExercise,
  } = useSessionStore();

  const REST_PRESETS = [30, 60, 90, 120, 180];

  const bodyWeightKg = useMemo(() => healthRepo.getLatestWeightEntry()?.weightKg ?? 75, []);

  const [, force] = useState(0);
  const finishing = useRef(false);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [pristine, setPristine] = useState(true);
  const focusCell = (next: Focus) => { setFocus(next); setPristine(true); setFolded(null); };
  // Rest lives in a shared store (driven by either the phone or the Apple Watch — see
  // src/stores/restStore.ts). Remaining is derived from a wall-clock end time (not a
  // decrementing counter), so it stays correct after the app is backgrounded — JS timers
  // freeze, but `endsAt` doesn't. The 1s `force` re-render below keeps it ticking while active.
  const { endsAt: restEndsAt, total: restTotal, exId: restExId, setId: restSetId, startRest, skipRest } = useRestStore();
  const restRemaining = restEndsAt > 0 ? Math.max(0, Math.ceil((restEndsAt - Date.now()) / 1000)) : 0;
  const restBuzzed = useRef(0);
  const [notesEx, setNotesEx] = useState<{ id: string; text: string } | null>(null);
  const [coachingEx, setCoachingEx] = useState<{ id: string; text: string } | null>(null);
  const [loadEx, setLoadEx] = useState<{ id: string; perSide: boolean } | null>(null);
  // `setId` present → editing one set's rest override; absent → the exercise default.
  const [restEx, setRestEx] = useState<{ id: string; setId?: string; seconds: number } | null>(null);
  const [customRest, setCustomRest] = useState('');
  const [openEx, setOpenEx] = useState<string | null>(null);
  const [peekEx, setPeekEx] = useState<string | null>(null); // a finished exercise opened again
  const [folded, setFolded] = useState<string | null>(null); // the exercise you're on, closed by hand
  const [swapEx, setSwapEx] = useState<LocalExercise | null>(null);
  const [infoEx, setInfoEx] = useState<LocalExercise['exercise'] | null>(null);
  const [warmEx, setWarmEx] = useState<LocalExercise | null>(null);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const weightHints = useSettingsStore((s) => s.profile.weightHints);

  // Auto-scroll the focused set into view above the numpad. Row nodes register here;
  // when the focused set changes we measure its offset within the scroll content and
  // scroll it near the top so it's never hidden behind the keypad.
  const scrollRef = useRef<ScrollView>(null);
  const contentRef = useRef<View>(null);
  const rowRefs = useRef<Map<string, View>>(new Map());
  useEffect(() => {
    if (!focus) return;
    const row = rowRefs.current.get(focus.set);
    const content = contentRef.current;
    if (!row || !content) return;
    const t = setTimeout(() => {
      // New Architecture: measureLayout takes the relative *ref* (not a node handle).
      row.measureLayout(
        content as any,
        (_x, y) => scrollRef.current?.scrollTo({ y: Math.max(0, y - 90), animated: true }),
        () => {}
      );
    }, 60);
    return () => clearTimeout(t);
  }, [focus?.set]);

  useEffect(() => {
    const t = setInterval(() => force((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  // Refresh the Live Activity periodically so the (non-ticking) calorie estimate keeps advancing
  // while the app is open. The elapsed/rest timers self-tick natively; only kcal needs this.
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => updateLiveActivity(useSessionStore.getState()), 30000);
    return () => clearInterval(t);
  }, [active]);

  // Clear the rest timer (and its pending notification) when leaving the workout
  // (finish / discard / exit). resetRest is a pure clear — it won't resurrect the Live Activity.
  useEffect(() => () => { useRestStore.getState().resetRest(); }, []);

  // Mirror the focused cell onto the Apple Watch so the watch follows what you tap on the phone
  // (its current set + weight/reps field). Cleared when no cell is focused.
  useEffect(() => {
    setWatchFocus(focus ? { exId: focus.ex, setId: focus.set, field: focus.field === 'w' ? 'weight' : 'reps' } : null);
  }, [focus?.ex, focus?.set, focus?.field]);

  // Buzz once when a rest naturally counts down to zero (guarded by the rest's `endsAt` so
  // it fires once per rest, even though `restRemaining` is recomputed every render), and flip
  // the Live Activity back to the elapsed timer. Manual skip zeroes `endsAt`, so this won't fire.
  useEffect(() => {
    if (restEndsAt > 0 && restTotal > 0 && restRemaining === 0 && restBuzzed.current !== restEndsAt) {
      restBuzzed.current = restEndsAt;
      // Only buzz in-app if it *just* ended (we're foreground). If it ended while backgrounded
      // and we're only now seeing it on return, the rest notification already alerted — don't
      // double-buzz. Either way, cancel the (now-redundant) notification.
      if (Date.now() - restEndsAt < 2500) playRestEndHaptic(useSettingsStore.getState().profile.restEndHaptic);
      cancelRestEndNotification();
      setLiveActivityRest(0);
      updateLiveActivity(useSessionStore.getState());
    }
  }, [restRemaining, restEndsAt, restTotal]);

  // Live heart-rate readout — polls Health every few seconds while the session is
  // active. Returns null in Expo Go / without a watch, so the header simply hides it.
  const [currentHr, setCurrentHr] = useState<number | null>(null);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const poll = () => health.getLatestHeartRate().then((bpm) => { if (!cancelled) setCurrentHr(bpm); }).catch(() => {});
    poll();
    const t = setInterval(poll, 5000);
    return () => { cancelled = true; clearInterval(t); };
  }, [active]);

  // The set that was just logged, while its row celebrates. It keeps its exercise open that long.
  const [moment, setMoment] = useState<{ exId: string; setId: string; best: string | null } | null>(null);
  useEffect(() => {
    if (!moment) return;
    const t = setTimeout(() => setMoment(null), moment.best ? MOMENT.best : MOMENT.logged);
    return () => clearTimeout(t);
  }, [moment]);

  const backToWorkout = (subTab: string) => {
    // /session is a fullScreenModal pushed over /(tabs). Set the target sub-tab on the
    // (still-mounted) tabs underneath, then POP the modal to reveal it. Using
    // router.replace('/(tabs)') here instead spawns a *second* tabs screen on top of the
    // original — the "land on library, then wipe back to library again" double transition.
    useNavStore.getState().setSection('workout', subTab);
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  };
  // Redirect home if the session ends — but not when we're finishing (that routes to the summary).
  useEffect(() => { if (!active && !finishing.current) backToWorkout('library'); }, [active]);
  // Every hook goes above this line: leaving the workout stops here, and React crashes if it then sees fewer.
  if (!active && !finishing.current) return null;

  const wDisp = (kg: number) => Math.round(toDisplay(kg, unit));

  const onFinish = () => {
    if (!exercises.some((e) => e.sets.some((s) => s.done))) {
      Alert.alert('No sets completed', 'Check off at least one set, or discard the workout.');
      return;
    }
    finishing.current = true;
    // Persist + reconcile calories/HR from Health (shared with the Apple Watch finish path).
    const id = finishActiveWorkout();
    if (id && useSettingsStore.getState().profile.showWorkoutSummary) router.replace({ pathname: '/workout-summary', params: { id } });
    else backToWorkout('history');
  };

  const confirmRemoveExercise = (exLocalId: string, exName: string) =>
    Alert.alert('Delete exercise?', `Remove "${exName}" and its sets from this workout?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => removeExercise(exLocalId) },
    ]);
  const onDiscard = () => {
    Alert.alert('Discard workout?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      // `discard()` flips `active` → false; the effect above does the single nav back to
      // the library. (Navigating here too would double-replace → the "wipe back" flash.)
      { text: 'Discard', style: 'destructive', onPress: () => discard() },
    ]);
  };

  /** Better than every set before it, in the past and in this workout. A first time isn't a record. */
  const isBest = (ex: LocalExercise, st: LocalSet) => {
    const now = epley1RM(st.weightKg, st.reps);
    const past = workoutRepo.getBestEpleyForExercise(ex.exerciseId, ex.attachment ?? null);
    return past > 0 && now > Math.max(past, ...ex.sets.filter((s) => s.done && s.localId !== st.localId).map((s) => epley1RM(s.weightKg, s.reps))) + 0.01;
  };

  const completeSet = (ex: LocalExercise, st: LocalSet) => {
    if (animate && !st.done) setMoment({ exId: ex.localId, setId: st.localId, best: st.reps > 0 && isBest(ex, st) ? `${wDisp(st.weightKg)} × ${st.reps}` : null });
    updateSet(ex.localId, st.localId, { done: true });
    haptic.success();
    // Rest only after the last exercise of a superset round (always, for solo exercises).
    if (restAfterSet(exercises, ex.localId, st.localId)) startRest(ex.localId, st.localId, st.restSeconds ?? (ex.restSeconds || 90));
  };
  const toggleSet = (ex: LocalExercise, st: LocalSet) => {
    if (!st.done) { completeSet(ex, st); return; }
    updateSet(ex.localId, st.localId, { done: false });
    setMoment(null);
    if (restSetId === st.localId) skipRest(); // un-checking the set that started the rest cancels it
  };

  // The set you're on: the first unfinished one of the exercise you opened, else of the workout
  // (in superset order). The big steppers and "Log set" act on it.
  const seq = buildSetSequence(exercises);
  const isDone = (exId: string, setId: string) => exercises.find((e) => e.localId === exId)?.sets.find((s) => s.localId === setId)?.done;
  const nowCell = seq.find((c) => c.exLocalId === openEx && !isDone(c.exLocalId, c.setLocalId)) ?? seq.find((c) => !isDone(c.exLocalId, c.setLocalId)) ?? null;
  const nowEx = nowCell ? exercises.find((e) => e.localId === nowCell.exLocalId)! : null;
  const nowSet = nowEx?.sets.find((s) => s.localId === nowCell!.setLocalId) ?? null;
  const totalSets = exercises.reduce((n, e) => n + e.sets.length, 0);
  const doneSets = exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
  const nowOpen = !!nowEx && nowEx.localId !== folded;
  const openExercise = (ex: LocalExercise) => {
    if (ex.sets.every((s) => s.done)) { setPeekEx(ex.localId); return; }
    setOpenEx(ex.localId);
    setPeekEx(null);
    setFolded(null);
  };
  const closeExercise = (ex: LocalExercise) => {
    if (ex.localId === nowEx?.localId) setFolded(ex.localId);
    if (peekEx === ex.localId) setPeekEx(null);
    if (focus?.ex === ex.localId) setFocus(null);
    if (moment?.exId === ex.localId) setMoment(null);
  };
  const logNow = () => {
    if (!nowEx || !nowSet) return;
    completeSet(nowEx, nowSet);
    if (openEx && nowEx.sets.every((s) => s.done || s.localId === nowSet.localId)) setOpenEx(null);
  };

  // A small bump, offered once, only when every set was completed last time.
  const hintFor = (ex: LocalExercise): number | null => {
    if (!weightHints || dismissed.has(ex.localId) || ex.sets.some((s) => s.done) || ex.lastSets.length === 0) return null;
    const last = ex.lastSets.map((s) => ({ weight: wDisp(s.weightKg), reps: s.reps }));
    const next = nextWeight(last, ex.targetReps || last[0].reps, unit, /leg|glute/i.test(ex.exercise.muscleGroup ?? ''));
    return next != null && ex.sets.some((s) => wDisp(s.weightKg) < next) ? next : null;
  };
  /** How the current weight compares with the same set last time. */
  const deltaNote = (ex: LocalExercise, st: LocalSet): string | undefined => {
    const last = ex.lastSets.find((l) => l.setNumber === st.setNumber && (l.side ?? null) === (st.side ?? null)) ?? ex.lastSets[0];
    if (!last) return undefined;
    const d = wDisp(st.weightKg) - wDisp(last.weightKg);
    return d === 0 ? 'same as last time' : `${d > 0 ? '+' : '−'}${Math.abs(d)} on last time`;
  };
  const dismissHint = (id: string) => setDismissed((d) => new Set(d).add(id));
  const applyHint = (ex: LocalExercise, w: number) => {
    ex.sets.forEach((s) => updateSet(ex.localId, s.localId, { weightKg: toKg(w, unit) }));
    haptic.success();
    dismissHint(ex.localId);
  };

  const press = (key: string) => {
    if (!focus) return;
    const ex = exercises.find((e) => e.localId === focus.ex);
    const st = ex?.sets.find((s) => s.localId === focus.set);
    if (!ex || !st) return;

    if (key === 'next') {
      if (focus.field === 'w') { haptic.tap(); focusCell({ ...focus, field: 'r' }); return; }
      completeSet(ex, st);
      // Advance through the round-interleaved sequence — carries into the next exercise.
      const nx = nextSetCell(exercises, ex.localId, st.localId);
      if (nx) focusCell({ ex: nx.exLocalId, set: nx.setLocalId, field: 'w' });
      else setFocus(null);
      return;
    }

    // Digit / delete entry. Delete always backspaces the real value; a digit on a
    // freshly focused field overwrites it, then subsequent digits append.
    const curStr = focus.field === 'w'
      ? (wDisp(st.weightKg) > 0 ? String(wDisp(st.weightKg)) : '')
      : (st.reps > 0 ? String(st.reps) : '');
    const ns = key === 'del' ? curStr.slice(0, -1) : (pristine ? '' : curStr) + key;
    const value = parseInt(ns || '0', 10) || 0;
    if (focus.field === 'w') {
      updateSet(ex.localId, st.localId, { weightKg: toKg(value, unit) });
    } else {
      updateSet(ex.localId, st.localId, { reps: value });
    }
    setPristine(false);
  };

  /** −/+ on the keypad's focused cell, or on the big steppers (which pass the current set). */
  const step = (dir: number, at: Focus | null = focus) => {
    if (!at) return;
    const ex = exercises.find((e) => e.localId === at.ex);
    const st = ex?.sets.find((s) => s.localId === at.set);
    if (!ex || !st) return;
    haptic.tap();
    if (at.field === 'w') {
      updateSet(ex.localId, st.localId, { weightKg: toKg(Math.max(0, wDisp(st.weightKg) + dir * 5), unit) });
    } else {
      updateSet(ex.localId, st.localId, { reps: Math.max(0, st.reps + dir) });
    }
    setPristine(false);
  };

  // The value to carry into the focused cell: the previous set's value (this workout), else
  // last workout's value for that set (the ghost). Returns null when there's nothing to carry.
  const prevSource = (): { weightKg: number; reps: number } | null => {
    if (!focus) return null;
    const ex = exercises.find((e) => e.localId === focus.ex);
    const i = ex ? ex.sets.findIndex((s) => s.localId === focus.set) : -1;
    const st = ex?.sets[i];
    if (!ex || !st) return null;
    const prevSet = i > 0 ? ex.sets[i - 1] : null;
    const ghost = ex.lastSets.find((l) => l.setNumber === st.setNumber && (l.side ?? null) === (st.side ?? null));
    return prevSet ?? ghost ?? null;
  };

  /** Display value the "use previous" button will apply to the focused field, or null. */
  const prevValue = (): number | null => {
    const src = prevSource();
    if (!src || !focus) return null;
    return focus.field === 'w' ? wDisp(src.weightKg) : src.reps;
  };

  const usePrev = () => {
    const src = prevSource();
    if (!src || !focus) return;
    const ex = exercises.find((e) => e.localId === focus.ex);
    const st = ex?.sets.find((s) => s.localId === focus.set);
    if (!ex || !st) return;
    updateSet(ex.localId, st.localId, focus.field === 'w' ? { weightKg: src.weightKg } : { reps: src.reps });
    setPristine(false);
    haptic.tap();
  };

  const Cell = ({ exId, setId, field, value, focused, done }: { exId: string; setId: string; field: Field; value: number; focused: boolean; done?: boolean }) => (
    <Pressable onPress={() => focusCell({ ex: exId, set: setId, field })} style={[styles.cell, done && !focused && styles.cellDone, focused && styles.cellFocused]}>
      <Text style={[type.cardTitle, { color: value > 0 ? colors.text : colors.muted }]}>{value > 0 ? value : 0}</Text>
    </Pressable>
  );

  const renderSwipeActions = (ex: LocalExercise, st: LocalSet) => (
    <View style={styles.swipeActions}>
      <Pressable
        style={[styles.swipeBtn, { backgroundColor: colors.danger }]}
        onPress={() =>
          Alert.alert('Delete set?', `Remove set ${st.setNumber}?`, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: () => { if (focus?.set === st.localId) setFocus(null); removeSet(ex.localId, st.localId); } },
          ])
        }
      >
        <Trash2 color={colors.onPrimary} size={16} />
        <FsText variant="caption" style={{ color: colors.onPrimary }}>Delete</FsText>
      </Pressable>
    </View>
  );

  const onSupersetPress = (ex: LocalExercise) => {
    if (ex.supersetGroup) { ungroup(ex.localId); return; }
    startSuperset(ex.localId);
    router.push('/exercises?pick=session');
  };

  // Apply a per-arm choice, skipping no-op changes so set rows aren't needlessly rebuilt.
  const applyPerArm = (ex: LocalExercise, next: { unilateral: boolean; leadSide: 'L' | 'R' }) => {
    if (!!ex.exercise.unilateral !== next.unilateral) setUnilateral(ex.localId, next.unilateral);
    if (next.unilateral && (ex.exercise.leadSide ?? 'L') !== next.leadSide) setLeadSide(ex.localId, next.leadSide);
  };

  const renderExercise = (ex: LocalExercise, label?: string) => {
    const done = ex.sets.filter((s) => s.done).length;
    const open = (nowOpen && ex.localId === nowEx?.localId) || focus?.ex === ex.localId || ex.localId === peekEx || ex.localId === moment?.exId;
    const title = (
      <>
        {!!label && <View style={styles.ssBadge}><Text style={[type.nav, { color: colors.onPrimary, fontWeight: '600' }]}>{label}</Text></View>}
      </>
    );
    if (!open) {
      const top = ex.sets.filter((s) => s.done).sort((x, y) => y.weightKg - x.weightKg)[0];
      return (
        <Pressable
          key={ex.localId}
          style={({ pressed }) => [styles.closed, pressed && { opacity: 0.6 }]}
          onPress={() => openExercise(ex)}
          accessibilityRole="button"
          accessibilityState={{ expanded: false }}
        >
          <View style={[styles.ring, done === ex.sets.length && done > 0 && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
            {done === ex.sets.length && done > 0 ? <Check color={colors.onPrimary} size={18} strokeWidth={2.6} /> : <Text style={type.body}>{done || ''}</Text>}
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>{title}<Text numberOfLines={1} style={[type.body, { flexShrink: 1 }]}>{ex.exercise.name}</Text></View>
            <FsText variant="caption">{done ? `${done} of ${ex.sets.length} sets` : `${ex.sets.length} ${ex.sets.length === 1 ? 'set' : 'sets'}`}{top ? `, best ${wDisp(top.weightKg)} × ${top.reps}` : ''}</FsText>
          </View>
          <ChevronDown color={colors.muted} size={18} />
        </Pressable>
      );
    }
    const hint = hintFor(ex);
    return (
    <View key={ex.localId} style={styles.openCard}>
      <View style={styles.exHeader}>
        <Pressable style={{ flex: 1 }} onPress={() => setInfoEx(ex.exercise)} hitSlop={6} accessibilityHint="Shows how it’s done">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {title}
            <Text style={[type.h2, { flexShrink: 1 }]} numberOfLines={2}>{ex.exercise.name}</Text>
          </View>
          <FsText variant="caption">{[ex.exercise.musclesPrimary[0] ?? ex.exercise.muscleGroup, ex.exercise.equipment].filter(Boolean).join(', ')}</FsText>
        </Pressable>
        <KebabMenu
          items={[
            ex.supersetGroup
              ? { icon: Link2Off, label: 'Remove from superset', onPress: () => onSupersetPress(ex) }
              : { icon: Link2, label: 'Superset', onPress: () => onSupersetPress(ex) },
            { icon: StickyNote, label: ex.notes ? 'Edit notes' : 'Add notes', onPress: () => setNotesEx({ id: ex.localId, text: ex.notes ?? '' }) },
            { icon: Lightbulb, label: ex.exercise.coachingNote ? 'Edit coaching note' : 'Add coaching note', onPress: () => setCoachingEx({ id: ex.localId, text: ex.exercise.coachingNote ?? '' }) },
            { icon: Timer, label: 'Rest timer', onPress: () => { setRestEx({ id: ex.localId, seconds: ex.restSeconds || 90 }); setCustomRest(''); } },
            { icon: Scale, label: 'Load counting', onPress: () => setLoadEx({ id: ex.localId, perSide: isPerSide(ex.exercise) }) },
            { icon: Trash2, label: 'Delete exercise', danger: true, onPress: () => confirmRemoveExercise(ex.localId, ex.exercise.name) },
          ]}
        />
        <Pressable onPress={() => closeExercise(ex)} hitSlop={8} style={styles.fold} accessibilityRole="button" accessibilityLabel={`Close ${ex.exercise.name}`}>
          <ChevronUp color={colors.muted} size={20} />
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.metaScroll} contentContainerStyle={styles.metaRow}>
        <Button small variant="soft" icon={Repeat2} title="Swap" onPress={() => setSwapEx(ex)} />
        {done === 0 && <Button small variant="soft" icon={Flame} title="Warm up" onPress={() => setWarmEx(ex)} />}
        {done > 0 && /barbell|smith|bar$/i.test(ex.exercise.equipment ?? '') && <Button small variant="soft" icon={Weight} title="Plates" onPress={() => setWarmEx(ex)} />}
        <Button small variant="soft" icon={Timer} title={mmss(ex.restSeconds || 90)} onPress={() => { setRestEx({ id: ex.localId, seconds: ex.restSeconds || 90 }); setCustomRest(''); }} accessibilityLabel="Rest between sets" />
        {canSplitSides(ex.exercise) && <PerArmDropdown
          unilateral={ex.exercise.unilateral}
          leadSide={ex.exercise.leadSide}
          onChange={(next) => applyPerArm(ex, next)}
        />}
        <AttachmentDropdown
          equipment={ex.exercise.equipment}
          value={ex.attachment ?? null}
          onChange={(v) => setAttachment(ex.localId, v)}
        />
      </ScrollView>

      {hint != null && (
        <View style={styles.hint}>
          <Pressable style={{ flex: 1 }} onPress={() => applyHint(ex, hint)} hitSlop={6} accessibilityRole="button">
            <FsText variant="caption">You finished every set last time. <Text style={{ color: colors.primary }}>Use {hint} {weightLabel}</Text></FsText>
          </Pressable>
          <Pressable onPress={() => dismissHint(ex.localId)} hitSlop={12} accessibilityLabel="Dismiss"><X color={colors.muted} size={15} /></Pressable>
        </View>
      )}

      {/* Persistent coaching note (technique cue) — shown every workout, hide/show remembered per-exercise. */}
      {!!ex.exercise.coachingNote && (
        ex.exercise.coachingNoteHidden ? (
          <Pressable style={styles.coachHiddenChip} onPress={() => setCoachingNoteHidden(ex.localId, false)} hitSlop={6}>
            <Eye color={colors.muted} size={13} />
            <FsText variant="caption" style={{ color: colors.muted }}>Show note</FsText>
          </Pressable>
        ) : (
          <View style={styles.coachNote}>
            <Lightbulb color={colors.primary} size={14} />
            <FsText variant="caption" style={{ flex: 1, color: colors.text }}>{ex.exercise.coachingNote}</FsText>
            <Pressable onPress={() => setCoachingNoteHidden(ex.localId, true)} hitSlop={8}>
              <EyeOff color={colors.muted} size={14} />
            </Pressable>
          </View>
        )
      )}

      {!!ex.notes && (
        <View style={styles.noteChip}>
          <StickyNote color={colors.muted} size={13} />
          <FsText variant="caption" style={{ flex: 1 }}>{ex.notes}</FsText>
        </View>
      )}

      {ex.localId === nowEx?.localId && !!nowSet && (
        <View style={{ flexDirection: 'row', gap: space[2], marginBottom: space[3] }}>
          <BigStep value={wDisp(nowSet.weightKg)} label={weightLabel} note={deltaNote(ex, nowSet)} onStep={(d) => step(d, { ex: ex.localId, set: nowSet.localId, field: 'w' })} onPress={() => focusCell({ ex: ex.localId, set: nowSet.localId, field: 'w' })} />
          <BigStep value={nowSet.reps} label="reps" note={ex.targetReps ? `target ${ex.targetReps}` : undefined} onStep={(d) => step(d, { ex: ex.localId, set: nowSet.localId, field: 'r' })} onPress={() => focusCell({ ex: ex.localId, set: nowSet.localId, field: 'r' })} />
        </View>
      )}

      <View style={styles.gridHead}>
        <FsText variant="caption" style={styles.colSet}>Set</FsText>
        <FsText variant="caption" style={styles.colPrev}>Last time</FsText>
        <FsText variant="caption" style={[styles.colCell, { textAlign: 'center' }]}>{weightLabel}</FsText>
        <FsText variant="caption" style={[styles.colCell, { textAlign: 'center' }]}>Reps</FsText>
        <View style={styles.colCheck} />
      </View>

      {ex.sets.map((st, i) => {
        const ghost = ex.lastSets.find((l) => l.setNumber === st.setNumber && (l.side ?? null) === (st.side ?? null));
        const nextSet = ex.sets[i + 1];
        const wFocused = focus?.ex === ex.localId && focus?.set === st.localId && focus?.field === 'w';
        const rFocused = focus?.ex === ex.localId && focus?.set === st.localId && focus?.field === 'r';
        const restHere = restSetId === st.localId && restRemaining > 0;
        return (
          <Fragment key={st.localId}>
            <View style={moment?.setId === st.localId && { zIndex: 5 }}>
            <Swipeable renderRightActions={() => renderSwipeActions(ex, st)} overshootRight={false}>
              <View
                ref={(n) => { if (n) rowRefs.current.set(st.localId, n as unknown as View); else rowRefs.current.delete(st.localId); }}
                style={[styles.setRow, nowSet?.localId === st.localId && styles.setRowNow]}
              >
                <Pressable
                  style={styles.colSet}
                  hitSlop={8}
                  onPress={() => { setRestEx({ id: ex.localId, setId: st.localId, seconds: st.restSeconds ?? (ex.restSeconds || 90) }); setCustomRest(''); }}
                  accessibilityRole="button"
                  accessibilityLabel={`Set ${st.setNumber}. Change its rest`}
                >
                  <Text style={[type.body, { color: nowSet?.localId === st.localId ? colors.primary : colors.muted }]}>{`${st.setNumber}${st.side ?? ''}`}</Text>
                </Pressable>
                <FsText variant="caption" style={styles.colPrev}>
                  {ghost ? `${wDisp(ghost.weightKg)} × ${ghost.reps}` : '–'}
                </FsText>
                <View style={styles.colCell}><Cell exId={ex.localId} setId={st.localId} field="w" value={wDisp(st.weightKg)} focused={wFocused} done={st.done} /></View>
                <View style={styles.colCell}><Cell exId={ex.localId} setId={st.localId} field="r" value={st.reps} focused={rFocused} done={st.done} /></View>
                <View style={styles.colCheck}>
                  <Pressable
                    onPress={() => toggleSet(ex, st)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: st.done }}
                    accessibilityLabel={`Set ${st.setNumber}`}
                    style={[styles.check, st.done && { backgroundColor: colors.success, borderColor: colors.success }]}
                    hitSlop={6}
                  >
                    {st.done && (
                      <Animated.View entering={ZoomIn.springify().damping(11).stiffness(180)}>
                        <Check color={colors.onPrimary} size={15} strokeWidth={3} />
                      </Animated.View>
                    )}
                  </Pressable>
                </View>
              </View>
            </Swipeable>
            {moment?.setId === st.localId && <SetMoment best={moment.best} />}
            </View>
            {nextSet && nextSet.setNumber !== st.setNumber && (restHere || st.restSeconds != null) && (
              <Pressable
                style={styles.restDivider}
                onPress={() => { setRestEx({ id: ex.localId, setId: st.localId, seconds: st.restSeconds ?? (ex.restSeconds || 90) }); setCustomRest(''); }}
                hitSlop={6}
              >
                <View style={[styles.restLine, restHere && { backgroundColor: colors.primary }]} />
                <View style={styles.restPill}>
                  <Timer color={restHere ? colors.primary : colors.muted} size={12} />
                  <FsText variant="caption" style={{ color: restHere ? colors.primary : colors.muted, fontVariant: ['tabular-nums'], fontWeight: restHere ? '700' : '400' }}>
                    {restHere ? mmss(restRemaining) : mmss(st.restSeconds ?? (ex.restSeconds || 90))}
                  </FsText>
                  {st.restSeconds != null && !restHere && <View style={styles.restCustomDot} />}
                </View>
                <View style={[styles.restLine, restHere && { backgroundColor: colors.primary }]} />
              </Pressable>
            )}
          </Fragment>
        );
      })}

      <Pressable onPress={() => addSet(ex.localId)} style={styles.addSet} accessibilityRole="button">
        <Plus color={colors.muted} size={17} />
        <FsText variant="body" style={{ color: colors.muted }}>Add set</FsText>
      </Pressable>
    </View>
    );
  };

  // Rest-timer fill: 100% at the start of the rest, depleting to 0% as it counts down.
  const restPct = restTotal > 0 ? Math.max(0, Math.min(100, (restRemaining / restTotal) * 100)) : 0;

  const restBar = (
    <View style={styles.rest}>
      <View style={[styles.restFill, { width: `${restPct}%` }]} />
      <Text style={[type.cardTitle, { flex: 1, color: colors.text }]}>Rest {mmss(restRemaining)}</Text>
      <Pressable onPress={() => startRest(restExId ?? '', restSetId ?? '', restRemaining + 30)} hitSlop={8} style={styles.restBtn}><FsText variant="body">+30s</FsText></Pressable>
      <Pressable onPress={skipRest} hitSlop={8} style={styles.restBtn}><FsText variant="body">Skip</FsText></Pressable>
    </View>
  );

  return (
    <GestureHandlerRootView style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + space[2] }]}>
        <IconButton icon={X} label="Discard workout" onPress={onDiscard} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={type.cardTitle} numberOfLines={1}>{name}</Text>
          <FsText variant="caption">
            {/* The Apple Watch's heart-rate based calories when it's feeding them, else an estimate. */}
            {elapsed(startedAt)}, {watchLiveCalories() ?? caloriesBurnedFromDuration(startedAt ? (Date.now() - new Date(startedAt).getTime()) / 60000 : 0, bodyWeightKg)} kcal{currentHr != null ? `, ${currentHr} bpm` : ''}
          </FsText>
        </View>
        <Button small title="Finish" variant={totalSets > 0 && doneSets === totalSets ? 'accent' : 'soft'} onPress={onFinish} />
      </View>
      {totalSets > 0 && <Ticks value={doneSets / totalSets} count={Math.min(totalSets, 40)} height={5} style={{ paddingHorizontal: PAGE_PADDING, marginBottom: 4 }} />}

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingBottom: focus ? 410 : 170 }}
        keyboardShouldPersistTaps="handled"
      >
        <View ref={contentRef} style={styles.content}>
        {exercises.length === 0 && (
          <View style={{ paddingVertical: space[8] }}>
            <Text style={type.display}>What’s first?</Text>
            <FsText variant="body" style={{ color: colors.muted, marginTop: 4 }}>Add an exercise and your sets will be waiting.</FsText>
          </View>
        )}

        {(() => {
          const labels = supersetLabels(exercises);
          return supersetRuns(exercises).map((run) =>
            run.length > 1 ? (
              <View key={`ss-${run[0].localId}`} style={styles.supersetWrap}>
                <View style={styles.supersetTag}>
                  <Link2 color={colors.primary} size={13} />
                  <FsText variant="caption" style={{ color: colors.primary }}>Superset</FsText>
                </View>
                {run.map((ex) => renderExercise(ex, labels[ex.localId]))}
              </View>
            ) : (
              renderExercise(run[0])
            )
          );
        })()}

        <Button title="Add exercise" icon={Plus} variant={exercises.length ? 'soft' : 'primary'} style={[{ marginTop: space[3] }, exercises.length > 0 && { backgroundColor: colors.surface }]} onPress={() => router.push('/exercises?pick=session')} />
        {exercises.length > 0 && <FsText variant="caption" style={{ textAlign: 'center', marginTop: space[3] }}>Tap a number to type it, or a set’s number to change its rest. Swipe a set left to delete it.</FsText>}
        </View>
      </ScrollView>

      {!focus && (nowSet || restRemaining > 0) && (
        <View style={[styles.dock, { paddingBottom: (insets.bottom || space[3]) + 4 }]}>
          {restRemaining > 0 ? (
            <View style={[styles.restPillBar, styles.dockInner]}>
              <View style={[styles.restPillFill, { width: `${restPct}%` }]} />
              <Text style={[type.h1, { flex: 1, color: colors.bg }]}>{mmss(restRemaining)}<Text style={[type.body, { color: colors.bg }]}> rest</Text></Text>
              <Pressable onPress={() => startRest(restExId ?? '', restSetId ?? '', restRemaining + 30)} hitSlop={6} style={styles.restText}><Text style={[type.body, { color: colors.bg }]}>+30s</Text></Pressable>
              <Pressable onPress={skipRest} hitSlop={6} style={styles.restText}><Text style={[type.body, { color: colors.bg }]}>Skip</Text></Pressable>
              {nowSet && nowOpen && <Button title="Log set" icon={Check} onPress={logNow} disabled={nowSet.reps <= 0} style={{ backgroundColor: colors.bg, height: 50 }} textColor={colors.text} />}
            </View>
          ) : (
            nowEx && nowSet && (!nowOpen ? <Button title={`Back to ${nowEx.exercise.name}`} variant="soft" onPress={() => openExercise(nowEx)} style={[styles.dockInner, { height: 62 }]} /> : <Button title={`Log set ${nowSet.setNumber}${nowSet.side ? (nowSet.side === 'L' ? ', left' : ', right') : ''}`} icon={Check} onPress={logNow} disabled={nowSet.reps <= 0} style={[styles.dockInner, { height: 62 }]} />)
          )}
        </View>
      )}

      <RestCountdown endsAt={restEndsAt} />

      {focus && (
        <View style={[styles.numpad, { paddingBottom: insets.bottom || space[3] }]}>
          {restRemaining > 0 && restBar}
          {(() => {
            const pv = prevValue();
            return pv != null ? (
              <Pressable onPress={usePrev} style={styles.prevBtn} hitSlop={4}>
                <ArrowUp color={colors.primary} size={15} />
                <FsText variant="caption" style={{ color: colors.primary, fontWeight: '600' }}>
                  Use previous {focus.field === 'w' ? weightLabel : 'reps'}: {pv}
                </FsText>
              </Pressable>
            ) : null;
          })()}
          <View style={styles.padRow}>
            <Key label="1" onPress={() => press('1')} />
            <Key label="2" onPress={() => press('2')} />
            <Key label="3" onPress={() => press('3')} />
            <Key icon={<Delete color={colors.muted} size={22} />} onPress={() => press('del')} />
          </View>
          <View style={styles.padRow}>
            <Key label="4" onPress={() => press('4')} />
            <Key label="5" onPress={() => press('5')} />
            <Key label="6" onPress={() => press('6')} />
            <Key icon={<Minus color={colors.muted} size={20} />} onPress={() => step(-1)} />
          </View>
          <View style={styles.padRow}>
            <Key label="7" onPress={() => press('7')} />
            <Key label="8" onPress={() => press('8')} />
            <Key label="9" onPress={() => press('9')} />
            <Key icon={<Plus color={colors.muted} size={20} />} onPress={() => step(1)} />
          </View>
          <View style={styles.padRow}>
            <Key icon={<ChevronDown color={colors.muted} size={22} />} onPress={() => setFocus(null)} />
            <Key label="0" onPress={() => press('0')} />
            <Pressable onPress={() => press('next')} style={styles.nextKey}>
              <FsText variant="bodyMedium" style={{ color: colors.onPrimary }}>{focus.field === 'w' ? 'Next' : 'Done'}</FsText>
            </Pressable>
          </View>
        </View>
      )}

      <ExerciseInfoSheet exercise={infoEx} onClose={() => setInfoEx(null)} />
      <SwapSheet
        exercise={swapEx?.exercise ?? null}
        inWorkout={exercises.map((e) => e.exerciseId)}
        onPick={(e) => { if (swapEx) { swapExercise(swapEx.localId, e); haptic.success(); } }}
        onClose={() => setSwapEx(null)}
      />
      <WarmupSheet
        visible={!!warmEx}
        onClose={() => setWarmEx(null)}
        name={(warmEx ?? nowEx)?.exercise.name ?? ''}
        equipment={(warmEx ?? nowEx)?.exercise.equipment}
        weight={warmEx ? wDisp((warmEx.sets.find((x) => !x.done) ?? warmEx.sets[0])?.weightKg ?? 0) : 0}
      />

      {/* Rest timer config */}
      <BottomSheet visible={!!restEx} onClose={() => setRestEx(null)}>
        <FsText variant="h1" style={{ marginBottom: space[1] }}>{restEx?.setId ? 'Rest after this set' : 'Rest between sets'}</FsText>
        <FsText variant="caption" style={{ marginBottom: space[3] }}>
          {restEx?.setId ? 'Custom rest for just this set. It replaces the exercise default.' : "Default rest timer for this exercise's sets."}
        </FsText>
        <View style={styles.restPresets}>
          {REST_PRESETS.map((sec) => {
            const on = restEx?.seconds === sec;
            return (
              <Pressable
                key={sec}
                style={[styles.restPreset, on && { backgroundColor: colors.primary }]}
                onPress={() => setRestEx((r) => (r ? { ...r, seconds: sec } : r))}
              >
                <FsText variant="bodyMedium" style={{ color: on ? colors.onPrimary : colors.muted }}>
                  {sec < 60 ? `${sec}s` : mmss(sec)}
                </FsText>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.customRow}>
          <FsText variant="caption" style={{ flex: 1 }}>Custom (seconds)</FsText>
          <TextInput
            value={customRest}
            onChangeText={(t) => { setCustomRest(t); const n = Number(t); if (n > 0) setRestEx((r) => (r ? { ...r, seconds: n } : r)); }}
            keyboardType="number-pad"
            placeholder={String(restEx?.seconds ?? 90)}
            placeholderTextColor={colors.muted}
            style={styles.customInput}
          />
        </View>
        {restEx?.setId && (
          <Pressable
            onPress={() => { if (restEx?.setId) updateSet(restEx.id, restEx.setId, { restSeconds: undefined }); setRestEx(null); }}
            style={{ marginTop: space[3] }}
            hitSlop={6}
          >
            <FsText variant="caption" style={{ color: colors.muted, textAlign: 'center' }}>Reset to exercise default</FsText>
          </Pressable>
        )}
        <View style={{ flexDirection: 'row', gap: space[2], marginTop: space[4] }}>
          <View style={{ flex: 1 }}><Button title="Cancel" variant="ghost" onPress={() => setRestEx(null)} /></View>
          <View style={{ flex: 1 }}>
            <Button title="Save" onPress={() => {
              if (restEx) {
                const secs = Math.max(5, Math.round(restEx.seconds));
                if (restEx.setId) updateSet(restEx.id, restEx.setId, { restSeconds: secs });
                else setRestSeconds(restEx.id, secs);
              }
              setRestEx(null);
            }} />
          </View>
        </View>
      </BottomSheet>

      {/* Exercise note editor */}
      <BottomSheet visible={!!notesEx} onClose={() => setNotesEx(null)}>
        <FsText variant="h1" style={{ marginBottom: space[3] }}>Exercise notes</FsText>
        <TextInput
          value={notesEx?.text ?? ''}
          onChangeText={(t) => setNotesEx((n) => (n ? { ...n, text: t } : n))}
          placeholder="e.g. felt heavy, drop set next time…"
          placeholderTextColor={colors.muted}
          multiline
          style={styles.noteInput}
        />
        <View style={{ flexDirection: 'row', gap: space[2], marginTop: space[3] }}>
          <View style={{ flex: 1 }}><Button title="Cancel" variant="ghost" onPress={() => setNotesEx(null)} /></View>
          <View style={{ flex: 1 }}>
            <Button title="Save" onPress={() => { if (notesEx) setNotes(notesEx.id, notesEx.text.trim()); setNotesEx(null); }} />
          </View>
        </View>
      </BottomSheet>

      {/* Coaching note editor (persistent per-exercise technique cue) */}
      <BottomSheet visible={!!coachingEx} onClose={() => setCoachingEx(null)}>
        <FsText variant="h1" style={{ marginBottom: space[1] }}>Coaching note</FsText>
        <FsText variant="caption" style={{ marginBottom: space[3], color: colors.muted }}>
          Shows every time you do this exercise. Good for a technique cue you want to turn into a habit.
        </FsText>
        <TextInput
          value={coachingEx?.text ?? ''}
          onChangeText={(t) => setCoachingEx((n) => (n ? { ...n, text: t } : n))}
          placeholder="e.g. keep elbows soft, squeeze at the top, control the negative"
          placeholderTextColor={colors.muted}
          multiline
          style={styles.noteInput}
        />
        <View style={{ flexDirection: 'row', gap: space[2], marginTop: space[3] }}>
          <View style={{ flex: 1 }}><Button title="Cancel" variant="ghost" onPress={() => setCoachingEx(null)} /></View>
          <View style={{ flex: 1 }}>
            <Button title="Save" onPress={() => {
              if (coachingEx) {
                const t = coachingEx.text.trim();
                setCoachingNote(coachingEx.id, t);
                if (t) setCoachingNoteHidden(coachingEx.id, false); // a freshly-written note should be visible
              }
              setCoachingEx(null);
            }} />
          </View>
        </View>
      </BottomSheet>

      {/* Load counting (per-side volume) — same control as the exercise detail, inline mid-workout */}
      <BottomSheet visible={!!loadEx} onClose={() => setLoadEx(null)}>
        <FsText variant="h1" style={{ marginBottom: space[1] }}>Load counting</FsText>
        <FsText variant="caption" style={{ marginBottom: space[3] }}>
          How the logged weight counts toward volume. Use “Per side” for two-arm dumbbell/kettlebell moves: the weight is per hand, so it counts twice.
        </FsText>
        <View style={{ flexDirection: 'row', gap: space[2] }}>
          {([{ on: true, label: 'Per side ×2' }, { on: false, label: 'Total' }] as const).map((opt) => {
            const sel = !!loadEx && loadEx.perSide === opt.on;
            return (
              <Pressable
                key={opt.label}
                style={[styles.loadOpt, sel && styles.loadOptOn]}
                onPress={() => { if (loadEx) { setExercisePerSide(loadEx.id, opt.on); setLoadEx({ ...loadEx, perSide: opt.on }); haptic.tap(); } }}
              >
                <FsText variant="bodyMedium" style={{ color: sel ? colors.onPrimary : colors.muted }}>{opt.label}</FsText>
              </Pressable>
            );
          })}
        </View>
        <Button title="Done" onPress={() => setLoadEx(null)} style={{ marginTop: space[4] }} />
      </BottomSheet>
    </GestureHandlerRootView>
  );
}

/** A big number with − and + under it. Tapping the number opens the keypad. */
function BigStep({ value, label, note, onStep, onPress }: { value: number; label: string; note?: string; onStep: (dir: number) => void; onPress: () => void }) {
  return (
    <View style={styles.big}>
      <Pressable onPress={onPress} style={{ alignItems: 'center', alignSelf: 'stretch' }} accessibilityRole="button" accessibilityLabel={`${value} ${label}. Tap to type`}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={[type.hero, { fontSize: 72, lineHeight: 76, letterSpacing: -2 }]}>{value}</Text>
        <Text numberOfLines={1} style={type.body}>{label}{!!note && <Text style={type.caption}>{`  ${note}`}</Text>}</Text>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 6, marginTop: 10, alignSelf: 'stretch' }}>
        <Pressable onPress={() => onStep(-1)} style={({ pressed }) => [styles.bigBtn, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={`Less ${label}`}><Minus color={colors.text} size={20} /></Pressable>
        <Pressable onPress={() => onStep(1)} style={({ pressed }) => [styles.bigBtn, pressed && { opacity: 0.6 }]} accessibilityRole="button" accessibilityLabel={`More ${label}`}><Plus color={colors.text} size={20} /></Pressable>
      </View>
    </View>
  );
}

function Key({ label, icon, onPress }: { label?: string; icon?: React.ReactNode; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.key, pressed && { backgroundColor: colors.border }]}>
      {icon ?? <FsText style={styles.keyLabel}>{label}</FsText>}
    </Pressable>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, ...pageGlow() },
  header: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: PAGE_PADDING, paddingBottom: space[3] },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: PAGE_PADDING, paddingTop: space[3] },
  closed: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: 12, minHeight: 64 },
  ring: { width: 36, height: 36, borderRadius: 18, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  openCard: { marginVertical: space[1] },
  hint: { flexDirection: 'row', alignItems: 'center', gap: space[3], marginBottom: space[3] },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.bg, paddingHorizontal: PAGE_PADDING - 4, paddingTop: space[2], alignItems: 'center' },
  dockInner: { width: '100%', maxWidth: 600 },
  restPillBar: { flexDirection: 'row', alignItems: 'center', height: 62, borderRadius: 31, paddingLeft: 22, paddingRight: 6, backgroundColor: colors.block2, overflow: 'hidden' },
  restPillFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.text },
  restText: { paddingHorizontal: 10, paddingVertical: 12 },
  big: { flex: 1, alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.xl, padding: 10, paddingTop: 12 },
  bigBtn: { flex: 1, height: 46, borderRadius: 16, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  rest: { flexDirection: 'row', alignItems: 'center', gap: space[2], height: 48, borderRadius: 24, paddingLeft: 18, paddingRight: 8, backgroundColor: colors.surfaceHigh, overflow: 'hidden' },
  restFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: tint(0.35) },
  restBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, backgroundColor: colors.surface },
  fold: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  exHeader: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: space[2], gap: space[1] },
  supersetWrap: {
    borderLeftWidth: 3, borderLeftColor: colors.primary, paddingLeft: space[3], marginVertical: space[2],
  },
  supersetTag: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: space[2], paddingBottom: space[1] },
  ssBadge: { backgroundColor: colors.primary, borderRadius: 7, paddingHorizontal: 6, paddingVertical: 1 },
  noteChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.surfaceHigh, borderRadius: radius.sm,
    paddingHorizontal: 10, paddingVertical: 6, marginBottom: space[2],
  },
  coachNote: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: tintBg.primary, borderRadius: radius.sm,
    paddingHorizontal: 10, paddingVertical: 8, marginBottom: space[2],
  },
  coachHiddenChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start',
    paddingVertical: 4, marginBottom: space[2],
  },
  gridHead: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  setRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4, borderRadius: radius.md },
  setRowNow: { backgroundColor: colors.surface },
  colSet: { width: 38, paddingLeft: 10 },
  colPrev: { flex: 1.2, textAlign: 'center' },
  colCell: { flex: 1, paddingHorizontal: 3 },
  colCheck: { width: 44, alignItems: 'center' },
  cell: {
    borderRadius: radius.sm,
    alignItems: 'center', justifyContent: 'center', height: 40,
    borderWidth: 2, borderColor: 'transparent',
  },
  cellFocused: { borderColor: colors.primary, backgroundColor: colors.surface },
  cellDone: { backgroundColor: 'transparent' },
  check: {
    width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  restDivider: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingVertical: 6, paddingHorizontal: space[2] },
  restLine: { flex: 1, height: 1, backgroundColor: colors.border },
  restPill: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  restCustomDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary },
  swipeActions: { flexDirection: 'row', alignItems: 'center' },
  swipeBtn: { width: 72, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: 3 },
  addSet: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: space[2], marginTop: 4, justifyContent: 'center' },
  numpad: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl,
    padding: space[3], gap: space[2],
  },
  prevBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 9, borderRadius: radius.full, backgroundColor: colors.surfaceHigh,
  },
  padRow: { flexDirection: 'row', gap: space[2] },
  key: { flex: 1, height: 52, borderRadius: radius.md, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  keyLabel: { fontSize: 24, lineHeight: 30, color: colors.text, fontWeight: '400' },
  nextKey: { flex: 2, height: 52, borderRadius: radius.md, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  noteBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: space[4] },
  noteCard: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space[5], width: '100%', maxWidth: 440 },
  noteInput: {
    backgroundColor: colors.surfaceHigh, borderRadius: radius.md, padding: 12,
    color: colors.text, fontSize: 14, minHeight: 90, textAlignVertical: 'top',
  },
  restPresets: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  restPreset: {
    flexGrow: 1, minWidth: 56, alignItems: 'center', paddingVertical: 10,
    borderRadius: radius.sm, backgroundColor: colors.surfaceHigh,
  },
  customRow: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginTop: space[3] },
  customInput: {
    width: 90, textAlign: 'right', backgroundColor: colors.surfaceHigh, borderRadius: radius.sm,
    paddingHorizontal: 12, paddingVertical: 8, color: colors.text, fontSize: 14,
  },
  loadOpt: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: radius.sm, backgroundColor: colors.surfaceHigh },
  loadOptOn: { backgroundColor: colors.primary },
  metaScroll: { flexGrow: 0, marginHorizontal: -PAGE_PADDING, marginBottom: space[3] },
  metaRow: { alignItems: 'center', gap: space[2], paddingHorizontal: PAGE_PADDING },
}));

