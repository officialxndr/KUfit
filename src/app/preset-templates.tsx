import { useMemo, useState } from 'react';
import { View, ScrollView, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Check, ChevronDown, Plus } from 'lucide-react-native';

import { ExerciseInfoSheet } from '@/components/ExerciseInfoSheet';
import { ModalHeader } from '@/components/ModalHeader';
import { FsText, Button, Row } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { PRESET_TEMPLATES, resolvePresetExercises, addPresetTemplate, type PresetTemplate } from '@/lib/presetTemplates';
import { haptic } from '@/lib/haptics';
import { type } from '@/theme/text';
import { colors, PAGE_PADDING, radius, space, themedStyles, pageGlow, cardGlow } from '@/theme/tokens';
import type { Exercise } from '@/types';

export default function PresetTemplatesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // How many times each preset has been added this visit (drives the "Added" state).
  const [added, setAdded] = useState<Record<string, number>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [info, setInfo] = useState<Exercise | null>(null);

  // Resolve each preset's exercises against the seeded catalog once, grouped by folder so the
  // list reads as Full Body / PPL / Upper-Lower / Home.
  const groups = useMemo(() => {
    const map = new Map<string, { preset: PresetTemplate; items: ReturnType<typeof resolvePresetExercises> }[]>();
    for (const preset of PRESET_TEMPLATES) {
      const list = map.get(preset.label) ?? [];
      list.push({ preset, items: resolvePresetExercises(preset) });
      map.set(preset.label, list);
    }
    return [...map.entries()];
  }, []);

  const onAdd = (preset: PresetTemplate) => {
    if (!addPresetTemplate(preset)) return;
    haptic.success();
    setAdded((a) => ({ ...a, [preset.id]: (a[preset.id] ?? 0) + 1 }));
  };
  const total = Object.values(added).reduce((a, b) => a + b, 0);

  return (
    <View style={styles.screen}>
      <ModalHeader title="Ready-made workouts" onClose={() => router.back()} />
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <FsText variant="body" style={{ color: colors.muted }}>Add one, then change anything you like. It becomes yours.</FsText>
        {groups.map(([label, list]) => (
          <View key={label} style={{ marginTop: space[6] }}>
            <FsText variant="h2" style={{ marginBottom: space[3] }}>{label}</FsText>
            {list.map(({ preset, items }) => {
              const count = added[preset.id] ?? 0;
              const on = open === preset.id;
              return (
                <View key={preset.id} style={styles.card}>
                  <Pressable onPress={() => setOpen(on ? null : preset.id)} accessibilityRole="button" accessibilityState={{ expanded: on }} style={styles.head}>
                    <View style={{ flex: 1 }}>
                      <Text style={type.h1}>{preset.name}</Text>
                      <FsText variant="caption" numberOfLines={on ? undefined : 2}>{preset.description}</FsText>
                    </View>
                    <View style={{ transform: [{ rotate: on ? '180deg' : '0deg' }] }}><ChevronDown color={colors.muted} size={20} /></View>
                  </Pressable>
                  {on && (
                    <View style={{ marginTop: space[2] }}>
                      {items.map(({ exercise, preset: pe }, i) => (
                        <Row key={exercise.id + i} first={i === 0} title={exercise.name} value={`${pe.sets} × ${pe.reps ?? '–'}`} onPress={() => setInfo(exercise)} />
                      ))}
                    </View>
                  )}
                  <View style={styles.foot}>
                    <FsText variant="caption" style={{ flex: 1 }}>{items.length} exercises</FsText>
                    <Button small variant={count ? 'soft' : 'primary'} icon={count ? Check : Plus} title={count ? (count > 1 ? `Added ${count} times` : 'Added') : 'Add'} onPress={() => onAdd(preset)} />
                  </View>
                </View>
              );
            })}
          </View>
        ))}
      </ScrollView>

      {total > 0 && (
        <View style={{ paddingHorizontal: PAGE_PADDING, paddingTop: space[2], paddingBottom: (insets.bottom || space[2]) + space[1] }}>
          <Button title={total === 1 ? 'Done, 1 added' : `Done, ${total} added`} onPress={() => router.back()} style={{ width: '100%', maxWidth: 680, alignSelf: 'center' }} />
        </View>
      )}
      <ExerciseInfoSheet exercise={info} onClose={() => setInfo(null)} />
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, ...pageGlow() },
  body: { paddingHorizontal: PAGE_PADDING, paddingTop: space[1], paddingBottom: 48, width: '100%', maxWidth: 720, alignSelf: 'center' },
  card: { backgroundColor: colors.surface, ...cardGlow(), borderRadius: radius.lg, padding: 18, marginBottom: space[2] },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3] },
  foot: { flexDirection: 'row', alignItems: 'center', marginTop: space[3] },
}));
