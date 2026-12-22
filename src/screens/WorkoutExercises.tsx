import { memo, useCallback, useMemo, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text, TextInput } from '@/components/ui/Text';
import { useRouter, useFocusEffect } from 'expo-router';
import { ChevronDown, Plus, Search } from 'lucide-react-native';

import { Button, FsText, IconButton, Row } from '@/components/ui';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { type } from '@/theme/text';
import { colors, radius, space, themedStyles } from '@/theme/tokens';
import type { Exercise } from '@/types';

const MINE = '__mine';

export function WorkoutExercises() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  // "My exercises" defaults open; muscle groups start collapsed.
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ [MINE]: true });
  const [all, setAll] = useState<Exercise[]>([]);

  // Reload on focus so newly created / deleted custom exercises show up immediately.
  useFocusEffect(useCallback(() => { setAll(workoutRepo.getAllExercises()); }, []));

  const customs = useMemo(() => all.filter((e) => e.isCustom), [all]);
  const groups = useMemo(() => {
    const map = new Map<string, Exercise[]>();
    for (const ex of all) {
      const key = ex.muscleGroup || 'Other';
      const list = map.get(key);
      if (list) list.push(ex);
      else map.set(key, [ex]);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [all]);

  const q = query.trim().toLowerCase();
  const matches = q ? all.filter((e) => `${e.name} ${e.muscleGroup ?? ''} ${e.equipment ?? ''}`.toLowerCase().includes(q)).slice(0, 60) : [];

  const toggle = (k: string) => setExpanded((e) => ({ ...e, [k]: !e[k] }));
  const open = (ex: Exercise) => router.push(`/exercise/${ex.id}`);

  return (
    <>
      <View style={styles.topRow}>
        <View style={styles.searchRow}>
          <Search color={colors.muted} size={16} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search exercises…"
            placeholderTextColor={colors.muted}
            style={styles.searchInput}
          />
        </View>
        <IconButton icon={Plus} label="New exercise" tone="ink" size={46} onPress={() => router.push('/exercise/new')} />
      </View>

      {q ? (
        matches.length === 0
          ? <FsText variant="caption">Nothing matches “{query}”. Try a muscle or machine name.</FsText>
          : matches.map((ex, i) => <ExerciseRow key={ex.id} ex={ex} first={i === 0} onPress={() => open(ex)} />)
      ) : (
        <>
          {customs.length > 0 && <Group name="My exercises" list={customs} open={!!expanded[MINE]} onToggle={() => toggle(MINE)} onOpen={open} />}
          {groups.map(([muscle, list]) => (
            <Group key={muscle} name={muscle} list={list} open={!!expanded[muscle]} onToggle={() => toggle(muscle)} onOpen={open} />
          ))}
        </>
      )}
    </>
  );
}

const ExerciseRow = memo(function ExerciseRow({ ex, first, onPress, hideMuscle }: { ex: Exercise; first?: boolean; onPress: () => void; hideMuscle?: boolean }) {
  return (
    <Row
      first={first}
      title={ex.name}
      sub={[hideMuscle ? null : ex.muscleGroup, ex.equipment].filter(Boolean).join(', ') || null}
      onPress={onPress}
      chevron
    />
  );
});

/** Big muscle groups hold a few hundred exercises, so they reveal in steps. */
const STEP = 40;
function Group({ name, list, open, onToggle, onOpen }: { name: string; list: Exercise[]; open: boolean; onToggle: () => void; onOpen: (e: Exercise) => void }) {
  const [shown, setShown] = useState(STEP);
  return (
    <View style={styles.group}>
      <Pressable style={styles.groupHead} onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }}>
        <Text style={[type.h2, { flex: 1, color: open ? colors.primary : colors.text }]}>{name}</Text>
        <FsText variant="caption">{list.length}</FsText>
        <View style={{ transform: [{ rotate: open ? '0deg' : '-90deg' }] }}><ChevronDown color={colors.muted} size={18} /></View>
      </Pressable>
      {open && list.slice(0, shown).map((ex) => <ExerciseRow key={ex.id} ex={ex} hideMuscle onPress={() => onOpen(ex)} />)}
      {open && list.length > shown && <Button variant="soft" small title={`Show ${Math.min(STEP, list.length - shown)} more`} onPress={() => setShown((n) => n + STEP)} style={{ marginVertical: space[3] }} />}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginBottom: space[3] },
  searchRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[2], backgroundColor: colors.surface, borderRadius: radius.full, paddingHorizontal: 16 },
  searchInput: { flex: 1, color: colors.text, paddingVertical: 12, fontSize: 15 },
  group: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 58 },
}));
