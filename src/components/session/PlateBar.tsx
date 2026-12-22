import { View, StyleSheet } from 'react-native';

import { Text } from '@/components/ui/Text';
import { PLATES } from '@/lib/plates';
import { type } from '@/theme/text';
import { colors, themedStyles, tint } from '@/theme/tokens';
import type { UnitSystem } from '@/types';

/** One end of a loaded bar, plates drawn to scale-ish height so you can match it at the rack. */
export function PlateBar({ perSide, system }: { perSide: number[]; system: UnitSystem }) {
  const all = PLATES[system];
  return (
    <View style={styles.wrap} accessible accessibilityLabel={perSide.length ? `Each side: ${perSide.join(', ')}` : 'Empty bar'}>
      <View style={styles.sleeve} />
      <View style={styles.collar} />
      {perSide.map((p, i) => {
        const k = all.indexOf(p) / Math.max(all.length - 1, 1); // 0 = heaviest
        return (
          <View key={i} style={{ alignItems: 'center' }}>
            <View style={{ width: 34 - k * 10, height: 116 - k * 62, borderRadius: 7, backgroundColor: k === 0 ? colors.primary : tint(0.75 - k * 0.45), alignItems: 'center', justifyContent: 'center' }}>
              <Text style={[type.nav, { color: k < 0.35 ? colors.onPrimary : colors.text }]}>{p}</Text>
            </View>
          </View>
        );
      })}
      <View style={styles.tip} />
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', height: 124, gap: 3, marginVertical: 12 },
  sleeve: { width: 44, height: 8, backgroundColor: colors.muted, borderTopLeftRadius: 4, borderBottomLeftRadius: 4, marginRight: -3 },
  collar: { width: 9, height: 26, borderRadius: 3, backgroundColor: colors.muted },
  tip: { flex: 1, height: 12, borderRadius: 3, backgroundColor: colors.border, marginLeft: -3 },
}));
