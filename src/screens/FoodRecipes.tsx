import { useCallback, useState } from 'react';
import { View, Alert } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Plus, Trash2, Pencil, Star } from 'lucide-react-native';

import { FsText, Button, IconButton, Row } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { SearchField } from '@/components/mono';
import { KebabMenu } from '@/components/KebabMenu';
import { foodRepo } from '@/lib/repositories/FoodRepo';
import { type } from '@/theme/text';
import { colors, space } from '@/theme/tokens';
import type { Recipe } from '@/types';

/** Recipe library — reads saved recipes; calories and macros are per serving. */
export function FoodRecipes() {
  const router = useRouter();
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [query, setQuery] = useState('');

  const refresh = useCallback(() => setRecipes(foodRepo.getRecipes()), []);
  useFocusEffect(refresh);

  const filtered = recipes.filter((r) => r.name.toLowerCase().includes(query.toLowerCase()));

  const openRecipe = (r: Recipe) => router.push({ pathname: '/recipe/log', params: { id: r.id } });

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
    </>
  );
}
