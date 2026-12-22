import { useCallback, useEffect, useRef, useState } from 'react';
import { View, ActivityIndicator, Keyboard } from 'react-native';
import { useRouter } from 'expo-router';
import { Plus, ScanLine } from 'lucide-react-native';

import { FsText, IconButton, Row, Segmented } from '@/components/ui';
import { SearchField } from '@/components/mono';
import { FoodQuantitySheet } from '@/components/FoodQuantitySheet';
import { searchFood, ensureFoodItem, type FoodCandidate } from '@/lib/foodSearch';
import { useMealSelection } from '@/lib/mealSelection';
import { onMainScrollNearEnd } from '@/lib/appScroll';
import { foodRepo } from '@/lib/repositories/FoodRepo';
import { colors, space } from '@/theme/tokens';
import type { MealType } from '@/types';
import { todayLocal } from '@/lib/date';

const today = todayLocal;
const MEALS: { key: MealType; label: string }[] = [
  { key: 'BREAKFAST', label: 'Breakfast' },
  { key: 'LUNCH', label: 'Lunch' },
  { key: 'DINNER', label: 'Dinner' },
  { key: 'SNACK', label: 'Snacks' },
];

/**
 * Food → Search sub-tab: look up any food (local-first + Open Food Facts) to view
 * its full breakdown or quick-log it to today. Reuses `searchFood` + the shared
 * `FoodQuantitySheet`. (Batch B will fold favorites/recent tabs in here.)
 */
export function FoodSearch() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<FoodCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [meal, setMeal] = useMealSelection();
  const [selected, setSelected] = useState<FoodCandidate | null>(null);
  const [favActive, setFavActive] = useState(false);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Pagination state in refs so the scroll-end listener reads it without re-subscribing.
  const qRef = useRef('');
  const pageRef = useRef(1);
  const hasMoreRef = useRef(false);
  const loadingMoreRef = useRef(false);

  const pick = (item: FoodCandidate) => {
    Keyboard.dismiss();
    setFavActive(!!item.isFavorite);
    // Carry the item's last-logged amount + unit so the sheet can prefill it.
    const existing = item.localId
      ? foodRepo.getFoodItemById(item.localId)
      : item.barcode ? foodRepo.getFoodItemByBarcode(item.barcode) : null;
    setSelected({ ...item, details: item.details ?? existing?.details ?? null, lastAmount: existing?.lastAmount ?? null, lastUnit: existing?.lastUnit ?? null });
  };
  const toggleFav = () => {
    if (!selected) return;
    const id = selected.localId ?? ensureFoodItem(selected);
    selected.localId = id;
    foodRepo.toggleFavorite(id);
    selected.isFavorite = !selected.isFavorite;
    setFavActive((v) => !v);
  };

  // Live, debounced search (page 1). Recent foods show while the query is too short.
  useEffect(() => {
    if (debounce.current) clearTimeout(debounce.current);
    qRef.current = q;
    pageRef.current = 1;
    hasMoreRef.current = false;
    if (q.trim().length < 2) {
      setResults(foodRepo.getRecentFoodItems(10).map((fi) => ({
        ...fi, localId: fi.id, barcode: fi.barcode ?? null, brand: fi.brand ?? null,
        fiber: fi.fiber ?? null, sugar: fi.sugar ?? null, sodium: fi.sodium ?? null,
        saturatedFat: fi.saturatedFat ?? null, details: fi.details ?? null,
      })));
      setLoading(false);
      return;
    }
    setLoading(true);
    debounce.current = setTimeout(async () => {
      const { items, hasMore } = await searchFood(q, 1);
      if (qRef.current !== q) return; // a newer keystroke superseded this query
      hasMoreRef.current = hasMore;
      setResults(items);
      setLoading(false);
    }, 350);
    return () => { if (debounce.current) clearTimeout(debounce.current); };
  }, [q]);

  // Infinite scroll: append the next OFF page when the shell scroll nears the bottom.
  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current || !hasMoreRef.current || qRef.current.trim().length < 2) return;
    const activeQ = qRef.current;
    const next = pageRef.current + 1;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    const { items, hasMore } = await searchFood(activeQ, next);
    if (qRef.current === activeQ) {
      pageRef.current = next;
      hasMoreRef.current = hasMore;
      setResults((prev) => {
        const seen = new Set(prev.map((p) => p.barcode || p.name.toLowerCase()));
        return [...prev, ...items.filter((it) => !seen.has(it.barcode || it.name.toLowerCase()))];
      });
    }
    loadingMoreRef.current = false;
    setLoadingMore(false);
  }, []);

  useEffect(() => onMainScrollNearEnd(loadMore), [loadMore]);

  const logSelected = (qty: number, entry: { amount: number; unit: string }) => {
    if (!selected) return;
    const id = ensureFoodItem(selected);
    foodRepo.addLog({ date: today(), meal, foodItemLocalId: id, servingQty: qty });
    foodRepo.setFoodItemLastEntry(id, entry.amount, entry.unit);
    setSelected(null);
  };

  return (
    <>
      <View style={{ flexDirection: 'row', gap: space[2], marginBottom: space[3] }}>
        <SearchField value={q} onChangeText={setQ} placeholder="Search foods" style={{ flex: 1 }} />
        <IconButton icon={ScanLine} label="Scan a barcode" tone="ink" size={48} onPress={() => router.push({ pathname: '/add-food', params: { meal, date: today(), scan: '1' } })} />
      </View>
      <Segmented options={MEALS} value={meal} onChange={setMeal} style={{ marginBottom: space[4] }} />

      {loading && <ActivityIndicator color={colors.primary} style={{ marginTop: space[4] }} />}
      {q.trim().length < 2 && results.length > 0 && <FsText variant="caption" style={{ marginBottom: 2 }}>Recent</FsText>}
      {!loading && results.length === 0 && (
        <FsText variant="body" style={{ marginTop: space[4], color: colors.muted }}>
          {q.trim().length < 2 ? 'Search for any food. The ones you use show up here.' : 'No matches. Try fewer words, or scan the barcode.'}
        </FsText>
      )}

      {!loading && results.map((item, i) => (
        <Row
          key={(item.localId ?? item.barcode ?? item.name) + i}
          first={i === 0}
          title={item.name}
          sub={[item.brand, `${item.servingSize} ${item.servingUnit}`, item.isCustom && 'yours'].filter(Boolean).join(', ')}
          value={String(Math.round(item.calories))}
          onPress={() => pick(item)}
          right={<Plus color={colors.primary} size={20} />}
        />
      ))}

      {loadingMore && <ActivityIndicator color={colors.primary} style={{ marginVertical: space[3] }} />}

      <FoodQuantitySheet
        food={selected}
        date={today()}
        favorite={selected ? { active: favActive, onToggle: toggleFav } : undefined}
        onSubmit={logSelected}
        onClose={() => setSelected(null)}
      />
    </>
  );
}
