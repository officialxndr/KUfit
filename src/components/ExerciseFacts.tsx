import { View } from 'react-native';

import { FsText } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { type } from '@/theme/text';
import { colors, space } from '@/theme/tokens';
import type { Exercise } from '@/types';

const list = (a: string[]) => a.map((m) => (m === 'Cardiovascular system' ? 'Heart and lungs' : m)).join(', ');

/** Which muscles work: the main ones in the accent, exactly as they glow on the figure. */
export function MuscleLine({ exercise }: { exercise: Exercise }) {
  const { musclesPrimary: main, musclesSecondary: helps } = exercise;
  if (!main.length && !helps.length) return null;
  return (
    <View style={{ flexDirection: 'row', gap: space[6] }}>
      {main.length > 0 && (
        <View style={{ flexShrink: 1 }}>
          <FsText variant="caption">Works</FsText>
          <Text style={[type.cardTitle, { color: colors.primary }]}>{list(main)}</Text>
        </View>
      )}
      {helps.length > 0 && (
        <View style={{ flex: 1 }}>
          <FsText variant="caption">Also</FsText>
          <Text style={type.cardTitle}>{list(helps)}</Text>
        </View>
      )}
    </View>
  );
}

/** Numbered how-to. */
export function Steps({ steps }: { steps: string[] }) {
  return (
    <View style={{ gap: space[3] }}>
      {steps.map((s, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: space[3] }}>
          <Text style={[type.cardTitle, { width: 18, color: colors.muted }]}>{i + 1}</Text>
          {/* Some catalog steps arrive prefixed with "Step:1". */}
          <FsText variant="body" style={{ flex: 1, lineHeight: 23 }}>{s.replace(/^step\s*:?\s*\d+\s*/i, '')}</FsText>
        </View>
      ))}
    </View>
  );
}
