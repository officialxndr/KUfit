import { useMemo, useState } from 'react';
import { View, StyleSheet, Pressable, FlatList, ScrollView, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { ChevronRight, Info, Plus } from 'lucide-react-native';

import { ExerciseInfoSheet } from '@/components/ExerciseInfoSheet';
import { ModalHeader } from '@/components/ModalHeader';
import { Dropdown } from '@/components/Dropdown';
import { SearchField } from '@/components/mono';
import { FsText, Chip, Button, IconButton } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { useSessionStore } from '@/stores/sessionStore';
import { useTemplateDraftStore } from '@/stores/templateDraftStore';
import { haptic } from '@/lib/haptics';
import { type } from '@/theme/text';
import { colors, PAGE_PADDING, space, themedStyles, pageGlow } from '@/theme/tokens';
import type { Exercise } from '@/types';

const ANY = '__any';

export default function ExercisesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // `pick=template` / `pick=session` → multi-select mode: check off several exercises
  // (numbered in the order picked), then "Add" them all at once. No pick → browse library.
  const { pick } = useLocalSearchParams<{ pick?: string }>();
  const isPicking = pick === 'template' || pick === 'session';
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState<string | undefined>(undefined);
  const [equipment, setEquipment] = useState<string | undefined>(undefined);
  const [mine, setMine] = useState(false);
  const [selected, setSelected] = useState<Exercise[]>([]);
  const [info, setInfo] = useState<Exercise | null>(null);

  const muscles = useMemo(() => workoutRepo.getDistinctMuscleGroups(), []);
  const equipmentTypes = useMemo(() => workoutRepo.getDistinctEquipment(), []);
  const results: Exercise[] = useMemo(
    () => workoutRepo.searchExercises(q, mine ? undefined : muscle, mine ? undefined : equipment, mine),
    [q, muscle, equipment, mine]
  );

  const toggle = (ex: Exercise) => {
    haptic.tap();
    setSelected((prev) => (prev.some((e) => e.id === ex.id) ? prev.filter((e) => e.id !== ex.id) : [...prev, ex]));
  };

  const onRow = (ex: Exercise) => {
    if (isPicking) { toggle(ex); return; }
    router.push(`/exercise/${ex.id}`);
  };

  const confirmAdd = () => {
    if (!selected.length) return;
    const add = pick === 'session'
      ? useSessionStore.getState().addExercise
      : useTemplateDraftStore.getState().addExercise;
    selected.forEach((ex) => add(ex));
    haptic.success();
    router.back();
  };

  // Guard against an accidental exit that would drop an in-progress selection.
  const onExit = () => {
    if (isPicking && selected.length > 0) {
      const one = selected.length === 1;
      Alert.alert(
        'Leave without adding?',
        `You’ve picked ${selected.length} exercise${one ? '' : 's'}. ${one ? 'It' : 'They'} won’t be added.`,
        [
          { text: 'Keep picking', style: 'cancel' },
          { text: 'Leave', style: 'destructive', onPress: () => router.back() },
        ]
      );
      return;
    }
    router.back();
  };

  return (
    <View style={styles.screen}>
      <ModalHeader
        title={isPicking ? 'Add exercises' : 'Exercises'}
        onClose={onExit}
        right={<IconButton icon={Plus} label="New exercise" onPress={() => router.push('/exercise/new')} />}
      />
      <View style={styles.column}>
        <SearchField value={q} onChangeText={setQ} placeholder="Search by name or machine" style={{ marginHorizontal: PAGE_PADDING }} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
          <Dropdown
            big
            label={equipment ?? 'Any equipment'}
            items={[{ key: ANY, label: 'Any equipment' }, ...equipmentTypes.map((e) => ({ key: e, label: e }))]}
            selectedKey={equipment ?? ANY}
            active={!!equipment}
            onSelect={(k) => { setEquipment(k === ANY ? undefined : k); setMine(false); }}
          />
          <Chip label="All" selected={!muscle && !mine} onPress={() => { setMuscle(undefined); setMine(false); }} />
          <Chip label="Mine" selected={mine} onPress={() => { setMine(true); setMuscle(undefined); setEquipment(undefined); }} />
          {muscles.map((m) => (
            <Chip key={m} label={m} selected={!mine && muscle === m} onPress={() => { setMuscle(m); setMine(false); }} />
          ))}
        </ScrollView>

        <FlatList
          data={results}
          keyExtractor={(e) => e.id}
          style={{ flex: 1 }}
          extraData={selected}
          contentContainerStyle={{ paddingHorizontal: PAGE_PADDING, paddingBottom: 24 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          ListEmptyComponent={
            <View style={{ marginTop: space[4], gap: space[3], alignItems: 'flex-start' }}>
              <FsText variant="body">{mine ? 'Exercises you create show up here.' : 'Nothing matches. Try a shorter word, or create it yourself.'}</FsText>
              <Button small variant="soft" icon={Plus} title="New exercise" onPress={() => router.push('/exercise/new')} />
            </View>
          }
          ListFooterComponent={
            results.length > 0 ? (
              <Pressable
                onPress={() => WebBrowser.openBrowserAsync('https://ascendapi.com').catch(() => {})}
                style={styles.creditFooter}
                hitSlop={6}
              >
                <FsText variant="caption" style={{ textAlign: 'center' }}>Exercise data by ExerciseDB, from AscendAPI</FsText>
              </Pressable>
            ) : null
          }
          renderItem={({ item, index }) => {
            const idx = isPicking ? selected.findIndex((e) => e.id === item.id) : -1;
            const on = idx >= 0;
            return (
              <Pressable
                style={({ pressed }) => [styles.row, index > 0 && styles.line, pressed && { opacity: 0.6 }]}
                onPress={() => onRow(item)}
                onLongPress={() => { haptic.medium(); setInfo(item); }}
                delayLongPress={300}
                accessibilityRole={isPicking ? 'checkbox' : 'button'}
                accessibilityState={isPicking ? { checked: on } : undefined}
              >
                {isPicking && (
                  <View style={[styles.check, on && styles.checkOn]}>
                    {on && <Text style={[type.caption, { color: colors.bg, fontWeight: '600' }]}>{idx + 1}</Text>}
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <FsText variant="body" numberOfLines={2}>{item.name}</FsText>
                  <FsText variant="caption">{[item.muscleGroup, item.equipment].filter(Boolean).join(', ') || 'Your exercise'}</FsText>
                </View>
                {isPicking
                  ? <Pressable onPress={() => setInfo(item)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`How to do ${item.name}`}><Info color={colors.muted} size={20} strokeWidth={1.7} /></Pressable>
                  : <ChevronRight color={colors.muted} size={18} />}
              </Pressable>
            );
          }}
        />

        {isPicking && (
          <View style={{ paddingHorizontal: PAGE_PADDING, paddingTop: space[2], paddingBottom: (insets.bottom || space[2]) + space[1] }}>
            <Button
              title={selected.length ? `Add ${selected.length} exercise${selected.length === 1 ? '' : 's'}` : 'Pick one or more'}
              onPress={confirmAdd}
              disabled={!selected.length}
            />
          </View>
        )}
      </View>

      <ExerciseInfoSheet exercise={info} onClose={() => setInfo(null)} />
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, ...pageGlow() },
  column: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' },
  chipsScroll: { flexGrow: 0, flexShrink: 0 },
  chips: { gap: 6, paddingHorizontal: PAGE_PADDING, paddingVertical: space[3], alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: 11, minHeight: 58 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  check: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.text, borderColor: colors.text },
  creditFooter: { paddingTop: space[6], paddingBottom: space[2], alignItems: 'center' },
}));
