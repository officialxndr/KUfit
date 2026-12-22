import { useCallback, useMemo, useState } from 'react';
import { View, Alert } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Plus, Trash2, Pencil, Star } from 'lucide-react-native';

import { FsText, Button, IconButton, Row } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { SearchField } from '@/components/mono';
import { KebabMenu } from '@/components/KebabMenu';
import { FoodQuantitySheet, type SheetFood } from '@/components/FoodQuantitySheet';
import { foodRepo } from '@/lib/repositories/FoodRepo';
import { type } from '@/theme/text';
import { colors, space } from '@/theme/tokens';
import type { MealType, Recipe } from '@/types';
import { todayLocal } from '@/lib/date';

const today = todayLocal;
const MEALS: { key: MealType; label: string }[] = [
  { key: 'BREAKFAST', label: 'Breakfast' },
  { key: 'LUNCH', label: 'Lunch' },
  { key: 'DINNER', label: 'Dinner' },
  { key: 'SNACK', label: 'Snacks' },
];

/** Recipe library — reads saved recipes; calories and macros are per serving. */
export function FoodRecipes() {
  const router = useRouter();
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [query, setQuery] = useState('');

  const refresh = useCallback(() => setRecipes(foodRepo.getRecipes()), []);
  useFocusEffect(refresh);

  const filtered = recipes.filter((r) => r.name.toLowerCase().includes(query.toLowerCase()));

  // Recipe preview/log via the shared rich sheet (full ingredient-aggregated breakdown).
  const [selected, setSelected] = useState<Recipe | null>(null);
  const [favActive, setFavActive] = useState(false);
  const openRecipe = (r: Recipe) => { setFavActive(!!r.isFavorite); setSelected(r); };
  const toggleRecipeFav = () => {
    if (!selected) return;
    foodRepo.toggleRecipeFavorite(selected.id);
    selected.isFavorite = !selected.isFavorite;
    setFavActive((v) => !v);
    refresh();
  };
  const sheetFood = useMemo<SheetFood | null>(() => {
    if (!selected?.nutrition) return null;
    const b = foodRepo.getRecipeBreakdown(selected.id);
    const n = selected.nutrition;
    return {
      name: selected.name,
      brand: `${selected.servings} serving${selected.servings > 1 ? 's' : ''}, recipe`,
      // A gram-weighted serving lets the sheet offer a `g` unit; otherwise it's abstract "1 serving".
      servingSize: selected.servingWeightG ?? 1,
      servingUnit: selected.servingWeightG ? 'g' : 'serving',
      calories: n.perServingCalories,
      protein: n.perServingProtein,
      carbs: n.perServingCarbs,
      fat: n.perServingFat,
      fiber: b?.core.fiber ?? null,
      sugar: b?.core.sugar ?? null,
      sodium: b?.core.sodium ?? null,
      saturatedFat: b?.core.saturatedFat ?? null,
      details: b?.details ?? null,
    };
  }, [selected]);

  const logServing = (qty: number) => {
    const r = selected;
    setSelected(null);
    if (!r) return;
    Alert.alert(`Log "${r.name}"`, 'Add to which meal?', [
      ...MEALS.map((m) => ({
        text: m.label,
        onPress: () => foodRepo.addLog({ date: today(), meal: m.key, recipeLocalId: r.id, servingQty: qty }),
      })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  };

  const remove = (r: Recipe) => {
    Alert.alert('Delete recipe?', `Remove "${r.name}"? This can't be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { foodRepo.deleteRecipe(r.id); refresh(); } },
    ]);
  };

  return (
    <>
      <View style={{ flexDirection: 'row', gap: space[2], marginBottom: space[3] }}>
        <SearchField value={query} onChangeText={setQuery} placeholder="Search recipes" style={{ flex: 1 }} />
        <IconButton icon={Plus} label="New recipe" tone="ink" size={48} onPress={() => router.push('/recipe/new')} />
      </View>

      {filtered.length === 0 ? (
        <View style={{ paddingVertical: space[8] }}>
          <Text style={type.display}>{recipes.length === 0 ? 'Cook once, log in a tap' : 'No matches'}</Text>
          <FsText variant="body" style={{ color: colors.muted, marginTop: 6 }}>
            {recipes.length === 0 ? 'Add what goes in a dish and Hale works out each serving.' : 'Try a different word.'}
          </FsText>
          {recipes.length === 0 && <Button title="New recipe" icon={Plus} onPress={() => router.push('/recipe/new')} style={{ marginTop: space[5], alignSelf: 'flex-start' }} />}
        </View>
      ) : (
        filtered.map((r, i) => {
          const n = r.nutrition;
          return (
            <Row
              key={r.id}
              first={i === 0}
              title={r.name}
              sub={[
                n && `${Math.round(n.perServingProtein)}P  ${Math.round(n.perServingCarbs)}C  ${Math.round(n.perServingFat)}F`,
                `${r.servings} serving${r.servings > 1 ? 's' : ''}${r.servingWeightG ? ` of ${Math.round(r.servingWeightG)} g` : ''}`,
              ].filter(Boolean).join(',  ')}
              onPress={() => openRecipe(r)}
              right={
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {r.isFavorite && <Star color={colors.primary} size={14} fill={colors.primary} />}
                  {n && <Text style={type.h2}>{Math.round(n.perServingCalories)}</Text>}
                  <KebabMenu
                    size={18}
                    items={[
                      { icon: Pencil, label: 'Edit', onPress: () => router.push({ pathname: '/recipe/new', params: { id: r.id } }) },
                      { icon: Trash2, label: 'Delete', danger: true, onPress: () => remove(r) },
                    ]}
                  />
                </View>
              }
            />
          );
        })
      )}

      <FoodQuantitySheet
        food={sheetFood}
        date={today()}
        submitLabel="Log it"
        favorite={selected ? { active: favActive, onToggle: toggleRecipeFav } : undefined}
        onSubmit={logServing}
        onClose={() => setSelected(null)}
      />
    </>
  );
}
