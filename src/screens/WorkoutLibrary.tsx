import { useCallback, useState } from 'react';
import { View, Pressable, StyleSheet, Alert, Modal } from 'react-native';
import { Text, TextInput } from '@/components/ui/Text';
import { useFocusEffect, useRouter } from 'expo-router';
import { ArrowRightCircle, Check, Pencil, Play, Plus, Search, Star, Trash2 } from 'lucide-react-native';
import { formatDistanceToNow } from 'date-fns';

import { Button, Card, Chip, FsText, IconButton, Row } from '@/components/ui';
import { Columns, LoudPanel, Meter, WeekStrip, weekStart } from '@/components/mono';
import { KebabMenu, type KebabMenuItem } from '@/components/KebabMenu';
import { addDays, isoLocalDay, todayLocal } from '@/lib/date';
import { pickUpNext, type UpNext } from '@/lib/upNext';
import { usePullRefresh } from '@/stores/refreshStore';
import { type } from '@/theme/text';
import { workoutRepo } from '@/lib/repositories/WorkoutRepo';
import { useSessionStore } from '@/stores/sessionStore';
import { useTemplateDraftStore } from '@/stores/templateDraftStore';
import { useRoutineStore, getNextTemplateId, pickNextVariant, type Routine } from '@/stores/routineStore';
import { colors, radius, space, tintBg, themedStyles } from '@/theme/tokens';
import type { WorkoutTemplate } from '@/types';

