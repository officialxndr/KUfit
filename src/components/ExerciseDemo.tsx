import { useEffect, useState } from 'react';
import { View, StyleSheet, Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { Dumbbell, Pause, Play } from 'lucide-react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';

import Trainer3D from '@/components/trainer/Trainer3D';
import { useMotion } from '@/lib/useMotion';
import { colors, themedStyles } from '@/theme/tokens';
import type { Exercise } from '@/types';

/**
 * How the exercise is done: the 3D figure with its working muscles lit, turnable by dragging.
 * If the phone can't run the 3D view, a plain icon keeps the space.
 */
export function ExerciseDemo({ exercise, height, style }: { exercise: Exercise; height: number; style?: StyleProp<ViewStyle> }) {
  const { animate } = useMotion();
  const [playing, setPlaying] = useState(animate);
  const [has3d, setHas3d] = useState(true);
  const [shown, setShown] = useState(false);

  useEffect(() => { setHas3d(true); setShown(false); }, [exercise.id]);

  const fade = useAnimatedStyle(() => ({ opacity: animate ? withTiming(shown ? 1 : 0, { duration: 220 }) : shown ? 1 : 0 }), [shown, animate]);

  return (
    <View style={[{ height, overflow: 'hidden' }, style]}>
      {has3d ? (
        <Animated.View style={[StyleSheet.absoluteFill, fade]}>
          <Trainer3D exercise={exercise} playing={playing} onReady={() => setShown(true)} onUnavailable={() => setHas3d(false)} />
        </Animated.View>
      ) : (
        <View style={styles.none}><Dumbbell color={colors.muted} size={44} strokeWidth={1.4} /></View>
      )}
      {has3d && shown && (
        <Pressable onPress={() => setPlaying((p) => !p)} hitSlop={10} accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : 'Play'} style={styles.play}>
          {playing ? <Pause color={colors.text} size={16} fill={colors.text} /> : <Play color={colors.text} size={16} fill={colors.text} />}
        </Pressable>
      )}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  none: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  play: { position: 'absolute', right: 0, bottom: 8, width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
}));
