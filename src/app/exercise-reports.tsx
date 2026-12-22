import { useCallback, useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { ModalHeader } from '@/components/ModalHeader';
import { SearchField } from '@/components/mono';
import { FsText, Row } from '@/components/ui';
import { isoLocalDay, shortDate } from '@/lib/date';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { colors, PAGE_PADDING, space, themedStyles, pageGlow } from '@/theme/tokens';

export default function ExerciseReports() {
  const router = useRouter();
  const [items, setItems] = useState<ReturnType<typeof workoutRepo.getExercisesWithHistory>>([]);
  const [query, setQuery] = useState('');

  const refresh = useCallback(() => setItems(workoutRepo.getExercisesWithHistory()), []);
  useFocusEffect(refresh);

  const q = query.trim().toLowerCase();
  const filtered = useMemo(() => (q ? items.filter((i) => i.name.toLowerCase().includes(q)) : items), [items, q]);

  return (
    <View style={styles.screen}>
      <ModalHeader title="Exercise progress" onClose={() => router.back()} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {items.length === 0 ? (
          <FsText variant="body" style={{ marginTop: space[4] }}>Finish a workout and each exercise in it gets its own progress page here.</FsText>
        ) : (
          <>
            {items.length > 8 && <SearchField value={query} onChangeText={setQuery} placeholder="Search your exercises" style={{ marginBottom: space[2] }} />}
            {filtered.map((e, i) => (
              <Row
                key={e.id}
                first={i === 0}
                title={e.name}
                sub={`${e.sessions} ${e.sessions === 1 ? 'workout' : 'workouts'}, last on ${shortDate(isoLocalDay(new Date(e.lastAt)))}`}
                chevron
                onPress={() => router.push({ pathname: '/exercise-progress', params: { id: e.id } })}
              />
            ))}
            {!filtered.length && <FsText variant="caption">Nothing matches “{query}”.</FsText>}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, ...pageGlow() },
  body: { paddingHorizontal: PAGE_PADDING, paddingTop: space[2], paddingBottom: 60, width: '100%', maxWidth: 720, alignSelf: 'center' },
}));
