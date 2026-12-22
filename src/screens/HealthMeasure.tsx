import { useCallback, useRef, useState } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Pencil, Plus } from 'lucide-react-native';

import { BodyFigure } from '@/components/BodyFigure';
import { BottomSheet } from '@/components/BottomSheet';
import { AreaChart, Columns } from '@/components/mono';
import { StepperField } from '@/components/StepperField';
import { SwipeToDelete } from '@/components/SwipeToDelete';
import { Button, FsText, IconButton, Row, SectionHeader, Segmented } from '@/components/ui';
import { Text, TextInput } from '@/components/ui/Text';
import { longDate, parseLocalDay, shortDate, isoLocalDay } from '@/lib/date';
import { siteLabel, siteReadings, SITES, type SiteKey } from '@/lib/measureSites';
import { idealProportions } from '@/lib/proportions';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { UNIT_LABELS, inchesToCm } from '@/lib/units';
import { useSettingsStore } from '@/stores/settingsStore';
import { type } from '@/theme/text';
import { colors, radius, space, themedStyles } from '@/theme/tokens';
import type { BodyMeasurement } from '@/types';

type Period = '1' | '3' | '6' | '12' | 'all';
const PERIODS: { key: Period; label: string }[] = [
  { key: '1', label: '1 mo' }, { key: '3', label: '3 mo' }, { key: '6', label: '6 mo' }, { key: '12', label: '1 yr' }, { key: 'all', label: 'All' },
];
const signed = (d: number) => (Math.abs(d) < 0.05 ? '0' : `${d > 0 ? '+' : '–'}${Math.abs(d).toFixed(1)}`);

/** Display units for body lengths. */
function useLength() {
  const unit = useSettingsStore((s) => s.profile.unitSystem);
  const imperial = unit === 'IMPERIAL';
  return {
    imperial,
    label: UNIT_LABELS[unit].smallLength,
    name: imperial ? 'inches' : 'centimeters',
    to: (cm: number) => (imperial ? cm / 2.54 : cm),
    from: (v: number) => (imperial ? inchesToCm(v) : v),
  };
}
type Length = ReturnType<typeof useLength>;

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
  const [site, setSite] = useState<SiteKey | null>(null);

  const refresh = useCallback(() => setEntries(healthRepo.getMeasurements()), []);
  useFocusEffect(refresh);

  // Kept while a sheet slides out, so it doesn't empty on the way.
  const lastEntry = useRef<BodyMeasurement | null>(null);
  if (entry) lastEntry.current = entry;
  const lastSite = useRef<SiteKey | null>(null);
  if (site) lastSite.current = site;

  const rows = SITES.map((s) => {
    const r = siteReadings(entries, s.key);
    return { ...s, now: r[0], first: r.length > 1 ? r[r.length - 1] : undefined };
  });
  const size = Object.fromEntries(rows.map((r) => [r.key, r.now ? len.to(r.now.cm).toFixed(1) : null]));
  const change = Object.fromEntries(rows.map((r) => [r.key, r.now && r.first ? signed(len.to(r.now.cm) - len.to(r.first.cm)) : null]));
  const since = entries.length > 1 ? entries[entries.length - 1].date : null;
  const caption = !entries.length
    ? 'Tap a spot to see how it changes over time.'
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
                    onPress={() => setSite(r.key)}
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
              <BodyFigure values={view === 'size' ? size : change} onPress={setSite} />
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
      {lastSite.current && (
        <SiteSheet
          visible={!!site}
          site={lastSite.current}
          entries={entries}
          len={len}
          onConfigure={() => { setSite(null); router.push('/proportions'); }}
          onMeasure={() => { setSite(null); router.push('/measurements'); }}
          onClose={() => setSite(null)}
        />
      )}
    </>
  );
}

