import { useState } from 'react';
import { View, StyleSheet, Image, Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Camera } from 'lucide-react-native';

import { BlockLoader } from '@/components/anim/BlockLoader';
import { FsText, Button, Segmented } from '@/components/ui';
import { FormPage, NameInput, NumberTile } from '@/components/ui/form';
import { foodRepo } from '@/lib/repositories/FoodRepo';
import { estimateMeal } from '@/lib/mealVision';
import { canEstimateMeals, resolveAiConfig } from '@/lib/llm/visionProviders';
import { getModel } from '@/lib/llm/models';
import { useMealSelection } from '@/lib/mealSelection';
import { useSettingsStore } from '@/stores/settingsStore';
import { useNavStore } from '@/stores/navStore';
import { colors, radius, space, themedStyles } from '@/theme/tokens';
import type { MealType } from '@/types';
import { todayLocal } from '@/lib/date';

const today = todayLocal;
const MEALS: { key: MealType; label: string }[] = [
  { key: 'BREAKFAST', label: 'Breakfast' }, { key: 'LUNCH', label: 'Lunch' },
  { key: 'DINNER', label: 'Dinner' }, { key: 'SNACK', label: 'Snacks' },
];

/**
 * AI meal estimate (experimental): snap/pick a photo of a plate of food → the on-device
 * vision model guesses the dish + total calories/macros → review/edit → log it. A "test
 * how it works" feature; estimates are approximate, so the fields stay editable.
 */
export default function EstimateMeal() {
  const router = useRouter();
  const params = useLocalSearchParams<{ date?: string }>();
  const date = params.date ?? today();
  const profile = useSettingsStore((s) => s.profile);
  const cfg = resolveAiConfig(profile);
  const aiReady = canEstimateMeals(cfg);
  const isThinking = profile.aiProvider === 'device' && getModel(profile.aiModelId)?.reasoning === 'always';

  const [meal, setMeal] = useMealSelection();
  const [phase, setPhase] = useState<'capture' | 'review'>('capture');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  const [name, setName] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');

  const num = (v: string) => (v.trim() === '' ? 0 : Number(v.replace(',', '.')) || 0);

  const run = async (uri: string) => {
    setPhotoUri(uri);
    setProcessing(true);
    const { estimate, raw, error } = await estimateMeal(uri, cfg);
    setProcessing(false);
    if (error || !estimate) {
      Alert.alert('That didn’t work', error ?? `The model’s answer had no usable numbers. Try another photo.${raw ? `\n\n${raw.slice(0, 200)}` : ''}`);
      return;
    }
    setName(estimate.name);
    setCalories(String(estimate.calories));
    setProtein(String(estimate.protein));
    setCarbs(String(estimate.carbs));
    setFat(String(estimate.fat));
    setPhase('review');
  };

  const pick = async (source: 'camera' | 'library') => {
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) { Alert.alert('Camera needed', 'Allow the camera in your phone’s settings to take a photo.'); return; }
      }
      const res = source === 'camera'
        ? await ImagePicker.launchCameraAsync({ quality: 0.8 })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.8 });
      if (res.canceled || !res.assets?.[0]?.uri) return;
      await run(res.assets[0].uri);
    } catch (e) {
      Alert.alert('Photo failed', String((e as Error)?.message ?? e));
    }
  };

  const save = () => {
    if (num(calories) <= 0) { Alert.alert('Add calories', 'Type a number to add this meal.'); return; }
    foodRepo.addLog({
      date, meal, servingQty: 1,
      custom: { name: name.trim() || 'Estimated meal', calories: num(calories), protein: num(protein), carbs: num(carbs), fat: num(fat) },
    });
    useNavStore.getState().setSection('food', 'today');
    router.back();
  };

  const reviewing = phase === 'review' && !processing;
  return (
    <FormPage
      title="Estimate a meal"
      onClose={() => router.back()}
      footer={reviewing ? <Button title="Add" onPress={save} /> : processing ? undefined : (
        <View style={{ gap: space[2] }}>
          {aiReady ? (
            <>
              <Button title="Take a photo" icon={Camera} onPress={() => pick('camera')} />
              <Button title="Pick a photo" variant="soft" onPress={() => pick('library')} />
            </>
          ) : (
            <Button title="Set up AI" onPress={() => router.replace('/settings/ai')} />
          )}
        </View>
      )}
    >
      {photoUri && <Image source={{ uri: photoUri }} style={styles.photo} resizeMode="cover" />}
      {processing ? (
        <View style={{ paddingVertical: space[5], gap: space[3], alignItems: 'flex-start' }}>
          <BlockLoader />
          <FsText variant="display">Working out what’s on your plate</FsText>
          {isThinking && <FsText variant="body" style={{ color: colors.muted }}>This model thinks first, so it takes a bit longer.</FsText>}
        </View>
      ) : reviewing ? (
        <View style={{ marginTop: space[3] }}>
          <NameInput value={name} onChangeText={setName} placeholder="Name it" />
          <NumberTile label="Calories" value={calories} onChangeText={setCalories} size={64} style={{ flex: undefined, marginTop: space[2] }} />
          <View style={{ flexDirection: 'row', gap: space[2], marginTop: space[2], marginBottom: space[3] }}>
            <NumberTile label="Protein" value={protein} onChangeText={setProtein} unit="g" size={28} style={styles.tight} />
            <NumberTile label="Carbs" value={carbs} onChangeText={setCarbs} unit="g" size={28} style={styles.tight} />
            <NumberTile label="Fat" value={fat} onChangeText={setFat} unit="g" size={28} style={styles.tight} />
          </View>
          <Segmented options={MEALS} value={meal} onChange={setMeal} />
          <FsText variant="caption" style={{ marginTop: space[3] }}>
            It’s a guess from one photo, so change whatever looks off.{profile.aiProvider !== 'remote' ? ' The photo stayed on your phone.' : ''}
          </FsText>
          <Button title="Use another photo" variant="ghost" onPress={() => { setPhase('capture'); setPhotoUri(null); }} style={{ marginTop: space[2] }} />
        </View>
      ) : (
        <View style={{ marginTop: space[4] }}>
          <FsText variant="display">{aiReady ? 'Show it your plate' : 'This needs an AI model'}</FsText>
          <FsText variant="body" style={{ color: colors.muted, marginTop: space[2] }}>
            {aiReady
              ? 'One photo from above works best. You get a guess at the calories and macros, and can change it before it’s added.'
              : profile.aiProvider === 'apple'
                ? 'Apple Intelligence can look at photos from iOS 27. Until then, download a model or connect your own service in Settings under AI.'
                : 'Pick one in Settings under AI.'}
          </FsText>
        </View>
      )}
    </FormPage>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.xl, backgroundColor: colors.surface },
  tight: { paddingHorizontal: 14 },
}));
