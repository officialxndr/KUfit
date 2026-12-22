import { View, StyleSheet, Pressable, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { X, Plus } from 'lucide-react-native';

import { Button, FsText, Segmented } from '@/components/ui';
import { FormPage, SwitchRow } from '@/components/ui/form';
import { TimeField, formatTime } from '@/components/TimeField';
import { StepperField } from '@/components/StepperField';
import {
  useRemindersStore, REMINDER_KEYS, REMINDER_META, EVERY_DAY, todayISO,
  type IntervalReminder, type IntervalUnit, type FoodReminder, type ReminderKey,
  type ReminderPatch, type ScheduleReminder,
} from '@/stores/remindersStore';
import { ensurePermission, syncScheduledNotifications } from '@/lib/reminders';
import { colors, radius, space, themedStyles } from '@/theme/tokens';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const UNITS: { key: IntervalUnit; label: string }[] = [
  { key: 'days', label: 'Days' },
  { key: 'weeks', label: 'Weeks' },
  { key: 'months', label: 'Months' },
  { key: 'years', label: 'Years' },
];

export default function RemindersScreen() {
  const router = useRouter();
  const reminders = useRemindersStore((s) => s.reminders);
  const setReminder = useRemindersStore((s) => s.setReminder);
  const setPermissionGranted = useRemindersStore((s) => s.setPermissionGranted);

  // Persist the patch, then re-sync the OS schedule from the freshest store state.
  const update = (key: ReminderKey, patch: ReminderPatch) => {
    setReminder(key, patch);
    syncScheduledNotifications(useRemindersStore.getState().reminders);
  };

  const toggle = async (key: ReminderKey, on: boolean) => {
    if (on) {
      const granted = await ensurePermission();
      setPermissionGranted(granted);
      if (!granted) {
        Alert.alert(
          'Notifications off',
          'Hale isn’t allowed to send notifications, so this shows only as a nudge on Today. You can allow them in your phone’s settings.',
        );
      }
    }
    const patch: ReminderPatch = { enabled: on };
    // Start an interval reminder's cadence from today when first turned on.
    if (on && reminders[key].mode === 'interval' && !(reminders[key] as IntervalReminder).anchorDate) {
      patch.anchorDate = todayISO();
    }
    update(key, patch);
  };

  return (
    <FormPage title="Reminders" onClose={() => router.back()}>
      <FsText variant="body" style={{ color: colors.muted, marginBottom: space[2] }}>Turn on only what helps. You’ll get a notification, and a nudge on Today.</FsText>
      {REMINDER_KEYS.map((key, i) => {
        const cfg = reminders[key];
        return (
          <View key={key} style={i > 0 && styles.line}>
            <SwitchRow first title={REMINDER_META[key].title} sub={cfg.enabled ? summarize(cfg) : undefined} value={cfg.enabled} onValueChange={(v) => toggle(key, v)} />
            {cfg.enabled && (
              <View style={styles.editor}>
                {cfg.mode === 'interval' && <IntervalEditor cfg={cfg} onChange={(p) => update(key, p)} />}
                {cfg.mode === 'schedule' && <ScheduleEditor cfg={cfg} onChange={(p) => update(key, p)} />}
                {cfg.mode === 'food' && <FoodEditor cfg={cfg} onChange={(p) => update(key, p)} />}
              </View>
            )}
          </View>
        );
      })}
    </FormPage>
  );
}

/** Measurements: every N days/weeks/months/years at a time of day. */
function IntervalEditor({ cfg, onChange }: { cfg: IntervalReminder; onChange: (p: ReminderPatch) => void }) {
  return (
    <>
      <View style={styles.between}>
        <FsText variant="body">Every</FsText>
        <StepperField value={cfg.every} min={1} max={999} onCommit={(n) => onChange({ every: n, anchorDate: todayISO() })} />
      </View>
      <Segmented options={UNITS} value={cfg.unit} onChange={(unit) => onChange({ unit, anchorDate: todayISO() })} />
      <View style={styles.between}>
        <FsText variant="body">At</FsText>
        <TimeField hour={cfg.hour} minute={cfg.minute} onChange={(hour, minute) => onChange({ hour, minute })} />
      </View>
    </>
  );
}

/** Weight + workout: weekdays (with an "Every day" shortcut) at a time of day. */
function ScheduleEditor({ cfg, onChange }: { cfg: ScheduleReminder; onChange: (p: ReminderPatch) => void }) {
  const everyDay = cfg.weekdays.length >= 7;
  const toggleWeekday = (day: number) => {
    const has = cfg.weekdays.includes(day);
    const weekdays = has ? cfg.weekdays.filter((d) => d !== day) : [...cfg.weekdays, day].sort((a, b) => a - b);
    onChange({ weekdays: weekdays.length ? weekdays : cfg.weekdays }); // never empty
  };
  return (
    <>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {WEEKDAYS.map((label, day) => {
          const on = cfg.weekdays.includes(day);
          return (
            <Pressable
              key={day}
              onPress={() => toggleWeekday(day)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={[styles.day, on && { backgroundColor: colors.text }]}
            >
              <FsText variant="body" style={on ? { color: colors.bg } : { color: colors.muted }}>{label}</FsText>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.between}>
        <TimeField hour={cfg.hour} minute={cfg.minute} onChange={(hour, minute) => onChange({ hour, minute })} />
        {!everyDay && <Button small variant="ghost" title="Every day" onPress={() => onChange({ weekdays: [...EVERY_DAY] })} />}
      </View>
    </>
  );
}

/** Food: one or more daily times; only nudges if nothing's been logged that day. */
function FoodEditor({ cfg, onChange }: { cfg: FoodReminder; onChange: (p: ReminderPatch) => void }) {
  const setTime = (idx: number, hour: number, minute: number) =>
    onChange({ times: cfg.times.map((t, i) => (i === idx ? { hour, minute } : t)) });
  const removeTime = (idx: number) =>
    onChange({ times: cfg.times.filter((_, i) => i !== idx) });
  const addTime = () => onChange({ times: [...cfg.times, { hour: 12, minute: 0 }] });

  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
        {cfg.times.map((t, idx) => (
          <View key={idx} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <TimeField hour={t.hour} minute={t.minute} onChange={(hour, minute) => setTime(idx, hour, minute)} />
            {cfg.times.length > 1 && (
              <Pressable onPress={() => removeTime(idx)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Remove this time" style={{ padding: 8 }}>
                <X color={colors.muted} size={16} />
              </Pressable>
            )}
          </View>
        ))}
        <Button small variant="ghost" icon={Plus} title="Add a time" onPress={addTime} />
      </View>
      <FsText variant="caption">Only if you haven’t logged any food yet that day.</FsText>
    </>
  );
}

/** One-line summary shown under an enabled reminder's title. */
function summarize(cfg: IntervalReminder | ScheduleReminder | FoodReminder): string {
  if (cfg.mode === 'interval') {
    const unit = cfg.every === 1 ? cfg.unit.replace(/s$/, '') : cfg.unit;
    return `Every ${cfg.every === 1 ? '' : `${cfg.every} `}${unit} at ${formatTime(cfg.hour, cfg.minute)}`;
  }
  if (cfg.mode === 'schedule') {
    const days = cfg.weekdays.length >= 7
      ? 'Every day'
      : [...cfg.weekdays].sort((a, b) => a - b).map((d) => WEEKDAYS[d]).join(', ');
    return `${days} at ${formatTime(cfg.hour, cfg.minute)}`;
  }
  return cfg.times.map((t) => formatTime(t.hour, t.minute)).join(', ');
}

const styles = themedStyles(() => StyleSheet.create({
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  editor: { gap: space[3], paddingBottom: space[4] },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] },
  day: { flex: 1, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
}));
