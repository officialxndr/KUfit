import { useCallback, useState } from 'react';
import { View, Alert } from 'react-native';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';

import { StepperField } from '@/components/StepperField';
import { SwipeToDelete } from '@/components/SwipeToDelete';
import { FsText, Button, Row } from '@/components/ui';
import { FormPage, NameInput } from '@/components/ui/form';
import { foodRepo } from '@/lib/repositories/FoodRepo';
import { colors, space } from '@/theme/tokens';
import type { SavedMealItem } from '@/types';

/** Edit a saved meal (A5): rename, adjust each item's servings, or remove items. */
export default function SavedMealEditor() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [name, setName] = useState('');
  const [items, setItems] = useState<SavedMealItem[]>([]);
  const [missing, setMissing] = useState(false);

  const reload = useCallback(() => {
    if (!id) return;
    const meal = foodRepo.getSavedMeal(id);
    if (!meal) { setMissing(true); return; }
    setName(meal.name);
    setItems(foodRepo.getSavedMealItems(id));
  }, [id]);
  useFocusEffect(reload);

  const total = items.reduce((s, it) => s + it.calories * it.servingQty, 0);

  const commitName = () => {
    const n = name.trim();
    if (id && n) foodRepo.renameSavedMeal(id, n);
  };

  const setQty = (itemId: string, qty: number) => {
    const q = Math.max(0.25, Math.round(qty * 100) / 100);
    foodRepo.updateSavedMealItem(itemId, q);
    setItems((prev) => prev.map((it) => (it.id === itemId ? { ...it, servingQty: q } : it)));
  };

  const removeItem = (it: SavedMealItem) => {
    foodRepo.removeSavedMealItem(it.id);
    const next = items.filter((x) => x.id !== it.id);
    setItems(next);
    if (next.length === 0 && id) {
      // An empty saved meal is useless — offer to delete the whole thing.
      Alert.alert('Nothing left in it', 'Delete this saved meal too?', [
        { text: 'Keep', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => { foodRepo.deleteSavedMeal(id); router.back(); } },
      ]);
    }
  };

  if (missing) {
    return <FormPage title="Saved meal" onClose={() => router.back()}><FsText variant="body">This meal was deleted.</FsText></FormPage>;
  }

  const close = () => { commitName(); router.back(); };
  return (
    <FormPage title="Edit meal" onClose={close} footer={<Button title="Done" onPress={close} />}>
      <NameInput value={name} onChangeText={setName} onBlur={commitName} onSubmitEditing={commitName} placeholder="Name it" returnKeyType="done" />
      <FsText variant="body" style={{ color: colors.muted, marginBottom: space[3] }}>
        {Math.round(total)} calories from {items.length} {items.length === 1 ? 'food' : 'foods'}
      </FsText>
      {items.map((it, i) => (
        <SwipeToDelete key={it.id} marginBottom={0} onDelete={() => removeItem(it)} confirmTitle="Remove it from this meal?" confirmMessage={`“${it.name}” will be taken out.`}>
          <View style={{ backgroundColor: colors.bg }}>
            <Row
              first={i === 0}
              title={it.name}
              sub={`${Math.round(it.calories * it.servingQty)} calories`}
              right={<StepperField value={it.servingQty} decimals={2} step={1} min={0.25} max={99} onCommit={(q) => setQty(it.id, q)} />}
            />
          </View>
        </SwipeToDelete>
      ))}
      <FsText variant="caption" style={{ marginTop: space[3] }}>
        Swipe a food left to remove it. To add one, log the whole meal and save it again.
      </FsText>
    </FormPage>
  );
}
