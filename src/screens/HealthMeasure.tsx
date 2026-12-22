import { useCallback, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Pencil, Plus } from 'lucide-react-native';

import { BodyFigure, type RingTone } from '@/components/BodyFigure';
import { BottomSheet, SheetScroll } from '@/components/BottomSheet';
import { Columns } from '@/components/mono';
import { SwipeToDelete } from '@/components/SwipeToDelete';
import { Button, FsText, IconButton, Row, SectionHeader, Segmented } from '@/components/ui';
import { TextInput } from '@/components/ui/Text';
import { longDate, shortDate } from '@/lib/date';
import { siteReadings, SITES, type SiteKey } from '@/lib/measureSites';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { signed, useLength, type Length } from '@/lib/useLength';
import { colors, radius, space, themedStyles } from '@/theme/tokens';
import type { BodyMeasurement } from '@/types';

/**
 * Body → Measure. Each spot shows its own latest reading, so logging only your waist
 * doesn't blank out the rest.
 */
export function HealthMeasure() {
  const router = useRouter();
  const len = useLength();
  const [entries, setEntries] = useState<BodyMeasurement[]>([]);
  const [view, setView] = useState<'size' | 'change' | 'list'>('size');
  const [entry, setEntry] = useState<BodyMeasurement | null>(null);

  const refresh = useCallback(() => setEntries(healthRepo.getMeasurements()), []);
  useFocusEffect(refresh);

  // Kept while the sheet slides out, so it doesn't empty on the way.
  const lastEntry = useRef<BodyMeasurement | null>(null);
  if (entry) lastEntry.current = entry;

  const open = (key: SiteKey) => router.push(`/spot/${key}`);

  const rows = SITES.map((s) => {
    const r = siteReadings(entries, s.key);
    return { ...s, now: r[0], first: r.length > 1 ? r[r.length - 1] : undefined };
  });
  const size = Object.fromEntries(rows.map((r) => [r.key, r.now ? len.to(r.now.cm).toFixed(1) : null]));
  const change = Object.fromEntries(rows.map((r) => [r.key, r.now && r.first ? signed(len.to(r.now.cm) - len.to(r.first.cm)) : null]));
  const since = entries.length > 1 ? entries[entries.length - 1].date : null;
  // The ring turns accent where you shrank and light where you grew. Neither is good or bad.
  const moved = (key: SiteKey) => { const r = rows.find((x) => x.key === key); return r?.now && r.first ? len.to(r.now.cm) - len.to(r.first.cm) : 0; };
  const tone = (key: SiteKey): RingTone => (moved(key) <= -0.05 ? 'accent' : moved(key) >= 0.05 ? 'plain' : 'quiet');
  const caption = !entries.length
    ? 'Tap a spot to zoom in on it.'
    : view === 'change'
      ? since ? `Change in ${len.name} since ${longDate(since)}` : 'Measure a second time to see what changed.'
      : `In ${len.name}, last measured ${shortDate(entries[0].date)}`;

  return (
    <>
      <Columns
        ratio={1.2}
        left={
          <View>
            <Segmented value={view} onChange={setView} options={[{ key: 'size', label: 'Size' }, { key: 'change', label: 'Change' }, { key: 'list', label: 'List' }]} />
            <FsText variant="caption" style={{ textAlign: 'center', marginTop: space[2] }}>{caption}</FsText>
            {view === 'list' ? (
              <View style={{ marginTop: space[2] }}>
                {rows.map((r, i) => (
                  <Row
                    key={r.key}
                    first={i === 0}
                    title={r.label}
                    sub={r.now ? shortDate(r.now.date) : 'Not measured yet'}
                    onPress={() => open(r.key)}
                    right={
                      <View style={{ alignItems: 'flex-end' }}>
                        <FsText variant="cardTitle">{size[r.key] ?? '–'}</FsText>
                        {!!change[r.key] && <FsText variant="caption">{change[r.key]}</FsText>}
                      </View>
                    }
                  />
                ))}
              </View>
            ) : (
              <View style={{ marginTop: space[3] }}>
                <BodyFigure values={view === 'size' ? size : change} tone={view === 'change' ? tone : undefined} onPress={open} />
                {view === 'change' && !!since && (
                  <View style={styles.legend}>
                    {([['Smaller', colors.primary], ['Bigger', colors.text], ['Same', colors.muted]] as const).map(([label, color]) => (
                      <View key={label} style={styles.legendItem}>
                        <View style={[styles.legendLine, { backgroundColor: color }]} />
                        <FsText variant="caption">{label}</FsText>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            )}
            <View style={{ flexDirection: 'row', gap: space[2], marginTop: space[3], marginBottom: space[5] }}>
              <Button title="Measure" icon={Plus} onPress={() => router.push('/measurements')} style={{ flex: 1 }} />
              <Button title="Ideal sizes" variant="soft" onPress={() => router.push('/proportions')} style={{ flex: 1 }} />
            </View>
          </View>
        }
        right={
          <View>
            {entries.length > 0 && <SectionHeader title="Every time you measured" />}
            {entries.map((m, i) => {
              const filled = SITES.filter((s) => m[s.key] != null);
              return (
                <SwipeToDelete key={m.id} marginBottom={0} onDelete={() => { healthRepo.deleteMeasurement(m.id); refresh(); }} confirmTitle="Delete these measurements?" confirmMessage={`Everything measured on ${longDate(m.date)} will be removed.`}>
                  <View style={{ backgroundColor: colors.bg }}>
                    <Row
                      first={i === 0}
                      title={longDate(m.date)}
                      sub={filled.length === SITES.length ? 'Every spot' : filled.length > 3 ? `${filled.length} spots` : filled.map((s) => s.label).join(', ')}
                      onPress={() => setEntry(m)}
                      chevron
                    />
                  </View>
                </SwipeToDelete>
              );
            })}
          </View>
        }
      />

      {lastEntry.current && (
        <EntrySheet
          key={lastEntry.current.id}
          visible={!!entry}
          entry={lastEntry.current}
          entries={entries}
          len={len}
          onClose={() => setEntry(null)}
          onSaved={() => { setEntry(null); refresh(); }}
        />
      )}
    </>
  );
}

/** One day's measurements: what changed since the time before, and a way to correct them. */
function EntrySheet({ visible, entry, entries, len, onClose, onSaved }: {
  visible: boolean; entry: BodyMeasurement; entries: BodyMeasurement[]; len: Length; onClose: () => void; onSaved: () => void;
}) {
  const older = entries.slice(entries.findIndex((e) => e.id === entry.id) + 1);
  const [editing, setEditing] = useState(false);
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries(SITES.map((s) => [s.key, entry[s.key] != null ? len.to(entry[s.key] as number).toFixed(1) : ''])));

  const save = () => {
    const patch: Record<string, number | null> = {};
    for (const s of SITES) {
      const n = Number(vals[s.key].trim().replace(',', '.'));
      const was = entry[s.key] as number | null;
      // An untouched value keeps its exact stored size instead of the rounded one shown.
      if (was != null && vals[s.key] === len.to(was).toFixed(1)) continue;
      patch[s.key] = n > 0 ? len.from(n) : null;
    }
    if (Object.keys(patch).length) healthRepo.updateMeasurement(entry.id, patch);
    onSaved();
  };

  const rows = editing ? SITES : SITES.filter((s) => entry[s.key] != null);
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space[2] }}>
        <FsText variant="h1" style={{ flex: 1 }}>{longDate(entry.date)}</FsText>
        {editing ? <Button title="Save" small onPress={save} /> : <IconButton icon={Pencil} label="Edit" onPress={() => setEditing(true)} style={{ backgroundColor: colors.surfaceHigh }} />}
      </View>
      <SheetScroll style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled">
        {rows.map((s, i) => {
          const cm = entry[s.key] as number | null;
          const before = siteReadings(older, s.key)[0];
          return (
            <Row
              key={s.key}
              first={i === 0}
              title={s.label}
              sub={!editing && cm != null && before ? `${signed(len.to(cm) - len.to(before.cm))} since ${shortDate(before.date)}` : undefined}
              value={editing || cm == null ? undefined : `${len.to(cm).toFixed(1)} ${len.label}`}
              right={editing ? (
                <TextInput
                  value={vals[s.key]}
                  onChangeText={(t) => setVals((v) => ({ ...v, [s.key]: t }))}
                  keyboardType="decimal-pad"
                  placeholder="–"
                  placeholderTextColor={colors.muted}
                  selectTextOnFocus
                  accessibilityLabel={s.label}
                  style={styles.edit}
                />
              ) : undefined}
            />
          );
        })}
      </SheetScroll>
    </BottomSheet>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  legend: { flexDirection: 'row', justifyContent: 'center', gap: space[4], marginTop: space[2] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendLine: { width: 14, height: 4, borderRadius: 2 },
  edit: { width: 92, textAlign: 'right', color: colors.text, backgroundColor: colors.surfaceHigh, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 8, fontSize: 18 },
}));
