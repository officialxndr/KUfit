import { useEffect, useMemo, useState } from 'react';
import { Alert, BackHandler, View } from 'react-native';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { Check, Star } from 'lucide-react-native';

import { FoodBadgeRow, FoodDetailSections } from '@/components/FoodDetails';
import { Hero, MacroRow } from '@/components/mono';
import { StepperField } from '@/components/StepperField';
import { Button, FsText, IconButton, Row, SectionHeader, Segmented } from '@/components/ui';
import { ChoiceRow, FormPage, NumberRow } from '@/components/ui/form';
import { WeighRing } from '@/components/WeighRing';
import { WeighSource } from '@/components/WeighSource';
import { addDays, parseLocalDay, todayLocal } from '@/lib/date';
import { getMeta, setMeta } from '@/lib/db';
import { haptic } from '@/lib/haptics';
import { mealForTime } from '@/lib/mealSelection';
import {
  bowlServings, isWhole, nextUnweighed, quantityFor, servingsText, stepServings, sumNutrition, targetGrams, weighState,
} from '@/lib/recipeWeigh';
import { foodRepo } from '@/lib/repositories/FoodRepo';
import { useLayout } from '@/lib/useLayout';
import { useWeigher } from '@/lib/useWeigher';
import { colors, space } from '@/theme/tokens';
import type { MealType, Recipe, RecipeIngredient } from '@/types';

type Method = 'written' | 'weigh' | 'mixed';
/** pick a way → weigh each ingredient → what you made; or the whole pot → your bowl; or leftovers. */
type Step = 'pick' | 'weigh' | 'review' | 'pot' | 'bowl' | 'left';
type Leftover = ReturnType<typeof foodRepo.getLeftovers>[number];

const MEALS: { key: MealType; label: string }[] = [
  { key: 'BREAKFAST', label: 'Breakfast' }, { key: 'LUNCH', label: 'Lunch' }, { key: 'DINNER', label: 'Dinner' }, { key: 'SNACK', label: 'Snacks' },
];
/** Leftovers are offered for this many days. */
const KEEP_DAYS = 7;
const round = Math.round;
const grams = (n: number) => `${round(n).toLocaleString('en-US')} g`;
const KeepAwake = () => { useKeepAwake(); return null; };

