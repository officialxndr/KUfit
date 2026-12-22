import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { Burst } from '@/components/anim/Burst';
import { Confetti } from '@/components/anim/Confetti';
import { WhenSeen } from '@/components/anim/Reveal';
import { EffortSteps } from '@/components/EffortSteps';
import { BlockTower, towerTime } from '@/components/finish/BlockTower';
import { CompareBars } from '@/components/finish/CompareBars';
import { HeartRatePanel } from '@/components/HeartRatePanel';
import { Hero, StatTile, Ticks, TileGrid } from '@/components/mono';
import { Button, Card, FsText } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { ageFromBirthDate } from '@/lib/targets';
import { toDisplay, UNIT_LABELS } from '@/lib/units';
import { useMotion } from '@/lib/useMotion';
import { compareTo, lastTime, repsOf, sessionMinutes, towerBlocks, volumeOf } from '@/lib/workoutRecap';
import { useNavStore } from '@/stores/navStore';
import { usePullRefresh } from '@/stores/refreshStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { colors, PAGE_PADDING, space, themedStyles, pageGlow } from '@/theme/tokens';

const DAY_MS = 86_400_000;

/**
 * After finishing: one question (how hard was it?), then the recap. Each exercise drops in as a
 * block, personal bests last, and the numbers follow. Heart rate and calories can arrive from Health
 * a moment later (`finishWorkout` bumps the refresh signal), so the workout is read again then.
 */
export default function WorkoutSummary() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const profile = useSettingsStore((s) => s.profile);
  const [session, setSession] = useState(() => workoutRepo.getSession(id));
  const reload = useCallback(() => setSession(workoutRepo.getSession(id)), [id]);
  usePullRefresh(reload);
  const [asking, setAsking] = useState(session != null);
  const [effort, setEffort] = useState(session?.effort ?? null);

  const done = () => {
    // This page replaced the workout modal over the tabs, so popping it reveals them. A replace
    // would stack a second copy of the tabs and animate twice.
    useNavStore.getState().setSection('workout', 'history');
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  };
  const answer = (n: number | null) => {
    if (n != null) { workoutRepo.setSessionEffort(id, n); reload(); }
    setAsking(false);
  };

  const foot = [styles.inner, { paddingHorizontal: PAGE_PADDING, paddingTop: space[2], paddingBottom: insets.bottom + space[3] }];
  if (asking) {
    return (
      <View style={styles.root}>
        <ScrollView contentContainerStyle={[styles.inner, styles.ask, { paddingTop: insets.top + space[8] }]} bounces={false} showsVerticalScrollIndicator={false}>
          <FsText variant="body" style={{ color: colors.muted }}>{session?.name}</FsText>
          <FsText variant="h1" style={{ marginBottom: space[5] }}>How hard was it?</FsText>
          <EffortSteps value={effort} onChange={setEffort} height={260} />
        </ScrollView>
        <View style={[foot, { gap: space[2] }]}>
          <Button title="Save" disabled={effort == null} onPress={() => answer(effort)} />
          <Button title={session?.effort != null ? 'Cancel' : 'Skip'} variant="ghost" onPress={() => { setEffort(session?.effort ?? null); answer(null); }} />
        </View>
      </View>
    );
  }
  return (
    <View style={styles.root}>
      {session && <Recap session={session} profile={profile} top={insets.top + space[6]} onEffort={() => setAsking(true)} />}
      <View style={[foot, !session && { marginTop: 'auto' }]}><Button title="Done" onPress={done} /></View>
    </View>
  );
}

/** What has already played, so changing the effort rating doesn't run the whole show again. */
const played = new Set<string>();

