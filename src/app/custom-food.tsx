import { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Pressable, Alert, ActivityIndicator } from 'react-native';
import { BlockLoader } from '@/components/anim/BlockLoader';
import { TextInput } from '@/components/ui/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { X, ScanText, Circle, ChevronRight, Scale as ScaleIcon } from 'lucide-react-native';

import { FsText, Button, IconButton, SectionHeader, Segmented } from '@/components/ui';
import { FormPage, NameInput, NumberRow, NumberTile, TextField } from '@/components/ui/form';
import { ScaleWeighBar } from '@/components/ScaleWeighBar';
import { useScale } from '@/lib/scales/useScale';
import { foodRepo } from '@/lib/repositories/FoodRepo';
import { type ParsedNutrition } from '@/lib/nutritionOcr';
import { labelAddsUp, scanLabel } from '@/lib/nutritionVision';
import { isVisionConfigured, resolveAiConfig } from '@/lib/llm/visionProviders';
import { appleAiProblem, appleAiStatus } from '@/lib/llm/appleAi';
import { useSettingsStore } from '@/stores/settingsStore';
import { colors, PAGE_PADDING, radius, space, themedStyles, cardGlow } from '@/theme/tokens';
import type { MealType } from '@/types';
import { todayLocal } from '@/lib/date';

