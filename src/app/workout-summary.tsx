import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';

import { Confetti } from '@/components/anim/Confetti';
import { Ticks } from '@/components/mono';
import { Button, Card, FsText } from '@/components/ui';
import { WorkoutSummaryBody } from '@/components/WorkoutSummaryBody';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { formatWeight } from '@/lib/units';
import { useMotion } from '@/lib/useMotion';
import { useNavStore } from '@/stores/navStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { colors, PAGE_PADDING, radius, space, themedStyles, pageGlow } from '@/theme/tokens';

const DAY_MS = 86_400_000;

/**
 * The recap after finishing. An ordinary workout gets a calm page; one with personal bests opens
 * on a full panel of the accent color with each record on it, and confetti.
 */
export default function WorkoutSummary() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const profile = useSettingsStore((s) => s.profile);
  const { animate, confetti } = useMotion();
  const session = useMemo(() => workoutRepo.getSession(id), [id]);
  const [burst, setBurst] = useState(false);

  // The best record set per exercise, so three better sets of one lift read as one win.
  const records = useMemo(() => (session?.exercises ?? []).flatMap((e) => {
    const best = e.sets.filter((s) => s.isPersonalBest).sort((a, b) => b.weightKg - a.weightKg || b.reps - a.reps)[0];
    return best ? [{ name: e.exercise.name, weightKg: best.weightKg, reps: best.reps }] : [];
  }), [session]);
  const won = records.length > 0;

  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (!won || !confetti) return;
    const t = setTimeout(() => setBurst(true), 450);
    return () => clearTimeout(t);
  }, [won, confetti]);

  const done = () => {
    // This page replaced the workout modal over the tabs, so popping it reveals them. A replace
    // would stack a second copy of the tabs and animate twice.
    useNavStore.getState().setSection('workout', 'history');
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  };

  const target = profile.weeklySessionTarget ?? null;
  const thisWeek = useMemo(() => {
    const since = Date.now() - 7 * DAY_MS;
    return workoutRepo.getSessions(60).filter((s) => new Date(s.startedAt).getTime() >= since).length;
  }, []);
  const enter = (i: number) => (animate ? FadeInDown.delay(120 + i * 70).duration(280) : undefined);

  return (
    <View style={styles.root}>
      {won && <StatusBar style={colors.onPrimary === '#ffffff' ? 'light' : 'dark'} />}
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false} bounces={false}>
        {won ? (
          <View style={[styles.win, { paddingTop: insets.top + space[6] }]}>
            <View style={styles.inner}>
              <Animated.View entering={animate ? ZoomIn.springify().damping(14).stiffness(150) : undefined}>
                <FsText style={styles.count}>{records.length}</FsText>
              </Animated.View>
              <FsText variant="display" style={{ color: colors.onPrimary, marginBottom: space[5] }}>
                personal best{records.length > 1 ? 's' : ''}
              </FsText>
              {records.map((r, i) => (
                <Animated.View key={r.name + i} entering={enter(i)} style={styles.record}>
                  <FsText variant="body" numberOfLines={2} style={{ flex: 1, color: colors.onPrimary }}>{r.name}</FsText>
                  <FsText variant="h1" style={{ color: colors.onPrimary }}>{r.weightKg > 0 ? `${formatWeight(r.weightKg, profile.unitSystem)} × ${r.reps}` : `${r.reps} reps`}</FsText>
                </Animated.View>
              ))}
            </View>
          </View>
        ) : (
          <View style={[styles.inner, { paddingTop: insets.top + space[8], paddingHorizontal: PAGE_PADDING, marginBottom: space[5] }]}>
            <Animated.View entering={enter(0)}>
              <FsText style={styles.done}>Done.</FsText>
              <FsText variant="body" style={{ color: colors.muted }}>{session?.name ?? 'Workout'}</FsText>
            </Animated.View>
          </View>
        )}

        <View style={[styles.inner, { paddingHorizontal: PAGE_PADDING, paddingTop: won ? space[5] : 0, gap: space[2] }]}>
          {won && <FsText variant="h2" style={{ marginBottom: space[1] }}>{session?.name}</FsText>}
          {session && <WorkoutSummaryBody session={session} />}
          {target != null && (
            <Card style={{ gap: space[3] }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                <FsText variant="cardTitle" style={{ flex: 1 }}>
                  {thisWeek >= target ? 'You hit your week' : `${target - thisWeek} more to hit your week`}
                </FsText>
                <FsText variant="caption">{thisWeek} of {target}</FsText>
              </View>
              <Ticks value={thisWeek / target} count={target} />
            </Card>
          )}
        </View>
      </ScrollView>
      <View style={[styles.inner, { paddingHorizontal: PAGE_PADDING, paddingTop: space[2], paddingBottom: insets.bottom + space[3] }]}>
        <Button title="Done" onPress={done} />
      </View>
      {burst && <Confetti onDone={() => setBurst(false)} />}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, ...pageGlow() },
  inner: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  win: { backgroundColor: colors.primary, paddingHorizontal: PAGE_PADDING, paddingBottom: space[6], borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl },
  count: { fontSize: 128, lineHeight: 132, fontWeight: '300', color: colors.onPrimary, marginLeft: -4 },
  done: { fontSize: 88, lineHeight: 96, fontWeight: '300', color: colors.text, marginLeft: -3 },
  record: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.onPrimary },
}));
