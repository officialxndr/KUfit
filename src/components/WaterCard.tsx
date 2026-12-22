import { View, StyleSheet } from 'react-native';
import { Plus, Undo2 } from 'lucide-react-native';

import { Button, Card, FsText, IconButton } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { Ticks } from '@/components/mono';
import { UNIT_LABELS, mlToDisplay, FL_OZ_ML } from '@/lib/units';
import { colors, space, themedStyles } from '@/theme/tokens';
import type { UnitSystem } from '@/types';

/** Quick-add increments per unit system (a glass/cup and a bottle), stored in ml. */
function increments(system: UnitSystem): { label: string; ml: number }[] {
  return system === 'IMPERIAL'
    ? [{ label: 'Cup', ml: 8 * FL_OZ_ML }, { label: 'Bottle', ml: 16 * FL_OZ_ML }]
    : [{ label: 'Glass', ml: 250 }, { label: 'Bottle', ml: 500 }];
}

/**
 * Daily water tracker for the Food → Today screen (only rendered when `profile.trackWater`).
 * Progress bar + quick-add pills + undo. Presentational — the parent owns the data (reads
 * `waterRepo.getWaterTotal(date)` on focus) and passes handlers.
 */
export function WaterCard({
  totalMl,
  goalMl,
  unitSystem,
  onAdd,
  onUndo,
}: {
  totalMl: number;
  goalMl: number;
  unitSystem: UnitSystem;
  onAdd: (ml: number) => void;
  onUndo: () => void;
}) {
  const label = UNIT_LABELS[unitSystem].volume;
  return (
    <Card style={{ marginTop: space[3], marginBottom: space[3] }}>
      <View style={styles.head}>
        <FsText variant="cardTitle" style={{ flex: 1 }}>Water</FsText>
        <FsText variant="body">
          {mlToDisplay(totalMl, unitSystem)}
          <Text style={{ color: colors.muted }}>{` of ${mlToDisplay(goalMl, unitSystem)} ${label}`}</Text>
        </FsText>
      </View>
      <Ticks value={goalMl > 0 ? totalMl / goalMl : 0} count={20} height={20} />
      <View style={styles.btnRow}>
        {increments(unitSystem).map((inc) => (
          <Button key={inc.label} small variant="soft" icon={Plus} title={`${inc.label}, ${mlToDisplay(inc.ml, unitSystem)}`} onPress={() => onAdd(inc.ml)} />
        ))}
        <View style={{ flex: 1 }} />
        <IconButton icon={Undo2} label="Undo last drink" size={36} onPress={onUndo} disabled={totalMl <= 0} style={totalMl <= 0 && { opacity: 0.4 }} />
      </View>
    </Card>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'baseline', marginBottom: space[3] },
  btnRow: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginTop: space[3] },
}));