export function WorkoutLibrary() {
  const router = useRouter();
  const session = useSessionStore();
  const { routines, defaultRoutineId, addRoutine, updateRoutine, deleteRoutine, setDefaultRoutine, setNextWorkout, markDone } = useRoutineStore();
  const [pickNext, setPickNext] = useState<Routine | null>(null); // routine whose "next" is being chosen

  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [weekDay, setWeekDay] = useState(todayLocal);
  const [weekDone, setWeekDone] = useState<Set<string>>(new Set());
  const [weekSets, setWeekSets] = useState<[string, number][]>([]);
  const [upNext, setUpNext] = useState<UpNext | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [tplQuery, setTplQuery] = useState('');
  const [labelFilter, setLabelFilter] = useState<string | null>(null); // null = All

  const refresh = useCallback(() => {
    setTemplates(workoutRepo.getTemplates());
  }, []);
  useFocusEffect(refresh);

  const templateName = (id: string) => templates.find((t) => t.id === id)?.name ?? 'Workout';

  const startEmpty = () => {
    session.startEmpty();
    router.push('/session');
  };
  const startTemplate = (t: WorkoutTemplate, variant?: string | null) => {
    session.startFromTemplate(t.id, t.name, variant ?? null);
    router.push('/session');
  };
  const newTemplate = () => {
    useTemplateDraftStore.getState().reset();
    Alert.alert('New template', 'How do you want to build it?', [
      { text: 'Setup wizard', onPress: () => router.push('/template/new?mode=wizard') },
      { text: 'Blank', onPress: () => router.push('/template/new') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };
  const editTemplate = (t: WorkoutTemplate) => {
    useTemplateDraftStore.getState().loadTemplate(t);
    router.push({ pathname: '/template/new', params: { id: t.id } });
  };
  const confirmDeleteTemplate = (t: WorkoutTemplate) =>
    Alert.alert('Delete template?', `Remove "${t.name}"? This can't be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { workoutRepo.deleteTemplate(t.id); refresh(); } },
    ]);

  // Distinct labels for the filter chip row (alpha order).
  const labels = [...new Set(templates.map((t) => t.label?.trim()).filter((l): l is string => !!l))].sort((a, b) => a.localeCompare(b));

  // Filter + group templates by label (folder).
  const filteredTemplates = templates.filter((t) => {
    const q = tplQuery.trim().toLowerCase();
    const matchesQuery = !q || t.name.toLowerCase().includes(q) || (t.label ?? '').toLowerCase().includes(q);
    const matchesLabel = !labelFilter || (t.label?.trim() || '') === labelFilter;
    return matchesQuery && matchesLabel;
  });
  const groups = (() => {
    const map = new Map<string, WorkoutTemplate[]>();
    for (const t of filteredTemplates) {
      const k = t.label?.trim() || '';
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(t);
    }
    // Labeled groups first (alpha), then the unlabeled bucket.
    return [...map.entries()].sort((a, b) => (a[0] === '' ? 1 : b[0] === '' ? -1 : a[0].localeCompare(b[0])));
  })();

  const toggleSelect = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const cancelForm = () => { setShowCreate(false); setEditingId(null); setNewName(''); setSelected([]); };
  const openCreate = () => { setEditingId(null); setNewName(''); setSelected([]); setShowCreate(true); };
  const startEdit = (r: Routine) => { setEditingId(r.id); setNewName(r.name); setSelected([...r.templateIds]); setShowCreate(true); };
  const submit = () => {
    if (!newName.trim() || selected.length === 0) return;
    if (editingId) updateRoutine(editingId, { name: newName, templateIds: selected });
    else addRoutine(newName, selected);
    cancelForm();
  };
  const confirmDeleteRoutine = (r: Routine) =>
    Alert.alert('Delete routine?', `Remove "${r.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteRoutine(r.id) },
    ]);

  const startRoutine = (r: Routine) => {
    const nextId = getNextTemplateId(r);
    const t = nextId ? templates.find((x) => x.id === nextId) : null;
    if (!nextId || !t) return;
    markDone(r.id, nextId);
    startTemplate(t);
  };

  // This week's training days for the strip, and the sets each muscle got.
  const loadWeek = useCallback((day: string) => {
    const from = weekStart(day), to = addDays(from, 6);
    const list = workoutRepo.getSessions(400).filter((s) => { const d = isoLocalDay(new Date(s.startedAt)); return d >= from && d <= to; });
    const sets: Record<string, number> = {};
    for (const s of list) for (const e of s.exercises) { const m = e.exercise.muscleGroup; if (m) sets[m] = (sets[m] ?? 0) + e.sets.length; }
    setWeekDone(new Set(list.map((s) => isoLocalDay(new Date(s.startedAt)))));
    setWeekSets(Object.entries(sets).sort((a, b) => b[1] - a[1]).slice(0, 6));
    setUpNext(pickUpNext());
  }, []);
  useFocusEffect(useCallback(() => loadWeek(weekDay), [loadWeek, weekDay]));
  usePullRefresh(() => { refresh(); loadWeek(weekDay); });

  const startUpNext = () => {
    if (session.active) { router.push('/session'); return; }
    if (!upNext) { startEmpty(); return; }
    if (upNext.routineId) markDone(upNext.routineId, upNext.template.id);
    startTemplate(upNext.template);
  };

  const templateMenu = (t: WorkoutTemplate): KebabMenuItem[] => [
    ...(t.variants ?? []).map((v) => ({ icon: Play, label: `Start version ${v}`, onPress: () => startTemplate(t, v) })),
    { icon: Pencil, label: 'Edit', onPress: () => editTemplate(t) },
    { icon: Trash2, label: 'Delete', danger: true, onPress: () => confirmDeleteTemplate(t) },
  ];
  const routineMenu = (r: Routine): KebabMenuItem[] => [
    { icon: Star, label: defaultRoutineId === r.id ? 'Remove as default' : 'Make default', onPress: () => setDefaultRoutine(defaultRoutineId === r.id ? null : r.id) },
    ...(r.templateIds.length > 1 ? [{ icon: ArrowRightCircle, label: 'Choose what’s next', onPress: () => setPickNext(r) }] : []),
    { icon: Pencil, label: 'Edit', onPress: () => startEdit(r) },
    { icon: Trash2, label: 'Delete', danger: true, onPress: () => confirmDeleteRoutine(r) },
  ];

  const week = (
    <>
      <WeekStrip selected={weekDay} marked={weekDone} onSelect={setWeekDay} title={weekDone.size ? `${weekDone.size} ${weekDone.size === 1 ? 'day' : 'days'} trained` : 'This week'} allowFuture={false} />
      <LoudPanel>
        <Text style={[type.body, styles.onLoud]}>{session.active ? 'In progress' : upNext ? 'Up next' : 'No plan yet'}</Text>
        <Text numberOfLines={2} style={[type.display, styles.onLoud, { marginTop: 2, marginBottom: 10 }]}>
          {session.active ? session.name || 'Workout' : upNext ? upNext.template.name : 'Just lift'}
        </Text>
        {!session.active && upNext?.lines.map((l) => (
          <View key={l.name} style={styles.loudRow}>
            <Text numberOfLines={1} style={[type.body, styles.onLoud, { flex: 1 }]}>{l.name}</Text>
            <Text style={[type.body, styles.onLoud]}>{l.sets}</Text>
          </View>
        ))}
        {!session.active && !upNext && <Text style={[type.body, styles.onLoud]}>Start empty and add exercises as you go, or pick a ready-made template below.</Text>}
        <Button title={session.active ? 'Continue' : 'Start'} onPress={startUpNext} textColor={colors.primary} style={{ marginTop: 18, backgroundColor: colors.onPrimary }} />
      </LoudPanel>
      {!session.active && !!upNext && (
        <Button title="Start an empty workout" variant="soft" onPress={startEmpty} style={{ marginBottom: space[5], backgroundColor: colors.surface }} />
      )}
      {weekSets.length > 0 && (
        <Card style={{ marginBottom: space[5] }}>
          <FsText variant="cardTitle" style={{ marginBottom: space[3] }}>Sets this week</FsText>
          <View style={{ gap: 10 }}>
            {weekSets.map(([m, n], i) => (
              <View key={m} style={styles.setRow}>
                <FsText variant="caption" style={{ width: 86 }}>{m}</FsText>
                <View style={{ flex: 1 }}><Meter value={n / weekSets[0][1]} height={10} tone={i === 0 ? 'accent' : 'ink'} color={i === 0 ? undefined : colors.block3} /></View>
                <FsText variant="body" style={{ width: 26, textAlign: 'right' }}>{n}</FsText>
              </View>
            ))}
          </View>
        </Card>
      )}
    </>
  );

  const plans = (
    <>
      <View style={styles.head}>
        <FsText variant="h2" style={{ flex: 1 }}>Templates</FsText>
        <IconButton icon={Plus} label="New template" size={36} onPress={newTemplate} />
      </View>
      {templates.length > 5 && (
        <View style={styles.tplSearch}>
          <Search color={colors.muted} size={16} />
          <TextInput value={tplQuery} onChangeText={setTplQuery} placeholder="Search templates" placeholderTextColor={colors.muted} style={styles.tplInput} />
        </View>
      )}
      {labels.length > 1 && (
        <View style={styles.chipRow}>
          <Chip label="All" selected={labelFilter === null} onPress={() => setLabelFilter(null)} />
          {labels.map((l) => <Chip key={l} label={l} selected={labelFilter === l} onPress={() => setLabelFilter(labelFilter === l ? null : l)} />)}
        </View>
      )}
      {templates.length === 0 && <FsText variant="caption" style={{ marginBottom: space[3] }}>Nothing saved yet. Build your own with +, or add a ready-made one.</FsText>}
      {templates.length > 0 && filteredTemplates.length === 0 && <FsText variant="caption" style={{ marginBottom: space[3] }}>No templates match.</FsText>}
      {groups.map(([groupLabel, items]) => (
        <View key={groupLabel || '_'} style={{ marginBottom: space[2] }}>
          {groups.length > 1 && <FsText variant="caption" style={{ marginTop: space[2] }}>{groupLabel || 'Other'}</FsText>}
          {items.map((t, i) => {
            const variants = t.variants ?? [];
            // What a plain tap starts: the version done least recently.
            const nextV = variants.length ? pickNextVariant(variants, t.variantLastDones ?? {}) : null;
            const n = nextV ? t.exercises.filter((e) => e.variant == null || e.variant === nextV).length : t.exercises.length;
            return (
              <Row
                key={t.id}
                first={i === 0}
                title={t.name}
                sub={[`${n} exercises`, nextV && `version ${nextV} next`, t.lastPerformedAt && `${formatDistanceToNow(new Date(t.lastPerformedAt))} ago`].filter(Boolean).join(', ')}
                onPress={() => editTemplate(t)}
                right={
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <KebabMenu items={templateMenu(t)} size={18} />
                    <IconButton icon={Play} label={`Start ${t.name}`} size={40} onPress={() => startTemplate(t, nextV)} />
                  </View>
                }
              />
            );
          })}
        </View>
      ))}
      <Row title="Ready-made templates" sub="Add one, then change what you like" chevron onPress={() => router.push('/preset-templates')} />

      <View style={[styles.head, { marginTop: space[6] }]}>
        <FsText variant="h2" style={{ flex: 1 }}>Routines</FsText>
        {!showCreate && <IconButton icon={Plus} label="New routine" size={36} onPress={openCreate} />}
      </View>
      {showCreate && (
        <Card style={{ marginBottom: space[3] }}>
          <FsText variant="cardTitle" style={{ marginBottom: space[3] }}>{editingId ? 'Edit routine' : 'New routine'}</FsText>
          <TextInput
            value={newName}
            onChangeText={setNewName}
            placeholder="Routine name"
            placeholderTextColor={colors.muted}
            style={styles.input}
          />
          {templates.length === 0 ? (
            <FsText variant="caption" style={{ marginTop: space[3] }}>
              Save a template first. Routines rotate through your templates.
            </FsText>
          ) : (
            <>
              <FsText variant="overline" style={{ marginTop: space[3], marginBottom: space[2] }}>
                Tap templates in the order you want to rotate them
              </FsText>
              <View style={{ gap: 6 }}>
                {templates.map((t) => {
                  const on = selected.includes(t.id);
                  const pos = selected.indexOf(t.id) + 1;
                  return (
                    <Pressable
                      key={t.id}
                      onPress={() => toggleSelect(t.id)}
                      style={[styles.selectRow, on && { backgroundColor: tintBg.primary, borderColor: colors.primary }]}
                    >
                      <View style={[styles.orderChip, on && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
                        {on ? (
                          <FsText variant="caption" style={{ color: colors.onPrimary, fontWeight: '700' }}>{pos}</FsText>
                        ) : (
                          <Plus color={colors.muted} size={13} />
                        )}
                      </View>
                      <FsText variant="bodyMedium" style={{ flex: 1 }}>{t.name}</FsText>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}
          <View style={{ flexDirection: 'row', gap: space[2], marginTop: space[3] }}>
            <View style={{ flex: 1 }}>
              <Button title="Cancel" variant="ghost" onPress={cancelForm} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title={editingId ? 'Save' : 'Create'} onPress={submit} disabled={!newName.trim() || selected.length === 0} />
            </View>
          </View>
        </Card>
      )}

      {!showCreate && routines.length === 0 && (
        <FsText variant="caption" style={{ marginBottom: space[4] }}>A routine rotates through your templates, so the next one is always ready to start.</FsText>
      )}
      {routines.map((r, i) => {
        const nextId = getNextTemplateId(r);
        return (
          <Row
            key={r.id}
            first={i === 0}
            title={r.name}
            sub={`${defaultRoutineId === r.id ? 'Default. ' : ''}${nextId ? `Next: ${templateName(nextId)}` : 'No templates'}`}
            onPress={r.templateIds.length > 1 ? () => setPickNext(r) : undefined}
            right={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <KebabMenu items={routineMenu(r)} size={18} />
                <IconButton icon={Play} label={`Start ${r.name}`} size={40} onPress={() => startRoutine(r)} />
              </View>
            }
          />
        );
      })}
    </>
  );

  return (
    <>
      <Columns left={week} right={plans} />

      {/* Pick which workout is next in a routine (tap the "Next:" chip). */}
      <Modal visible={!!pickNext} transparent animationType="fade" onRequestClose={() => setPickNext(null)}>
        <Pressable style={styles.pickBackdrop} onPress={() => setPickNext(null)}>
          <Pressable style={styles.pickCard} onPress={(e) => e.stopPropagation()}>
            <FsText variant="cardTitle" style={{ marginBottom: 2 }}>Start next</FsText>
            <FsText variant="caption" style={{ marginBottom: space[3] }}>Pick which workout in {pickNext?.name} comes next.</FsText>
            {pickNext?.templateIds.map((id) => {
              const isNext = pickNext ? getNextTemplateId(pickNext) === id : false;
              return (
                <Pressable
                  key={id}
                  style={styles.pickRow}
                  onPress={() => { if (pickNext) setNextWorkout(pickNext.id, id); setPickNext(null); }}
                >
                  <FsText variant="bodyMedium" style={{ flex: 1, color: isNext ? colors.primary : colors.text }}>{templateName(id)}</FsText>
                  {isNext && <Check color={colors.primary} size={18} />}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  onLoud: { color: colors.onPrimary },
  loudRow: { flexDirection: 'row', gap: space[3], paddingVertical: 4 },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  head: { flexDirection: 'row', alignItems: 'center', marginBottom: space[2] },
  input: { backgroundColor: colors.surfaceHigh, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, color: colors.text, fontSize: 15 },
  selectRow: { flexDirection: 'row', alignItems: 'center', gap: space[3], padding: space[3], borderRadius: radius.md, backgroundColor: colors.surfaceHigh },
  orderChip: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  tplSearch: { flexDirection: 'row', alignItems: 'center', gap: space[2], backgroundColor: colors.surface, borderRadius: radius.full, paddingHorizontal: 16, marginBottom: space[3] },
  tplInput: { flex: 1, color: colors.text, paddingVertical: 11, fontSize: 15 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginBottom: space[2] },
  pickBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: space[4] },
  pickCard: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space[5], width: '100%', maxWidth: 440 },
  pickRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: space[3], borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
}));
