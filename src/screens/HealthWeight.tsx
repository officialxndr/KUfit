import { useCallback, useRef, useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { ImageIcon, Plus, Share2 } from 'lucide-react-native';

import { Button, Card, FsText, IconButton, Row, Segmented } from '@/components/ui';
import { EmptyState } from '@/components/anim/SleepyBlock';
import { AreaChart, Columns, Hero, StatTile, TileGrid } from '@/components/mono';
import { MilestoneProgressCard } from '@/components/MilestoneProgressCard';
import { SwipeToDelete } from '@/components/SwipeToDelete';
import { ActivitySuggestions } from '@/components/ActivitySuggestions';
import { GoalWarning } from '@/components/GoalWarning';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { deleteProgressPhoto } from '@/lib/progressPhoto';
import { goalSafetyWarning, describePace, goalDateStat } from '@/lib/targets';
import { useSettingsStore } from '@/stores/settingsStore';
import { usePullRefresh } from '@/stores/refreshStore';
import { toDisplay, UNIT_LABELS } from '@/lib/units';
import { computeWeightTrend } from '@/lib/weightTrend';
import { useLayout } from '@/lib/useLayout';
import { addDays, longDate, parseLocalDay, shortDate, todayLocal } from '@/lib/date';
import { colors, PAGE_PADDING, space, themedStyles } from '@/theme/tokens';
import type { HealthStats, WeightEntry } from '@/types';

const DAY_MS = 86_400_000;
const PERIODS: { key: string; label: string; long: string; days: number }[] = [
  { key: '7', label: '1W', long: 'This week', days: 7 },
  { key: '30', label: '1M', long: '30 days', days: 30 },
  { key: '90', label: '3M', long: '3 months', days: 90 },
  { key: '180', label: '6M', long: '6 months', days: 180 },
  { key: '365', label: '1Y', long: '1 year', days: 365 },
];

export function HealthWeight() {
  const router = useRouter();
  const profile = useSettingsStore((s) => s.profile);
  const setProfile = useSettingsStore((s) => s.setProfile);
  const unit = profile.unitSystem;
  const { wide } = useLayout();

  const [stats, setStats] = useState<HealthStats | null>(null);
  // Full weigh-in history for the chart — `stats.entries` is capped at 90 days, which isn't enough for
  // the 6M/1Y ranges or to seed the trend's momentum at a window's left edge.
  const [allEntries, setAllEntries] = useState<WeightEntry[]>([]);
  const [period, setPeriod] = useState('30');
  const [showGoal, setShowGoal] = useState(false);
  const [sel, setSel] = useState<number | null>(null);
  const newest = useRef<string | null>(null);
  const [drop, setDrop] = useState(0);

  const refresh = useCallback(() => {
    // Phase endDate overrides the profile goal date when a goal phase is active.
    const effectiveGoalDate = healthRepo.getActiveGoalPhase()?.endDate ?? profile.goalDate;
    setStats(healthRepo.computeStats(profile.goalWeightKg, effectiveGoalDate));
    const all = healthRepo.getWeightEntries('2000-01-01', todayLocal());
    setAllEntries(all);
    // Weighed in since this page was last looked at: drop the new dot onto the line.
    const last = all[all.length - 1];
    const now = last ? `${last.date} ${last.weightKg}` : '';
    if (newest.current != null && last && now !== newest.current && last.date >= newest.current.slice(0, 10)) setDrop((n) => n + 1);
    newest.current = now;
  }, [profile.goalWeightKg, profile.goalDate]);

  const toggleGoalDateMode = () =>
    setProfile({ goalDateMode: profile.goalDateMode === 'target' ? 'projection' : 'target' });

  useFocusEffect(refresh);
  usePullRefresh(refresh);

  const remove = (e: WeightEntry) => {
    deleteProgressPhoto(e.photoUri); // reclaim the attached photo file (swipe-delete path)
    healthRepo.deleteWeightEntry(e.id);
    refresh();
  };

  const entries = stats?.entries ?? [];
  const recent = [...entries].reverse().slice(0, 14);
  const periodMeta = PERIODS.find((p) => p.key === period)!;
  const cutoff = Date.now() - periodMeta.days * DAY_MS;
  // Trend line (EWMA) over the full history, then sliced to the visible window so the trend keeps its
  // momentum at the window's left edge.
  const trendAll = computeWeightTrend(allEntries);
  const windowed = trendAll.filter((p) => parseLocalDay(p.date).getTime() >= cutoff);
  // Current (latest) smoothed trend weight + how much the trend moved across the visible window.
  const currentTrend = trendAll.length ? trendAll[trendAll.length - 1].trendKg : null;
  const windowTrendChange = windowed.length >= 2 ? windowed[windowed.length - 1].trendKg - windowed[0].trendKg : null;

  const weeklyChange = stats?.weeklyChange ?? null;
  const signed = (kg: number) => `${kg < 0 ? '−' : kg > 0 ? '+' : ''}${Math.abs(toDisplay(kg, unit))}`;
  const label = UNIT_LABELS[unit].weight;

  // Always-on safety caution (independent of coaching nudges).
  const safetyWarning = goalSafetyWarning(profile, stats?.current?.weightKg ?? null);
  const gd = goalDateStat(stats, profile.goalDateMode);

  // The chart in display units. The goal only stretches the scale when asked, so a far-off goal
  // doesn't flatten the trend.
  const day = (d: string) => Math.round(parseLocalDay(d).getTime() / DAY_MS);
  const trendPts = windowed.map((p) => ({ x: day(p.date), y: toDisplay(p.trendKg, unit) }));
  const rawPts = windowed.map((p) => ({ x: day(p.date), y: toDisplay(p.weightKg, unit) }));
  const goalDisp = profile.goalWeightKg != null ? toDisplay(profile.goalWeightKg, unit) : null;
  const inView = goalDisp != null && rawPts.length > 0 && goalDisp >= Math.min(...rawPts.map((p) => p.y)) && goalDisp <= Math.max(...rawPts.map((p) => p.y));
  // Where the current pace leads: the goal if it is close enough to draw, otherwise a point on the way.
  const projection = (() => {
    const last = trendPts[trendPts.length - 1];
    const rate = weeklyChange != null ? toDisplay(weeklyChange, unit) / 7 : 0;
    if (!last || trendPts.length < 4 || Math.abs(rate) < 0.01) return null;
    const room = Math.round(periodMeta.days * 0.45);
    const toGoal = goalDisp != null && (goalDisp - last.y) * rate > 0 ? Math.round((goalDisp - last.y) / rate) : null;
    if (goalDisp != null && toGoal == null) return null; // heading away from the goal: don't cheer it on
    const ahead = toGoal != null && toGoal >= 3 && toGoal <= room * 1.3 ? toGoal : Math.min(room, 60);
    const y = toGoal != null && ahead === toGoal ? goalDisp! : last.y + rate * ahead;
    return { x: last.x + ahead, y, label: `${Math.round(y)} by ${shortDate(addDays(todayLocal(), ahead))}` };
  })();
  const picked = sel != null ? windowed[sel] : null;
  const shownKg = picked?.weightKg ?? stats?.current?.weightKg;

  const top = (
    <>
      <Hero
        value={shownKg != null ? toDisplay(shownKg, unit) : '–'}
        format={(n) => n.toFixed(1)}
        caption={label}
        captionMuted={picked ? longDate(picked.date) : stats?.current ? (stats.current.date === todayLocal() ? 'today' : shortDate(stats.current.date)) : 'no weigh-ins yet'}
        side={[
          { label: 'Trend', value: currentTrend != null ? String(toDisplay(picked?.trendKg ?? currentTrend, unit)) : '–' },
          { label: periodMeta.long, value: windowTrendChange != null ? signed(windowTrendChange) : '–', accent: true },
        ]}
      />
      <AreaChart
        points={trendPts}
        faint={rawPts}
        height={200}
        bleed={wide ? 0 : PAGE_PADDING}
        projection={projection}
        scale
        format={(n) => (Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1))}
        goal={showGoal || inView ? goalDisp : null}
        goalLabel="Goal"
        inspect={setSel}
        drop={drop}
      />
      {windowed.length > 1 && (
        <View style={styles.axis}>
          <FsText variant="caption">{shortDate(windowed[0].date)}</FsText>
          {goalDisp != null && !inView
            ? <Pressable onPress={() => setShowGoal((v) => !v)} hitSlop={10}><FsText variant="caption" style={{ color: colors.primary }}>{showGoal ? 'Zoom in' : 'Show goal'}</FsText></Pressable>
            : <FsText variant="caption">Thin line is the scale, thick is your trend</FsText>}
          <FsText variant="caption">{shortDate(windowed[windowed.length - 1].date)}</FsText>
        </View>
      )}
      <Segmented options={PERIODS} value={period} onChange={setPeriod} style={{ marginBottom: space[4] }} />
      <View style={styles.actions}>
        <Button title="Log weight" icon={Plus} onPress={() => router.push('/log-weight')} style={{ flex: 1 }} />
        <IconButton icon={Share2} label="Share progress" size={50} onPress={() => router.push('/share-progress')} />
      </View>
    </>
  );

  const rest = (
    <>
      <TileGrid>
        <StatTile label="A week" value={weeklyChange != null ? `${signed(weeklyChange)}` : '–'} sub={label} accent />
        <StatTile label="7-day avg" value={stats?.avg7 != null ? String(toDisplay(stats.avg7, unit)) : '–'} sub={label} />
        <StatTile label={gd.label} value={gd.value.replace(/,? \d{4}$/, '')} onPress={gd.canToggle ? toggleGoalDateMode : undefined} sub={gd.canToggle ? 'Tap to switch' : gd.value.match(/\d{4}$/)?.[0]} />
      </TileGrid>
      <MilestoneProgressCard />
      <GoalWarning message={safetyWarning} />
      {stats?.dailyCalorieDelta != null && !stats.onTrack && profile.showCoachingNudges && (() => {
        const pace = describePace(stats.dailyCalorieDelta, (stats.requiredWeeklyRate ?? 0) >= 0 ? 'lose' : 'gain');
        return (
          <Card style={{ marginBottom: space[3] }}>
            <FsText variant="cardTitle">{pace.title}</FsText>
            <FsText variant="body" style={{ color: colors.muted, marginTop: 4 }}>{pace.message}</FsText>
          </Card>
        );
      })()}

      {/* MET-based activity suggestions when behind pace */}
      {stats?.dailyCalorieDelta != null && !stats.onTrack && stats.dailyCalorieDelta > 0 && stats.current && profile.showCoachingNudges && (
        <View style={{ marginBottom: space[3] }}>
          <ActivitySuggestions calories={stats.dailyCalorieDelta} weightKg={stats.current.weightKg} />
        </View>
      )}

      {/* Tap to edit weight / body fat, swipe to delete */}
      <FsText variant="h2" style={{ marginTop: space[3], marginBottom: 4 }}>Entries</FsText>
      {recent.length === 0 && <EmptyState title="No weigh-ins yet" text="Log your weight and it shows up here." />}
      {recent.map((e, i) => {
        const prev = recent[i + 1];
        const diff = prev ? e.weightKg - prev.weightKg : null;
        return (
          <SwipeToDelete key={e.id} marginBottom={0} onDelete={() => remove(e)} confirmTitle="Delete entry?" confirmMessage={`Remove the ${longDate(e.date)} weigh-in?`}>
            <View>
              <Row
                first={i === 0}
                title={e.date === todayLocal() ? 'Today' : shortDate(e.date, { weekday: 'short', month: 'short', day: 'numeric' })}
                sub={e.bodyFat ? `${e.bodyFat}% body fat${e.source === 'CALIPER' ? ' (calipers)' : ''}` : undefined}
                onPress={() => router.push({ pathname: e.source === 'CALIPER' ? '/log-skinfold' : '/log-weight', params: { date: e.date } })}
                right={
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                    {e.photoUri ? <ImageIcon color={colors.muted} size={16} /> : null}
                    <FsText variant="cardTitle">{toDisplay(e.weightKg, unit).toFixed(1)}</FsText>
                    <FsText variant="caption" style={{ width: 40, textAlign: 'right' }}>{diff != null && Math.abs(diff) >= 0.05 ? signed(diff) : ''}</FsText>
                  </View>
                }
              />
            </View>
          </SwipeToDelete>
        );
      })}
    </>
  );

  return <Columns left={top} right={rest} />;
}

const styles = themedStyles(() => StyleSheet.create({
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, marginBottom: space[4] },
  actions: { flexDirection: 'row', gap: space[2], marginBottom: space[5] },
}));
