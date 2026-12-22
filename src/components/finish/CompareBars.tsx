import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import { Card, FsText } from '@/components/ui';
import { shortDate, isoLocalDay } from '@/lib/date';
import { toDisplay } from '@/lib/units';
import { useMotion } from '@/lib/useMotion';
import type { Compare } from '@/lib/workoutRecap';
import { accentFade, colors, space, themedStyles } from '@/theme/tokens';
import type { UnitSystem } from '@/types';

/** This workout against the last time it was done: two bars per number, no verdict either way. */
export function CompareBars({ rows, name, startedAt, unit, play }: { rows: Compare[]; name: string; startedAt: string; unit: UnitSystem; play: boolean }) {
  const show = (r: Compare, n: number) => (r.kind === 'weight' ? Math.round(toDisplay(n, unit)) : Math.round(n)).toLocaleString();
  const day = shortDate(isoLocalDay(new Date(startedAt)));
  return (
    <Card style={{ gap: space[3] }}>
      <FsText variant="cardTitle">{`Compared to last ${name}`}</FsText>
      {rows.map((r, i) => {
        const most = r.label === 'Effort' ? 10 : Math.max(r.now, r.then, 1);
        return (
          <View key={r.label} style={{ gap: 3 }}>
            <FsText variant="caption">{r.label}</FsText>
            <Line share={r.now / most} text={show(r, r.now)} label="Today" index={i * 2} play={play} accent />
            <Line share={r.then / most} text={show(r, r.then)} label={day} index={i * 2 + 1} play={play} />
          </View>
        );
      })}
    </Card>
  );
}

function Line({ share, text, label, index, play, accent }: { share: number; text: string; label: string; index: number; play: boolean; accent?: boolean }) {
  const { animate } = useMotion();
  const p = useSharedValue(animate ? 0 : 1);
  useEffect(() => {
    if (!animate) p.value = 1;
    else if (play) p.value = withDelay(index * 90, withSpring(1, { damping: 18, stiffness: 130, overshootClamping: true }));
  }, [play, animate, index, p]);
  const grow = useAnimatedStyle(() => ({ width: `${Math.max(0, p.value) * Math.max(0.04, share) * 100}%` }));
  return (
    <View style={styles.line}>
      <FsText variant="nav" style={{ width: 48, color: colors.muted }}>{label}</FsText>
      <View style={{ flex: 1 }}>
        <Animated.View style={[styles.bar, { backgroundColor: accent ? colors.primary : colors.border }, accent && accentFade('across'), grow]} />
      </View>
      <FsText variant="body" style={{ minWidth: 52, textAlign: 'right', color: accent ? colors.text : colors.muted }}>{text}</FsText>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  bar: { height: 20, borderRadius: 7 },
}));
