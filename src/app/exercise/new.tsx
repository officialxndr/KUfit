import { useEffect, useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView, Alert } from 'react-native';
import { useRouter } from 'expo-router';

import { ExerciseDemo } from '@/components/ExerciseDemo';
import { ModalHeader } from '@/components/ModalHeader';
import { FsText, Button, Chip } from '@/components/ui';
import { TextInput } from '@/components/ui/Text';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { colors, PAGE_PADDING, radius, space, themedStyles, pageGlow } from '@/theme/tokens';
import type { Exercise } from '@/types';

const COMMON_EQUIPMENT = ['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight', 'Kettlebell', 'Band', 'Smith Machine'];

export default function NewExercise() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [muscle, setMuscle] = useState('');
  const [equipment, setEquipment] = useState('');
  const [description, setDescription] = useState('');
  const muscles = useMemo(() => workoutRepo.getDistinctMuscleGroups().slice(0, 10), []);

  // The figure tries the movement out as you describe it.
  const [preview, setPreview] = useState<Exercise | null>(null);
  useEffect(() => {
    const n = name.trim();
    const t = setTimeout(() => setPreview(n.length < 4 || !equipment ? null : {
      id: `${n}|${equipment}|${muscle}`, name: n, equipment, muscleGroup: muscle || null, musclesPrimary: [], musclesSecondary: [], instructions: [], tips: [],
    } as unknown as Exercise), 700);
    return () => clearTimeout(t);
  }, [name, equipment, muscle]);

  const save = () => {
    if (!name.trim()) return Alert.alert('Give it a name first');
    workoutRepo.createCustomExercise({
      name: name.trim(),
      muscleGroup: muscle.trim() || null,
      equipment: equipment.trim() || null,
      description: description.trim() || null,
    });
    router.back();
  };

  return (
    <View style={styles.screen}>
      <ModalHeader title="New exercise" onClose={() => router.back()} right={<Button small title="Save" onPress={save} />} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <TextInput value={name} onChangeText={setName} placeholder="Name it" placeholderTextColor={colors.muted} style={styles.name} accessibilityLabel="Name" autoCapitalize="words" />
        {!!preview && <ExerciseDemo exercise={preview} height={260} />}

        <Pick label="Equipment" value={equipment} onChange={setEquipment} options={COMMON_EQUIPMENT} />
        <Pick label="Muscles" value={muscle} onChange={setMuscle} options={muscles} />

        <FsText variant="h2" style={styles.label}>How to do it</FsText>
        <TextInput value={description} onChangeText={setDescription} placeholder="Optional" placeholderTextColor={colors.muted} multiline style={[styles.input, { minHeight: 96, textAlignVertical: 'top' }]} />
      </ScrollView>
    </View>
  );
}

function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: string[] }) {
  return (
    <>
      <FsText variant="h2" style={styles.label}>{label}</FsText>
      <View style={styles.chips}>
        {options.map((o) => <Chip key={o} label={o} selected={value === o} onPress={() => onChange(value === o ? '' : o)} />)}
      </View>
      <TextInput value={options.includes(value) ? '' : value} onChangeText={onChange} placeholder="Something else" placeholderTextColor={colors.muted} style={styles.input} accessibilityLabel={`${label}, something else`} />
    </>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, ...pageGlow() },
  body: { paddingHorizontal: PAGE_PADDING, paddingTop: space[2], paddingBottom: 120, width: '100%', maxWidth: 720, alignSelf: 'center' },
  name: { fontSize: 36, lineHeight: 44, color: colors.text, paddingVertical: 4 },
  label: { marginTop: space[6], marginBottom: space[3] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: space[2] },
  input: { backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 13, color: colors.text, fontSize: 15 },
}));