/** One spot: its size now, the trend, a goal, and the ideal size for your frame. */
function SiteSheet({ visible, site, entries, len, onConfigure, onMeasure, onClose }: {
  visible: boolean; site: SiteKey; entries: BodyMeasurement[]; len: Length; onConfigure: () => void; onMeasure: () => void; onClose: () => void;
}) {
  const goals = useSettingsStore((s) => s.profile.measurementGoals) ?? {};
  const wristCm = useSettingsStore((s) => s.profile.wristCm);
  const ankleCm = useSettingsStore((s) => s.profile.ankleCm);
  const setProfile = useSettingsStore((s) => s.setProfile);
  const [period, setPeriod] = useState<Period>('3');
  const [sel, setSel] = useState<number | null>(null);

  const goalCm = goals[site] ?? null;
  const idealCm = (idealProportions(wristCm, ankleCm) as Record<string, number> | null)?.[site] ?? null;
  const setGoal = (cm: number) => setProfile({ measurementGoals: { ...goals, [site]: cm } });
  const clearGoal = () => { const { [site]: _, ...rest } = goals; setProfile({ measurementGoals: rest }); };

  const readings = siteReadings(entries, site);
  const now = readings[0];
  const cutoff = new Date();
  if (period !== 'all') cutoff.setMonth(cutoff.getMonth() - Number(period));
  const cutoffIso = isoLocalDay(cutoff);
  const shown = [...(period === 'all' ? readings : readings.filter((r) => r.date >= cutoffIso))].reverse();
  // Compare with the reading just before the window, else the oldest one inside it.
  const base = period === 'all' ? readings[readings.length - 1] : readings.find((r) => r.date <= cutoffIso) ?? shown[0];
  const change = now && base && base.date !== now.date ? len.to(now.cm) - len.to(base.cm) : null;
  const at = sel != null ? shown[sel] : now;
  const toGo = goalCm != null && now ? len.to(goalCm) - len.to(now.cm) : null;

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <ScrollView style={{ flexShrink: 1 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
          <View style={{ flex: 1 }}>
            <FsText variant="caption">{siteLabel(site)}{at && `, ${shortDate(at.date)}`}</FsText>
            <Text style={type.display}>{at ? len.to(at.cm).toFixed(1) : '–'}<Text style={[type.h2, { color: colors.muted }]}> {len.label}</Text></Text>
          </View>
          {change != null && (
            <View style={{ alignItems: 'flex-end', paddingBottom: 8 }}>
              <FsText variant="caption">{period === 'all' ? 'Since start' : 'Change'}</FsText>
              <FsText variant="h2">{signed(change)} {len.label}</FsText>
            </View>
          )}
        </View>

        {!now ? (
          <>
            <FsText variant="body" style={{ marginVertical: space[3] }}>You haven’t measured this spot yet.</FsText>
            <Button title="Measure now" onPress={onMeasure} />
          </>
        ) : (
          <>
            <View style={{ marginTop: space[3] }}>
              {shown.length > 1 ? (
                <AreaChart
                  points={shown.map((r) => ({ x: parseLocalDay(r.date).getTime() / 864e5, y: len.to(r.cm) }))}
                  goal={goalCm != null ? len.to(goalCm) : null}
                  goalLabel="Goal"
                  height={130}
                  scale
                  format={(n) => n.toFixed(1)}
                  inspect={setSel}
                />
              ) : (
                <FsText variant="caption" style={{ paddingVertical: space[6], textAlign: 'center' }}>Two measurements in this period draw a line here.</FsText>
              )}
            </View>
            <Segmented options={PERIODS} value={period} onChange={(p) => { setPeriod(p); setSel(null); }} style={{ marginTop: space[3], backgroundColor: colors.bg }} />
          </>
        )}

        <View style={{ marginTop: space[4] }}>
          <Row
            first
            title="Goal"
            sub={toGo != null ? (Math.abs(toGo) < 0.05 ? 'You’re there' : `${Math.abs(toGo).toFixed(1)} ${len.label} to ${toGo > 0 ? 'gain' : 'lose'}`) : 'None set'}
            right={
              <StepperField
                value={goalCm != null ? Math.round(len.to(goalCm) * 10) / 10 : now ? Math.round(len.to(now.cm) * 10) / 10 : 0}
                decimals={1}
                onCommit={(n) => (n > 0 ? setGoal(len.from(n)) : clearGoal())}
                step={len.imperial ? 0.5 : 1}
                max={len.imperial ? 100 : 250}
                unit={len.label}
              />
            }
          />
          {goalCm != null && <Button title="Remove goal" variant="ghost" small onPress={clearGoal} style={{ alignSelf: 'flex-end' }} />}
          {idealCm != null ? (
            <Row
              title={`Ideal for your frame: ${len.to(idealCm).toFixed(1)} ${len.label}`}
              sub={site === 'waist' ? 'From your wrist size. A guideline, and the one spot to stay at or under.' : 'From your wrist size. A guideline, not a rule.'}
              right={<Button title="Use" small variant="soft" onPress={() => setGoal(idealCm)} />}
            />
          ) : (
            <Row title="Ideal for your frame" sub="Add your wrist size to see a target for this spot" onPress={onConfigure} chevron />
          )}
        </View>
      </ScrollView>
    </BottomSheet>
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
      <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled">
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
      </ScrollView>
    </BottomSheet>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  edit: { width: 92, textAlign: 'right', color: colors.text, backgroundColor: colors.surfaceHigh, borderRadius: radius.sm, paddingHorizontal: 12, paddingVertical: 8, fontSize: 18 },
}));