/** Add a recipe to a meal: as written, weighed ingredient by ingredient, or one bowl out of a pot. */
export default function LogRecipe() {
  const router = useRouter();
  const navigation = useNavigation();
  const { width, tiny } = useLayout();
  const params = useLocalSearchParams<{ id: string; meal?: MealType; date?: string; from?: string }>();
  const date = params.date ?? todayLocal();

  const [recipe, setRecipe] = useState<Recipe | null>(() => foodRepo.getRecipesById([params.id]).get(params.id) ?? null);
  const [leftovers, setLeftovers] = useState(() => foodRepo.getLeftovers(params.id, addDays(todayLocal(), -KEEP_DAYS)));
  const more = useMemo(() => foodRepo.getRecipeBreakdown(params.id), [params.id]);

  const [step, setStep] = useState<Step>('pick');
  const [method, setMethod] = useState<Method>('written');
  const [meal, setMeal] = useState<MealType>(params.meal ?? mealForTime());
  /** Servings being made or, as written, eaten. */
  const [servings, setServings] = useState(1);
  /** Servings of what was made that are going in this meal. */
  const [mine, setMine] = useState(1);
  const [batch, setBatch] = useState<Leftover | null>(null);

  // Weighing each ingredient: grams by ingredient id. Not in here = not weighed, 0 = left out.
  const [done, setDone] = useState<Record<string, number>>({});
  const [current, setCurrent] = useState<string | null>(null);
  /** A finished one opened again: grams it starts from. Null while its saved weight is just shown. */
  const [reopened, setReopened] = useState<number | null>(null);
  const [stretch, setStretch] = useState(1);
  const [offer, setOffer] = useState<{ name: string; by: number; stretch: number } | null>(null);

  const [potTare, setPotTare] = useState('');
  const [batchG, setBatchG] = useState<number | null>(null);

  const items = useMemo(() => recipe?.ingredients ?? [], [recipe]);
  const item = items.find((i) => i.id === current) ?? null;
  const aim = (i: RecipeIngredient) => (recipe ? targetGrams(recipe, i, servings, stretch) : 0);
  const used = (i: RecipeIngredient) => done[i.id] ?? aim(i);

  // What the pot holds: a saved batch, the weighed ingredients, or the recipe as written.
  const weighed = method === 'weigh';
  const contents = items.map((i) => ({ food: i.foodItem, quantity: weighed ? quantityFor(i, used(i)) : i.quantity * (servings / (recipe?.servings || 1)) }));
  const inPot = batch ? batch.left : servings;
  const each = (() => {
    const n = batch?.recipe.nutrition;
    if (n) return { calories: n.perServingCalories, protein: n.perServingProtein, carbs: n.perServingCarbs, fat: n.perServingFat };
    const t = sumNutrition(contents);
    return { calories: t.calories / servings, protein: t.protein / servings, carbs: t.carbs / servings, fat: t.fat / servings };
  })();

  const frozen = !!item && item.id in done && reopened == null;
  const bowlAim = batchG ? (Math.min(mine, inPot) / inPot) * batchG : 0;
  const pour = step === 'pot' ? 2300 : step === 'bowl' ? bowlAim : item ? (aim(item) - (reopened ?? 0)) * (isWhole(item) ? 1.14 : 1) : 0;
  const scaling = step === 'weigh' || step === 'review' || step === 'pot' || step === 'bowl';
  const w = useWeigher(scaling, pour);
  const onScale = Math.max(0, w.grams ?? 0);

  const started = Object.keys(done).length > 0 || batchG != null;
  const back = () => {
    if (step === 'weigh') {
      if (Object.keys(done).length === 0) return setStep('pick');
      return Alert.alert('Stop weighing?', 'What you’ve weighed so far won’t be kept.', [
        { text: 'Keep going', style: 'cancel' },
        { text: 'Stop', style: 'destructive', onPress: () => { setDone({}); setStretch(1); setOffer(null); setReopened(null); setStep('pick'); } },
      ]);
    }
    if (step === 'review') return setStep('weigh');
    if (step === 'pot') { setBatchG(null); return setStep(batch ? 'left' : weighed ? 'review' : 'pick'); }
    if (step === 'bowl') { const known = !!batch?.recipe.servingWeightG; if (known) setBatchG(null); return setStep(known ? 'left' : 'pot'); }
    if (step === 'left') { setBatch(null); return setStep('pick'); }
    router.back();
  };
  // Swiping the page away or the phone's back button mustn't throw out half a weighed recipe.
  useEffect(() => { navigation.setOptions({ gestureEnabled: step === 'pick' && !started }); }, [navigation, step, started]);
  useEffect(() => {
    if (step === 'pick') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => sub.remove();
  });

  if (!recipe?.nutrition) return <FormPage title="Recipe" onClose={() => router.back()}><FsText variant="body">This recipe isn’t here anymore.</FsText></FormPage>;
  const mealName = MEALS.find((m) => m.key === meal)!.label.toLowerCase();
  const leave = () => (params.from === 'add' ? router.dismiss(2) : router.back());

  /** Keep what was made and log `eat` servings of it. Nothing to eat yet = just keep it as leftovers. */
  const finish = (eat: number) => {
    let id = batch?.recipe.id;
    if (id) { if (batchG) foodRepo.setBatchServingWeight(id, batchG / inPot); }
    else {
      id = foodRepo.createBatch(recipe, {
        date, servings, weightG: batchG,
        ingredients: contents.filter((c) => c.quantity > 0).map((c) => ({ foodItemLocalId: c.food.id, quantity: c.quantity })),
      });
    }
    if (eat > 0) foodRepo.addLog({ date, meal, recipeLocalId: id, servingQty: eat });
    haptic.success();
    leave();
  };

  // ── ingredients ───────────────────────────────────────────────────────────
  const open = (id: string | null) => { setCurrent(id); setReopened(null); };
  const save = (g: number) => {
    if (!item) return;
    const asked = aim(item);
    const next = { ...done, [item.id]: Math.round(g * 10) / 10 };
    setDone(next);
    const rest = nextUnweighed(items.map((i) => i.id), (id) => id in next, item.id);
    const by = asked > 0 ? g / asked : 1;
    setOffer(rest && g > 0 && isWhole(item) && Math.abs(by - 1) > 0.04 ? { name: item.foodItem.name, by, stretch: stretch * by } : null);
    w.zero();
    haptic.light();
    open(rest ?? item.id);
    if (!rest) { setMine(servings); setStep('review'); }
  };
  const mark = (whole: boolean) => {
    if (!item) return;
    foodRepo.setIngredientWhole(item.id, whole);
    setRecipe({ ...recipe, ingredients: items.map((i) => (i.id === item.id ? { ...i, whole } : i)) });
  };
  const start = () => {
    if (method === 'written') { foodRepo.addLog({ date, meal, recipeLocalId: recipe.id, servingQty: servings }); haptic.success(); return leave(); }
    if (weighed) { open(nextUnweighed(items.map((i) => i.id), (id) => id in done, null)); setStep('weigh'); }
    else { setMine(1); setStep('pot'); }
  };

  const mealPicker = <Segmented options={MEALS} value={meal} onChange={setMeal} style={{ marginTop: space[5] }} />;
  const ring = Math.min(tiny ? 220 : 250, width - 90);

  if (step === 'pick') {
    const n = recipe.nutrition;
    const title = method === 'written' ? 'Servings' : method === 'weigh' ? 'Servings to make' : 'Servings in the pot';
    const fav = () => { foodRepo.toggleRecipeFavorite(recipe.id); setRecipe({ ...recipe, isFavorite: !recipe.isFavorite }); };
    const pick = (m: Method) => { setMethod(m); setServings(m === 'mixed' ? recipe.servings : method === 'mixed' ? 1 : servings); };
    return (
      <FormPage
        title={recipe.name}
        onClose={back}
        back={params.from === 'add'}
        right={<IconButton icon={Star} tone={recipe.isFavorite ? 'accent' : 'soft'} label={recipe.isFavorite ? 'Remove from favorites' : 'Add to favorites'} onPress={fav} />}
        footer={<Button title={method === 'written' ? `Add to ${mealName}` : 'Start'} disabled={items.length === 0} onPress={start} />}
      >
        <Hero value={n.perServingCalories * servings} caption={servings === 1 ? 'calories in a serving' : `calories in ${servingsText(servings)}`} />
        <MacroRow items={[{ label: 'Protein', value: n.perServingProtein * servings }, { label: 'Carbs', value: n.perServingCarbs * servings }, { label: 'Fat', value: n.perServingFat * servings }]} />
        <Row
          first
          title={title}
          sub={`The recipe makes ${+recipe.servings.toFixed(2)}`}
          right={<StepperField value={servings} min={0.25} max={100} decimals={2} next={stepServings} onCommit={setServings} />}
        />
        <View style={{ marginTop: space[3] }} accessibilityRole="radiogroup">
          <ChoiceRow first title="As written" sub="Straight from the recipe" selected={method === 'written'} onPress={() => pick('written')} />
          <ChoiceRow title="Weigh as I make it" sub="Each ingredient on your scale, in any order" selected={method === 'weigh'} onPress={() => pick('weigh')} />
          <ChoiceRow title="Weigh my portion" sub="For soup, chili, pasta, anything mixed together" selected={method === 'mixed'} onPress={() => pick('mixed')} />
        </View>
        {leftovers.length > 0 && (
          <View style={{ marginTop: space[6] }}>
            <SectionHeader title="Leftovers" />
            {leftovers.map((l, i) => (
              <Row
                key={l.recipe.id}
                first={i === 0}
                title={`Made ${dayWord(l.date)}`}
                sub={`${servingsText(l.left)} left${l.recipe.servingWeightG ? `, ${grams(l.recipe.servingWeightG * l.left)}` : ''}`}
                onPress={() => { setBatch(l); setMine(Math.min(1, l.left)); setBatchG(null); setStep('left'); }}
                chevron
              />
            ))}
          </View>
        )}
        {mealPicker}
        <View style={{ marginTop: space[5] }}>
          <FoodBadgeRow details={more?.details} />
          <FoodDetailSections core={more?.core} details={more?.details} qty={servings} />
        </View>
      </FormPage>
    );
  }

  if (step === 'left' && batch) {
    return (
      <FormPage title={`Made ${dayWord(batch.date)}`} back onClose={back} footer={<Button title={`Add to ${mealName}`} onPress={() => finish(mine)} />}>
        <Hero value={each.calories * mine} caption={`calories in ${servingsText(mine)}`} />
        <MacroRow items={[{ label: 'Protein', value: each.protein * mine }, { label: 'Carbs', value: each.carbs * mine }, { label: 'Fat', value: each.fat * mine }]} />
        <Row first title="Servings" sub={`${+batch.left.toFixed(2)} left`} right={<StepperField value={mine} min={0.05} max={round(batch.left * 100) / 100} decimals={2} next={stepServings} onCommit={setMine} />} />
        {mealPicker}
        <Button
          variant="soft"
          title="Weigh my bowl"
          style={{ marginTop: space[5] }}
          onPress={() => { const one = batch.recipe.servingWeightG; if (one) { setBatchG(one * batch.left); setStep('bowl'); } else setStep('pot'); }}
        />
        <Button
          variant="ghost"
          title="It’s all gone"
          style={{ marginTop: space[2] }}
          onPress={() => { foodRepo.finishBatch(batch.recipe.id); setLeftovers((l) => l.filter((x) => x !== batch)); setBatch(null); setStep('pick'); }}
        />
      </FormPage>
    );
  }

  if (step === 'weigh' && item) {
    const target = aim(item);
    const whole = isWhole(item);
    const value = frozen ? done[item.id] : (reopened ?? 0) + onScale;
    const state = weighState(value, target, whole);
    const count = Object.keys(done).length;
    const next = nextUnweighed(items.map((i) => i.id), (id) => id in done, item.id);
    const off = !w.typing && (w.grams ?? 0) < -4;
    const review = () => { setMine(servings); setStep('review'); };
    return (
      <FormPage
        title={recipe.name}
        back
        onClose={back}
        right={count > 0 && next ? <Button small variant="soft" title="Finish" onPress={review} /> : undefined}
        footer={frozen
          ? <Button title={next ? 'Next' : 'See what you made'} onPress={() => (next ? open(next) : review())} />
          : <Button
              title={!(value > 0) ? 'Waiting for some weight' : `${state === 'go' || state === 'near' ? 'Stop here, use' : 'Use'} ${grams(value)}`}
              disabled={!(value > 0)}
              onPress={() => save(value)}
            />}
      >
        <KeepAwake />
        <View style={{ marginTop: space[2], marginBottom: space[5] }}>
          <WeighRing key={item.id} grams={value} target={target} whole={whole} label={item.foodItem.name} size={ring} live={!frozen} />
        </View>
        {frozen ? (
          <View style={{ flexDirection: 'row', gap: space[2] }}>
            <Button variant="soft" title="Weigh again" style={{ flex: 1 }} onPress={() => { w.zero(); setReopened(0); }} />
            <Button variant="soft" title="Add more" style={{ flex: 1 }} onPress={() => { w.zero(); setReopened(done[item.id]); }} />
          </View>
        ) : (
          <>
            <WeighSource weigher={w} inputLabel={`${item.foodItem.name}, grams`} />
            {!w.typing && w.scale.status === 'connected' && (off || count === 0) && (
              <FsText variant="caption" style={{ marginTop: space[2] }}>{off ? 'Put the bowl back on, or tap Zero.' : 'Using a bowl? Put it on first, then tap Zero.'}</FsText>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], marginTop: space[3] }}>
              <Segmented options={[{ key: 'measure', label: 'Measure it' }, { key: 'whole', label: 'Whole piece' }]} value={whole ? 'whole' : 'measure'} onChange={(k) => mark(k === 'whole')} style={{ flex: 1 }} />
              <Button small variant="soft" title="Leave out" onPress={() => save(0)} />
            </View>
          </>
        )}
        {offer && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], marginTop: space[4] }}>
            <FsText variant="body" style={{ flex: 1 }}>{`${offer.name} came in ${round(Math.abs(offer.by - 1) * 100)}% ${offer.by > 1 ? 'bigger' : 'smaller'}.`}</FsText>
            <Button small variant="soft" title="Match the rest" onPress={() => { setStretch(offer.stretch); setOffer(null); haptic.tap(); }} />
          </View>
        )}
        <View style={{ marginTop: space[6] }}>
          <SectionHeader title="Ingredients" />
          <FsText variant="caption">Tap whichever one you’re adding.</FsText>
          {items.map((i, at) => {
            const isDone = i.id in done;
            return (
              <Row
                key={i.id}
                first={at === 0}
                title={i.foodItem.name}
                sub={isDone ? amountText(done[i.id], aim(i)) : `${isWhole(i) ? 'About ' : ''}${grams(aim(i))}`}
                onPress={() => open(i.id)}
                right={i.id === item.id
                  ? <View style={{ width: 10, height: 10, borderRadius: 5, marginRight: 5, backgroundColor: colors.primary }} />
                  : isDone ? <Check color={colors.muted} size={20} /> : undefined}
              />
            );
          })}
        </View>
      </FormPage>
    );
  }

  if (step === 'review') {
    const written = recipe.nutrition.perServingCalories * mine;
    const diff = round(each.calories * mine) - round(written);
    return (
      <FormPage title="What you made" back onClose={back} footer={(
        <View style={{ gap: space[2] }}>
          <Button title={`Add to ${mealName}`} onPress={() => finish(mine)} />
          <View style={{ flexDirection: 'row', gap: space[2] }}>
            <Button small variant="soft" title="Weigh my bowl" style={{ flex: 1 }} onPress={() => { w.zero(); setMine(1); setStep('pot'); }} />
            <Button small variant="soft" title="Save for later" style={{ flex: 1 }} onPress={() => finish(0)} />
          </View>
        </View>
      )}>
        <KeepAwake />
        <Hero value={each.calories * mine} caption={`calories in ${servingsText(mine)},`} captionMuted={diff === 0 ? 'same as the recipe' : `${Math.abs(diff)} ${diff > 0 ? 'more' : 'fewer'} than the recipe`} />
        <MacroRow items={[{ label: 'Protein', value: each.protein * mine }, { label: 'Carbs', value: each.carbs * mine }, { label: 'Fat', value: each.fat * mine }]} />
        <Row
          first
          title="Servings you’re having"
          sub={mine < servings - 0.005 ? `The other ${+(servings - mine).toFixed(2)} will be here as leftovers` : `You made ${+servings.toFixed(2)}`}
          right={<StepperField value={mine} min={0.25} max={servings} decimals={2} next={stepServings} onCommit={setMine} />}
        />
        {mealPicker}
        <View style={{ marginTop: space[6] }}>
          <SectionHeader title="What went in" />
          {items.map((i, at) => (
            <Row
              key={i.id}
              first={at === 0}
              title={i.foodItem.name}
              sub={i.id in done ? amountText(done[i.id], aim(i)) : `${grams(aim(i))}, not weighed`}
              value={String(round(i.foodItem.calories * quantityFor(i, used(i))))}
              onPress={() => { open(i.id); setStep('weigh'); }}
            />
          ))}
          <FsText variant="caption" style={{ marginTop: space[2] }}>Your recipe stays the way it was.</FsText>
        </View>
      </FormPage>
    );
  }

  if (step === 'pot') {
    const tare = Number(potTare) || 0;
    const food = Math.max(0, onScale - tare);
    const lastPot = Number(getMeta('potWeightG')) || 0;
    return (
      <FormPage title="The whole pot" back onClose={back} footer={(
        <Button title="Next, my bowl" disabled={!(food > 0)} onPress={() => { if (tare > 0) setMeta('potWeightG', String(tare)); setBatchG(food); w.zero(); setStep('bowl'); }} />
      )}>
        <KeepAwake />
        <Hero value={round(food).toLocaleString('en-US')} suffix="g" caption={`of food, ${servingsText(inPot)}`} />
        <WeighSource weigher={w} inputLabel="Weight of the pot, grams" />
        <View style={{ marginTop: space[4] }}>
          <NumberRow first label="The empty pot" note="Skip this if you zeroed it first" value={potTare} unit="g" onChangeText={(t) => setPotTare(t.replace(',', '.').replace(/[^0-9.]/g, ''))} />
        </View>
        {lastPot > 0 && !potTare && <Button small variant="soft" title={`Same pot as last time, ${grams(lastPot)}`} style={{ alignSelf: 'flex-start' }} onPress={() => setPotTare(String(lastPot))} />}
        <FsText variant="caption" style={{ marginTop: space[4] }}>Kitchen scales often stop around 5 kg. If yours does, weigh it in two goes and type the total. You only do this once, leftovers remember it.</FsText>
      </FormPage>
    );
  }

  // Your bowl out of the pot.
  const eat = batchG ? Math.min(inPot, bowlServings(onScale, batchG, inPot)) : 0;
  return (
    <FormPage title="My bowl" back onClose={back} footer={(
      <View style={{ gap: space[2] }}>
        <Button title={eat > 0 ? `Add to ${mealName}` : 'Waiting for some weight'} disabled={!(eat > 0)} onPress={() => finish(eat)} />
        {!batch && <Button variant="soft" title="Save for later" onPress={() => finish(0)} />}
      </View>
    )}>
      <KeepAwake />
      <View style={{ marginTop: space[2], marginBottom: space[5] }}>
        <WeighRing grams={onScale} target={bowlAim} label="Your bowl" size={ring} />
      </View>
      <WeighSource weigher={w} inputLabel="Your bowl, grams" />
      {!w.typing && <FsText variant="caption" style={{ marginTop: space[2] }}>Put your empty bowl on, tap Zero, then fill it.</FsText>}
      <View style={{ marginTop: space[4] }}>
        <Row first title={`${round(each.calories * eat)} calories`} sub={`${round(each.protein * eat)} g protein, ${round(each.carbs * eat)} g carbs, ${round(each.fat * eat)} g fat`} />
        <Row title="Servings to aim for" sub={`${grams(Math.max(0, (batchG ?? 0) - onScale))} stays in the pot`} right={<StepperField value={mine} min={0.05} max={round(inPot * 100) / 100} decimals={2} next={stepServings} onCommit={setMine} />} />
      </View>
      {mealPicker}
    </FormPage>
  );
}

const amountText = (got: number, asked: number) => (got === 0 ? 'Left out' : round(got) === round(asked) ? grams(got) : `${grams(got)} of ${round(asked).toLocaleString('en-US')}`);
const dayWord = (d: string) => {
  const today = todayLocal();
  if (d === today) return 'today';
  if (d === addDays(today, -1)) return 'yesterday';
  return `on ${parseLocalDay(d).toLocaleDateString(undefined, { weekday: 'long' })}`;
};
