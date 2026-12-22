import { useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Button, FsText, Segmented } from '@/components/ui';
import { StepperField } from '@/components/StepperField';
import { colors, radius, space, themedStyles } from '@/theme/tokens';

/**
 * Tappable time input that opens a small popup with hour/minute steppers.
 * JS-only (no native picker — consistent with `DateField`), so it works in
 * Expo Go. `hour` is 0–23, `minute` 0–59; the field displays 12-hour AM/PM.
 */
export function formatTime(hour: number, minute: number): string {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const ampm = hour < 12 ? 'AM' : 'PM';
  return `${h12}:${String(minute).padStart(2, '0')} ${ampm}`;
}

export function TimeField({
  hour, minute, onChange,
}: {
  hour: number;
  minute: number;
  onChange: (hour: number, minute: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [h, setH] = useState(hour);
  const [m, setM] = useState(minute);

  const openPicker = () => { setH(hour); setM(minute); setOpen(true); };
  const done = () => { onChange(h, m); setOpen(false); };

  return (
    <>
      <Pressable onPress={openPicker} style={styles.field} accessibilityRole="button" accessibilityLabel={`Time, ${formatTime(hour, minute)}`}>
        <FsText variant="cardTitle">{formatTime(hour, minute)}</FsText>
      </Pressable>

      <BottomSheet visible={open} onClose={() => setOpen(false)}>
        <FsText style={{ fontSize: 72, lineHeight: 82, textAlign: 'center' }}>{formatTime(h, m)}</FsText>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space[6], marginTop: space[3] }}>
          <View style={{ alignItems: 'center', gap: 6 }}>
            <FsText variant="caption">Hour</FsText>
            <StepperField value={h % 12 || 12} onCommit={(n) => { const next = n < 1 ? 12 : n > 12 ? 1 : n; setH((next % 12) + (h >= 12 ? 12 : 0)); }} min={0} max={13} />
          </View>
          <View style={{ alignItems: 'center', gap: 6 }}>
            <FsText variant="caption">Minute</FsText>
            <StepperField value={m} onCommit={(n) => setM(n >= 60 ? 0 : n < 0 ? 55 : n)} step={5} min={-5} max={60} />
          </View>
        </View>
        <Segmented value={h < 12 ? 'am' : 'pm'} onChange={(k) => setH((h % 12) + (k === 'pm' ? 12 : 0))} options={[{ key: 'am', label: 'AM' }, { key: 'pm', label: 'PM' }]} style={{ backgroundColor: colors.bg, marginTop: space[5] }} />
        <Button title="Done" onPress={done} style={{ marginTop: space[4] }} />
      </BottomSheet>
    </>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  field: { backgroundColor: colors.surfaceHigh, borderRadius: radius.full, paddingHorizontal: 16, minHeight: 40, justifyContent: 'center', alignSelf: 'flex-start' },
}));
