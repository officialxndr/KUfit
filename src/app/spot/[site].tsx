import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BodyZoom } from '@/components/BodyFigure';
import { ModalHeader } from '@/components/ModalHeader';
import { AreaChart, Columns, Hero } from '@/components/mono';
import { StepperField } from '@/components/StepperField';
import { Button, FsText, Row } from '@/components/ui';
import { isoLocalDay, longDate, parseLocalDay, shortDate } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { siteLabel, siteReadings, SITES, type SiteKey } from '@/lib/measureSites';
import { idealProportions } from '@/lib/proportions';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { signed, useLength } from '@/lib/useLength';
import { useSettingsStore } from '@/stores/settingsStore';
import { colors, PAGE_PADDING, radius, space, themedStyles, pageGlow } from '@/theme/tokens';
import type { BodyMeasurement } from '@/types';

type Period = '1' | '3' | '6' | '12' | 'all';
const PERIODS: { key: Period; label: string }[] = [
  { key: '1', label: '1 mo' }, { key: '3', label: '3 mo' }, { key: '6', label: '6 mo' }, { key: '12', label: '1 yr' }, { key: 'all', label: 'All' },
];

/** One measured spot, zoomed in on the body: its size, where it started, the trend and a goal. */
export default function SpotScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ site: string }>();
  const [site, setSite] = useState<SiteKey>(() => SITES.find((s) => s.key === params.site)?.key ?? 'waist');
  const [entries, setEntries] = useState<BodyMeasurement[]>([]);
  useFocusEffect(useCallback(() => setEntries(healthRepo.getMeasurements()), []));

  const len = useLength();
  const goals = useSettingsStore((s) => s.profile.measurementGoals) ?? {};
  const wristCm = useSettingsStore((s) => s.profile.wristCm);
  const ankleCm = useSettingsStore((s) => s.profile.ankleCm);
  const setProfile = useSettingsStore((s) => s.setProfile);
  const [picked, setPicked] = useState<Period>('3');
  const [sel, setSel] = useState<number | null>(null);

  const goalCm = goals[site] ?? null;
  const idealCm = (idealProportions(wristCm, ankleCm) as Record<string, number> | null)?.[site] ?? null;
  const setGoal = (cm: number) => setProfile({ measurementGoals: { ...goals, [site]: cm } });
  const clearGoal = () => { const { [site]: _, ...rest } = goals; setProfile({ measurementGoals: rest }); };

  const readings = siteReadings(entries, site);
  const now = readings[0];
  // Each period compares with the last reading taken before it began. No reading that old, no answer.
  const baseFor = (p: Period) => {
    if (p === 'all') return readings.length > 1 ? readings[readings.length - 1] : undefined;
    const d = new Date();
    d.setMonth(d.getMonth() - Number(p));
    const iso = isoLocalDay(d);
    const b = readings.find((r) => r.date <= iso);
    return b === now ? undefined : b;
  };
  const period: Period = baseFor(picked) ? picked : 'all';
  const base = baseFor(period);
  const shown = base ? readings.filter((r) => r.date >= base.date).reverse() : [];
  const at = sel != null && shown[sel] ? shown[sel] : now;
  const toGo = goalCm != null && now ? len.to(goalCm) - len.to(now.cm) : null;

  const move = (s: SiteKey) => { haptic.light(); setSel(null); setSite(s); };

  return (
    <View style={styles.screen}>
      <ModalHeader back title={siteLabel(site)} onClose={() => router.back()} right={<Button title="Measure" small onPress={() => router.push({ pathname: '/measurements', params: { site } })} />} />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + space[8] }]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <Columns
          ratio={1.1}
          left={
            <View>
              <Hero
                value={at ? len.to(at.cm).toFixed(1) : '–'}
                caption={at ? len.name : 'Not measured yet'}
                captionMuted={at ? `on ${shortDate(at.date)}` : undefined}
                side={toGo != null ? [{ label: 'To goal', value: Math.abs(toGo) < 0.05 ? 'There' : Math.abs(toGo).toFixed(1), accent: true }] : undefined}
              />
              <View style={{ marginHorizontal: -PAGE_PADDING }}>
                <BodyZoom
                  site={site}
                  value={now?.cm}
                  before={base ? { value: base.cm, size: len.to(base.cm).toFixed(1), date: shortDate(base.date) } : null}
                  onPick={move}
                />
              </View>
              {!!now && (
                <View style={styles.periods}>
                  {PERIODS.map((p) => {
                    const b = baseFor(p.key), on = !!b && period === p.key;
                    return (
                      <Pressable
                        key={p.key}
                        disabled={!b}
                        onPress={() => { haptic.light(); setPicked(p.key); setSel(null); }}
                        accessibilityRole="button"
                        accessibilityState={{ selected: on, disabled: !b }}
                        accessibilityLabel={`${p.label}, ${b ? signed(len.to(now.cm) - len.to(b.cm)) : 'nothing measured that long ago'}`}
                        style={[styles.period, on && { backgroundColor: colors.text }]}
                      >
                        <FsText variant="caption" style={on && { color: colors.bg, opacity: 0.65 }}>{p.label}</FsText>
                        <FsText variant="cardTitle" style={on ? { color: colors.bg } : !b && { color: colors.muted }}>{b ? signed(len.to(now.cm) - len.to(b.cm)) : '–'}</FsText>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>
          }
          right={
            <View>
              {shown.length > 1 ? (
                <View style={{ marginTop: space[5] }}>
                  <AreaChart
                    points={shown.map((r) => ({ x: parseLocalDay(r.date).getTime() / 864e5, y: len.to(r.cm) }))}
                    goal={goalCm != null ? len.to(goalCm) : null}
                    goalLabel="Goal"
                    height={130}
                    scale
                    format={(n) => n.toFixed(1)}
                    inspect={setSel}
                  />
                </View>
              ) : (
                <FsText variant="caption" style={styles.empty}>
                  {now ? `Measured once, on ${longDate(now.date)}. Measure again to see the change.` : SITES.find((s) => s.key === site)!.hint}
                </FsText>
              )}
              <View style={{ marginTop: space[4] }}>
                <Row
                  first
                  title="Goal"
                  sub={toGo != null ? (Math.abs(toGo) < 0.05 ? 'You’re there' : `${Math.abs(toGo).toFixed(1)} ${len.label} to ${toGo > 0 ? 'gain' : 'lose'}`) : 'None set'}
                  right={
                    <StepperField
                      value={goalCm != null ? Math.round(len.to(goalCm) * 10) / 10 : now ? Math.round(len.to(now.cm) * 10) / 10 : 0}
                      decimals={1}
                      onCommit={(n) => (n > 0 ? setGoal(len.from(n)) : clearGoal())}
                      step={len.imperial ? 0.5 : 1}
                      max={len.imperial ? 100 : 250}
                      unit={len.label}
                    />
                  }
                />
                {goalCm != null && <Button title="Remove goal" variant="ghost" small onPress={clearGoal} style={{ alignSelf: 'flex-end' }} />}
                {idealCm != null ? (
                  <Row
                    title={`Ideal for your frame: ${len.to(idealCm).toFixed(1)} ${len.label}`}
                    sub={site === 'waist' ? 'From your wrist size. A guideline, and the one spot to stay at or under.' : 'From your wrist size. A guideline, not a rule.'}
                    right={<Button title="Use" small variant="soft" onPress={() => setGoal(idealCm)} />}
                  />
                ) : (
                  <Row title="Ideal for your frame" sub="Add your wrist size to see a target for this spot" onPress={() => router.push('/proportions')} chevron />
                )}
              </View>
            </View>
          }
        />
      </ScrollView>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, ...pageGlow() },
  body: { paddingHorizontal: PAGE_PADDING, width: '100%', maxWidth: 1000, alignSelf: 'center' },
  periods: { flexDirection: 'row', gap: 6 },
  period: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.surface },
  empty: { paddingVertical: space[5], textAlign: 'center' },
}));
