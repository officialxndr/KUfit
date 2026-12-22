import { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { TextInput } from '@/components/ui/Text';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { FsText, Button } from '@/components/ui';
import { FormPage, NameInput, NumberTile } from '@/components/ui/form';
import { foodRepo } from '@/lib/repositories/FoodRepo';
import { useNavStore } from '@/stores/navStore';
import { colors, space, themedStyles } from '@/theme/tokens';
import type { MealType } from '@/types';
import { todayLocal } from '@/lib/date';

const MEAL_LABEL: Record<MealType, string> = { BREAKFAST: 'Breakfast', LUNCH: 'Lunch', DINNER: 'Dinner', SNACK: 'Snacks' };

/**
 * Quick-add (A3): log a bare calorie number (+ optional macros) without picking a
 * food — for restaurant meals / estimates. Saves a custom `food_logs` row.
 */
export default function QuickAdd() {
  const router = useRouter();
  const params = useLocalSearchParams<{ meal?: MealType; date?: string }>();
  const meal = (params.meal ?? 'SNACK') as MealType;
  const date = params.date ?? todayLocal();

  const [name, setName] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');

  const num = (v: string) => (v.trim() === '' ? 0 : Number(v.replace(',', '.')) || 0);
  const cal = num(calories);
  const canSave = cal > 0;

  const save = () => {
    if (!canSave) return;
    foodRepo.addLog({
      date,
      meal,
      servingQty: 1,
      custom: { name: name.trim() || 'Quick add', calories: cal, protein: num(protein), carbs: num(carbs), fat: num(fat) },
    });
    // Land back on the Food → Today tab so the new entry is visible.
    useNavStore.getState().setSection('food', 'today');
    router.back();
  };

  return (
    <FormPage title={`Quick add to ${MEAL_LABEL[meal].toLowerCase()}`} onClose={() => router.back()} footer={<Button title="Add" onPress={save} disabled={!canSave} />}>
      <View style={styles.hero}>
        <TextInput
          value={calories} onChangeText={setCalories} placeholder="0" placeholderTextColor={colors.border} keyboardType="number-pad"
          autoFocus accessibilityLabel="Calories" maxLength={5} style={styles.heroInput}
        />
        <FsText variant="h2" style={{ color: colors.muted }}>calories</FsText>
      </View>
      <NameInput value={name} onChangeText={setName} placeholder="Name it" style={{ fontSize: 24 }} returnKeyType="done" />
      <View style={{ flexDirection: 'row', gap: space[2], marginTop: space[3] }}>
        <NumberTile label="Protein" value={protein} onChangeText={setProtein} unit="g" size={28} style={styles.tile} />
        <NumberTile label="Carbs" value={carbs} onChangeText={setCarbs} unit="g" size={28} style={styles.tile} />
        <NumberTile label="Fat" value={fat} onChangeText={setFat} unit="g" size={28} style={styles.tile} />
      </View>
      <FsText variant="caption" style={{ marginTop: space[2] }}>Only the calories are needed.</FsText>
    </FormPage>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'baseline', gap: space[2] },
  heroInput: { flex: 1, minWidth: 0, color: colors.text, fontSize: 100, letterSpacing: -3, paddingVertical: 0, paddingHorizontal: 0 },
  tile: { paddingHorizontal: 14 },
}));
