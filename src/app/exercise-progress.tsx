import { useCallback, useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { GitCompare, X } from 'lucide-react-native';

import { BottomSheet, SheetScroll } from '@/components/BottomSheet';
import { ModalHeader } from '@/components/ModalHeader';
import { AreaChart, Bars, Hero } from '@/components/mono';
import { Button, FsText, IconButton, Row, SectionHeader } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { isoLocalDay, shortDate } from '@/lib/date';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { formatVolume, formatWeight, toDisplay, UNIT_LABELS } from '@/lib/units';
import { useLayout } from '@/lib/useLayout';
import { useSettingsStore } from '@/stores/settingsStore';
import { type } from '@/theme/text';
import { colors, PAGE_PADDING, space, themedStyles, pageGlow } from '@/theme/tokens';

type History = ReturnType<typeof workoutRepo.getExerciseSessionHistory>;
const day = (h: History[number]) => shortDate(isoLocalDay(new Date(h.date)));
/** Spread each exercise over the full width, so two with different counts still compare. */
const spread = (h: History) => h.map((s, i) => ({ x: i / Math.max(1, h.length - 1), y: s.est1RM }));

export default function ExerciseProgress() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { wide } = useLayout();
  const unit = useSettingsStore((s) => s.profile.unitSystem);

  const [name, setName] = useState('');
  const [history, setHistory] = useState<History>([]);
  const [other, setOther] = useState<{ name: string; history: History } | null>(null);
  const [picking, setPicking] = useState(false);
  const [sel, setSel] = useState<number | null>(null);

  useFocusEffect(useCallback(() => {
    if (!id) return;
    setName(workoutRepo.getExerciseById(id)?.name ?? 'Exercise');
    setHistory(workoutRepo.getExerciseSessionHistory(id));
  }, [id]));

  const others = useMemo(() => workoutRepo.getExercisesWithHistory().filter((e) => e.id !== id), [id]);

  const weighted = history.some((h) => h.est1RM > 0);
  const best = history.reduce((m, h) => Math.max(m, h.est1RM), 0);
  const latest = history[history.length - 1];
  const shown = sel != null ? history[sel] : latest;
  const change = history.length > 1 ? latest.est1RM - history[0].est1RM : 0;
  const recent = history.slice(-12);
  const reps = history.map((h, i) => ({ x: i / Math.max(1, history.length - 1), y: h.reps }));

  return (
    <View style={styles.screen}>
      <ModalHeader
        title={name}
        onClose={() => router.back()}
        right={weighted ? <IconButton icon={other ? X : GitCompare} label={other ? 'Stop comparing' : 'Compare with another exercise'} onPress={() => (other ? setOther(null) : setPicking(true))} /> : undefined}
      />

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {!latest ? (
          <FsText variant="body" style={{ marginTop: space[4] }}>Log this exercise in a workout and your progress starts here.</FsText>
        ) : (
          <>
            <Hero
              value={weighted ? toDisplay(shown.est1RM, unit) : shown.reps}
              format={(n) => String(Math.round(n))}
              caption={weighted ? `${UNIT_LABELS[unit].weight}, estimated single rep` : 'reps in a workout'}
              captionMuted={sel != null || history.length > 1 ? day(shown) : undefined}
              side={weighted ? [
                { label: 'Best', value: `${Math.round(toDisplay(best, unit))} ${UNIT_LABELS[unit].weight}`, accent: true },
                ...(change ? [{ label: 'Since start', value: `${change > 0 ? '+' : ''}${Math.round(toDisplay(change, unit))} ${UNIT_LABELS[unit].weight}` }] : []),
              ] : [{ label: 'Workouts', value: String(history.length), accent: true }]}
            />
            <AreaChart
              points={weighted ? spread(history) : reps}
              faint={other ? spread(other.history) : undefined}
              height={wide ? 240 : 190}
              bleed={PAGE_PADDING}
              scale
              format={(v) => String(Math.round(weighted ? toDisplay(v, unit) : v))}
              inspect={setSel}
            />
            {!!other && (
              <View style={styles.legend}>
                <View style={[styles.swatch, { backgroundColor: colors.primary }]} /><FsText variant="caption" numberOfLines={1} style={{ flexShrink: 1 }}>{name}</FsText>
                <View style={[styles.swatch, { backgroundColor: colors.muted, marginLeft: space[2] }]} /><FsText variant="caption" numberOfLines={1} style={{ flexShrink: 1 }}>{other.name}</FsText>
              </View>
            )}

            {weighted && recent.length > 1 && (
              <View style={{ marginTop: space[6] }}>
                <SectionHeader title="Weight moved each time" action={<Text style={[type.body, { color: colors.muted }]}>{formatVolume(latest.volume, unit)}</Text>} />
                <Bars showLabels={false} bars={recent.map((h, i) => ({ label: day(h), value: h.volume, highlight: i === recent.length - 1 }))} />
              </View>
            )}

            <View style={{ marginTop: space[6] }}>
              <SectionHeader title="Every time you did it" />
              {[...history].reverse().slice(0, 20).map((h, i) => (
                <Row key={h.date} first={i === 0} title={day(h)} sub={`${h.reps} reps in total`} value={h.topWeight > 0 ? formatWeight(h.topWeight, unit) : null} />
              ))}
            </View>
          </>
        )}
      </ScrollView>

      <BottomSheet visible={picking} onClose={() => setPicking(false)}>
        <FsText variant="h1" style={{ marginBottom: space[2] }}>Compare with</FsText>
        <SheetScroll style={{ flexShrink: 1 }}>
          {others.length === 0 && <FsText variant="body">Log another exercise first, then compare the two here.</FsText>}
          {others.map((e, i) => (
            <Row
              key={e.id}
              first={i === 0}
              title={e.name}
              sub={`${e.sessions} ${e.sessions === 1 ? 'workout' : 'workouts'}`}
              onPress={() => { setOther({ name: e.name, history: workoutRepo.getExerciseSessionHistory(e.id) }); setPicking(false); }}
            />
          ))}
          <Button variant="ghost" title="Cancel" onPress={() => setPicking(false)} />
        </SheetScroll>
      </BottomSheet>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, ...pageGlow() },
  body: { paddingHorizontal: PAGE_PADDING, paddingTop: space[2], paddingBottom: 60, width: '100%', maxWidth: 760, alignSelf: 'center' },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: space[3] },
  swatch: { width: 10, height: 10, borderRadius: 3 },
}));