function Recap({ session, profile, top, onEffort }: {
  session: NonNullable<ReturnType<typeof workoutRepo.getSession>>;
  profile: ReturnType<typeof useSettingsStore.getState>['profile'];
  top: number;
  onEffort: () => void;
}) {
  const motion = useMotion();
  const { height } = useWindowDimensions();
  const [first] = useState(() => !played.has(session.id));
  const animate = motion.animate && first;
  const unit = profile.unitSystem;
  const [bottom, setBottom] = useState(0);
  // The numbers and charts below wait for the tower.
  const [ready, setReady] = useState(!animate);
  const [spray, setSpray] = useState(false);
  const [burst, setBurst] = useState(false);

  const { exercises } = session;
  const blocks = useMemo(() => towerBlocks(exercises), [exercises]);
  const won = blocks.some((b) => b.best);
  const landed = animate ? towerTime(blocks.length) : 0;
  const volume = exercises.reduce((n, e) => n + volumeOf(e), 0);
  const reps = exercises.reduce((n, e) => n + repsOf(e), 0);
  const sets = exercises.reduce((n, e) => n + e.sets.length, 0);
  const minutes = sessionMinutes(session);

  const history = useMemo(() => workoutRepo.getSessions(80), []);
  const before = useMemo(() => lastTime(session, history), [session, history]);
  const target = profile.weeklySessionTarget ?? null;
  const thisWeek = useMemo(() => {
    const since = Date.now() - 7 * DAY_MS;
    return history.filter((s) => new Date(s.startedAt).getTime() >= since).length;
  }, [history]);

  const { confetti } = motion;
  useEffect(() => {
    if (!first) return;
    played.add(session.id);
    const t = setTimeout(() => {
      haptic.success();
      setTimeout(() => setReady(true), 700);
      if (won && animate) setSpray(true);
      if (won && confetti) setBurst(true);
    }, landed);
    return () => clearTimeout(t);
    // Plays once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const enter = (i: number) => (animate ? FadeInDown.delay(landed + 180 + i * 70).springify().damping(15).stiffness(190) : undefined);

  const tiles: { label: string; value: string; onPress?: () => void }[] = [
    { label: 'Minutes', value: minutes != null ? String(minutes) : '–' },
    { label: 'Sets', value: String(sets) },
    { label: 'Effort', value: session.effort != null ? String(session.effort) : 'Add', onPress: onEffort },
    { label: 'Calories', value: session.caloriesBurned != null ? String(Math.round(session.caloriesBurned)) : '–' },
    ...(session.avgHeartRate != null ? [{ label: 'Heart rate', value: String(Math.round(session.avgHeartRate)) }] : []),
    ...(session.maxHeartRate != null ? [{ label: 'Peak', value: String(Math.round(session.maxHeartRate)) }] : []),
  ];
  // Six fit as two rows of three; four or five read better starting with a pair.
  const rows = tiles.length === 6 ? [tiles.slice(0, 3), tiles.slice(3)] : [tiles.slice(0, 2), tiles.slice(2)];
  return (
    <>
      <ScrollView
        contentContainerStyle={[styles.inner, { paddingTop: top, paddingHorizontal: PAGE_PADDING, paddingBottom: space[5], gap: space[2] }]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={32}
        onLayout={(e) => setBottom((b) => Math.max(b, e.nativeEvent.layout.height))}
        onScroll={(e) => { const b = e.nativeEvent.contentOffset.y + e.nativeEvent.layoutMeasurement.height; setBottom((o) => (b > o + 20 ? b : o)); }}
      >
        <Animated.View entering={animate ? FadeIn.duration(250) : undefined}>
          <FsText variant="h2" style={{ color: colors.muted }}>{session.name}</FsText>
          <Hero
            value={volume > 0 ? toDisplay(volume, unit) : reps}
            format={(n) => Math.round(n).toLocaleString()}
            caption={volume > 0 ? `${UNIT_LABELS[unit].weight} lifted` : 'reps'}
            countUp={animate ? landed + 100 : undefined}
          />
        </Animated.View>
        <View style={{ marginBottom: space[2] }}>
          <BlockTower blocks={blocks} unit={unit} still={!animate} />
          {spray && <Burst x={150} y={22} count={18} reach={110} onDone={() => setSpray(false)} />}
        </View>
        <View>
          {rows.map((row, r) => (
            <TileGrid key={r}>
              {row.map((t, i) => (
                <Animated.View key={t.label} entering={enter(r * rows[0].length + i)} style={{ flexGrow: 1, flexBasis: '30%' }}>
                  <StatTile label={t.label} value={t.value} onPress={t.onPress} />
                </Animated.View>
              ))}
            </TileGrid>
          ))}
        </View>
        {target != null && (
          <Animated.View entering={enter(tiles.length)}>
            <Card style={{ gap: space[3] }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                <FsText variant="cardTitle" style={{ flex: 1 }}>
                  {thisWeek >= target ? 'You hit your week' : `${target - thisWeek} more to hit your week`}
                </FsText>
                <FsText variant="caption">{thisWeek} of {target}</FsText>
              </View>
              <Ticks value={thisWeek / target} count={target} height={24} wave={animate && thisWeek === target ? landed + 900 : undefined} />
            </Card>
          </Animated.View>
        )}
        {session.avgHeartRate != null && (
          <WhenSeen bottom={bottom || height}>
            {(seen) => (
              <Animated.View entering={enter(tiles.length + 1)}>
              <HeartRatePanel
                avg={session.avgHeartRate!}
                min={session.minHeartRate ?? null}
                max={session.maxHeartRate ?? null}
                samples={session.heartRateSamples ?? null}
                age={ageFromBirthDate(profile.birthDate)}
                draw={animate ? seen && ready : undefined}
              />
              </Animated.View>
            )}
          </WhenSeen>
        )}
        {before && (
          <WhenSeen bottom={bottom || height}>
            {(seen) => <Animated.View entering={enter(tiles.length + 2)}><CompareBars rows={compareTo(session, before)} name={session.name} startedAt={before.startedAt} unit={unit} play={seen && ready} /></Animated.View>}
          </WhenSeen>
        )}
      </ScrollView>
      {burst && <Confetti onDone={() => setBurst(false)} />}
    </>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, ...pageGlow() },
  inner: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  ask: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: PAGE_PADDING, paddingBottom: space[5] },
}));