export default function CustomFood() {
  const router = useRouter();
  const params = useLocalSearchParams<{ meal?: MealType; date?: string; name?: string }>();

  const [name, setName] = useState(params.name ?? '');
  const [brand, setBrand] = useState('');
  const [servingSize, setServingSize] = useState('100');
  const [servingUnit, setServingUnit] = useState('g');
  const [servingText, setServingText] = useState('');
  const [calories, setCalories] = useState('');
  const [protein, setProtein] = useState('');
  const [carbs, setCarbs] = useState('');
  const [fat, setFat] = useState('');
  const [fiber, setFiber] = useState('');
  const [sugar, setSugar] = useState('');
  const [saturatedFat, setSaturatedFat] = useState('');
  const [sodium, setSodium] = useState('');

  // Weigh the serving size on a Bluetooth scale (live grams fill the serving-size field).
  const [weighing, setWeighing] = useState(false);
  const [sim, setSim] = useState(false);
  const scale = useScale({ simulate: sim });
  useEffect(() => {
    if (!weighing) return;
    scale.start();
    return () => scale.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weighing, sim]);
  useEffect(() => {
    if (weighing && scale.reading) { setServingUnit('g'); setServingSize(String(scale.reading.grams)); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weighing, scale.reading]);

  const [permission, requestPermission] = useCameraPermissions();
  const [scanning, setScanning] = useState(false);
  const [reading, setReading] = useState(false);
  const cameraRef = useRef<CameraView>(null);

  // AI vision scanning: a configured backend (on-device model, or a remote endpoint) reads
  // the photo directly; otherwise scanLabel falls back to on-device OCR.
  const profile = useSettingsStore((s) => s.profile);
  const aiCfg = resolveAiConfig(profile);
  const visionReady = profile.aiProvider !== 'off' && isVisionConfigured(aiCfg);
  const isRemoteAi = profile.aiProvider === 'remote';
  const isApple = profile.aiProvider === 'apple';
  const reader = isRemoteAi ? 'your AI service' : isApple ? 'Apple Intelligence' : 'AI on your phone';
  // After a scan: which engine actually read the label (AI vs OCR) + any AI failure reason.
  const [scanNote, setScanNote] = useState<{ ok: boolean; text: string } | null>(null);
  // Processing overlay — the LLM runs after the camera closes, so show a blocking
  // indicator with an elapsed counter (on-device inference can take 15–40s).
  const [processing, setProcessing] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!processing) { setElapsed(0); return; }
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [processing]);

  // Empty optional fields stay null (unknown) rather than collapsing to 0.
  const num = (v: string) => Number(v.trim().replace(',', '.')) || 0;
  const optional = (v: string) => (v.trim() === '' ? null : num(v));

  /** Fill the form from a scanned label — only fields the OCR actually found. */
  const applyParsed = (p: ParsedNutrition) => {
    const set = (v: number | undefined, fn: (s: string) => void) => { if (v != null) fn(String(v)); };
    set(p.servingSize, setServingSize);
    if (p.servingUnit) setServingUnit(p.servingUnit);
    if (p.servingText) setServingText(p.servingText);
    set(p.calories, setCalories);
    set(p.protein, setProtein);
    set(p.carbs, setCarbs);
    set(p.fat, setFat);
    set(p.fiber, setFiber);
    set(p.sugar, setSugar);
    set(p.saturatedFat, setSaturatedFat);
    set(p.sodium, setSodium);
    return Object.keys(p).length;
  };

  const openScanner = async () => {
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) { Alert.alert('Camera needed', 'Allow the camera in your phone’s settings to scan a label.'); return; }
    }
    setScanning(true);
  };

  const captureLabel = async () => {
    if (reading) return;
    setReading(true);
    try {
      const shot = await cameraRef.current?.takePictureAsync({ quality: 1, skipProcessing: true });
      setScanning(false);
      if (!shot?.uri) { Alert.alert('Scan failed', 'The photo didn’t come through. Try again.'); return; }
      setProcessing(true);
      const res = await scanLabel(shot.uri, aiCfg);
      const found = applyParsed(res.parsed);
      if (res.usedAi) {
        setScanNote({ ok: true, text: labelAddsUp(res.parsed)
          ? `Read by ${reader}. Give the numbers a quick look.`
          : `Read by ${reader}, but the calories don’t match the macros. Check them against the label.` });
      } else if (visionReady && res.aiError) {
        // We expected AI (model downloaded + enabled) but it fell back — show why,
        // and surface the full reason in an alert so it's easy to read/screenshot.
        setScanNote({ ok: false, text: `The AI couldn’t read it, so the basic scanner did. ${res.aiError}` });
        Alert.alert('The AI couldn’t read it', `The basic scanner was used instead.\n\n${res.aiError}`);
      } else {
        setScanNote(null);
      }
      if (!found) {
        Alert.alert('Nothing found', 'Try again with the label flat and well lit, or type the numbers in.');
      }
    } catch {
      setScanning(false);
      Alert.alert('Scan failed', 'This version of the app can’t scan labels. Type the numbers in instead.');
    } finally {
      setReading(false);
      setProcessing(false);
    }
  };

  const create = (thenLog: boolean) => {
    if (!name.trim() || !calories) {
      Alert.alert('Almost there', 'It needs a name and calories.');
      return;
    }
    const localId = foodRepo.createCustomFoodItem({
      name: name.trim(),
      brand: brand.trim() || null,
      barcode: null,
      servingSize: num(servingSize) || 100,
      servingUnit: servingUnit || 'g',
      servingText: servingText.trim() || null,
      calories: num(calories),
      protein: num(protein) || 0,
      carbs: num(carbs) || 0,
      fat: num(fat) || 0,
      fiber: optional(fiber),
      sugar: optional(sugar),
      sodium: optional(sodium),
      saturatedFat: optional(saturatedFat),
      source: 'MANUAL',
      isCustom: true,
    });
    if (thenLog && params.meal) {
      foodRepo.addLog({
        date: params.date ?? todayLocal(),
        meal: params.meal,
        foodItemLocalId: localId,
        servingQty: 1,
      });
    }
    router.back();
  };

  if (scanning) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" />
        <SafeAreaView style={styles.scanOverlay} edges={['top', 'bottom']}>
          <IconButton icon={X} label="Close the camera" onPress={() => setScanning(false)} style={{ alignSelf: 'flex-start', backgroundColor: 'rgba(0,0,0,0.55)' }} />
          <View style={{ flex: 1 }} />
          <FsText variant="h1" style={{ color: '#fff', textAlign: 'center', marginBottom: space[4] }}>
            {reading ? 'Reading the label' : 'Fill the screen with the nutrition label, then tap'}
          </FsText>
          <Pressable onPress={captureLabel} disabled={reading} style={styles.shutter} hitSlop={10} accessibilityRole="button" accessibilityLabel="Take the photo">
            {reading ? <ActivityIndicator color="#000" /> : <Circle color="#000" size={34} fill="#000" />}
          </Pressable>
        </SafeAreaView>
      </View>
    );
  }

  const scanHint = visionReady
    ? (isRemoteAi ? 'The photo goes to your AI service' : `Read by ${reader}`)
    : isApple ? `Using the basic reader. ${appleAiProblem(appleAiStatus().state)}` : 'Fills in the numbers from a photo';
  return (
    <View style={{ flex: 1 }}>
      <FormPage
        title="New food"
        onClose={() => router.back()}
        footer={
          <View style={{ flexDirection: 'row', gap: space[2] }}>
            <Button title="Save" variant={params.meal ? 'soft' : 'primary'} onPress={() => create(false)} style={{ flex: 1 }} />
            {!!params.meal && <Button title="Save and add" onPress={() => create(true)} style={{ flex: 1.6 }} />}
          </View>
        }
      >
        <NameInput value={name} onChangeText={setName} placeholder="Name it" />
        <TextInput value={brand} onChangeText={setBrand} placeholder="Brand, if it has one" placeholderTextColor={colors.muted} accessibilityLabel="Brand" style={styles.brand} />

        <Pressable onPress={openScanner} style={styles.scan} accessibilityRole="button">
          <ScanText color={colors.primary} size={28} strokeWidth={1.6} />
          <View style={{ flex: 1 }}>
            <FsText variant="cardTitle">Scan the label</FsText>
            <FsText variant="caption">{scanHint}</FsText>
          </View>
          <ChevronRight color={colors.muted} size={18} />
        </Pressable>
        {scanNote && <FsText variant="caption" style={{ marginTop: space[2] }}>{scanNote.text}</FsText>}

        <NumberTile label="Calories in one serving" value={calories} onChangeText={setCalories} size={64} style={{ flex: undefined, marginTop: space[3] }} />
        <View style={{ flexDirection: 'row', gap: space[2], marginTop: space[2] }}>
          <NumberTile label="Protein" value={protein} onChangeText={setProtein} unit="g" size={28} style={styles.tight} />
          <NumberTile label="Carbs" value={carbs} onChangeText={setCarbs} unit="g" size={28} style={styles.tight} />
          <NumberTile label="Fat" value={fat} onChangeText={setFat} unit="g" size={28} style={styles.tight} />
        </View>

        <View style={{ marginTop: space[6] }}>
          <SectionHeader title="One serving" action={<Button small variant="ghost" icon={ScaleIcon} title={weighing ? 'Stop' : 'Weigh it'} onPress={() => { setWeighing((w) => !w); setSim(false); }} />} />
          {weighing && <View style={{ marginTop: -space[3], marginBottom: space[2] }}><ScaleWeighBar scale={scale} onSimulate={() => setSim(true)} onClose={() => { setWeighing(false); setSim(false); }} /></View>}
          <NumberRow first label="Size" value={servingSize} onChangeText={setServingSize} />
          <Segmented value={servingUnit.toLowerCase()} onChange={setServingUnit} options={[...new Set(['g', 'ml', 'oz', 'piece', servingUnit.toLowerCase()])].filter(Boolean).map((u) => ({ key: u, label: u }))} />
          <View style={{ height: space[3] }} />
          <TextField value={servingText} onChangeText={setServingText} placeholder="In words, like 2 cookies (optional)" accessibilityLabel="Serving in words" />
        </View>

        <View style={{ marginTop: space[6] }}>
          <SectionHeader title="More, if you want" />
          <NumberRow first label="Fiber" value={fiber} onChangeText={setFiber} unit="g" />
          <NumberRow label="Sugar" value={sugar} onChangeText={setSugar} unit="g" />
          <NumberRow label="Saturated fat" value={saturatedFat} onChangeText={setSaturatedFat} unit="g" />
          <NumberRow label="Sodium" value={sodium} onChangeText={setSodium} unit="mg" />
        </View>
      </FormPage>

      {processing && (
        <View style={styles.processing}>
          <BlockLoader size={84} />
          <FsText variant="display" style={{ textAlign: 'center', marginTop: space[4] }}>Reading the label</FsText>
          {visionReady && (
            <FsText variant="body" style={{ color: colors.muted, textAlign: 'center', marginTop: space[2] }}>
              {isRemoteAi ? 'Your AI service is on it.' : isApple ? 'It happens on your phone.' : 'It happens on your phone, so it can take half a minute.'} {elapsed > 2 ? `${elapsed} s` : ''}
            </FsText>
          )}
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  brand: { color: colors.text, fontSize: 18, paddingVertical: 6, paddingHorizontal: 0 },
  scan: { flexDirection: 'row', alignItems: 'center', gap: space[4], backgroundColor: colors.surface, ...cardGlow(), borderRadius: radius.lg, paddingHorizontal: 18, minHeight: 72, marginTop: space[3] },
  tight: { paddingHorizontal: 14 },
  scanOverlay: { flex: 1, padding: PAGE_PADDING, alignItems: 'center' },
  processing: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: space[6] },
  shutter: {
    width: 76, height: 76, borderRadius: 38, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: 'rgba(255,255,255,0.4)',
  },
}));
