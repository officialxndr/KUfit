import { useEffect, useState } from 'react';
import { View, StyleSheet, Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { Dumbbell, Pause, Play } from 'lucide-react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';

import Trainer3D from '@/components/trainer/Trainer3D';
import { Text } from '@/components/ui/Text';
import { cacheGif, resolveMediaSource, type MediaSource } from '@/lib/exerciseMedia';
import { useMotion } from '@/lib/useMotion';
import { type } from '@/theme/text';
import { colors, radius, themedStyles } from '@/theme/tokens';
import type { Exercise } from '@/types';

type Mode = '3d' | 'clip';

/**
 * How the exercise is done: the 3D figure with its working muscles lit, turnable by dragging.
 * Falls back to the original clip when there's no movement for it or the phone can't run the 3D
 * view; where both exist, a small switch offers the clip as a second reference.
 */
export function ExerciseDemo({ exercise, height, style }: { exercise: Exercise; height: number; style?: StyleProp<ViewStyle> }) {
  const { animate } = useMotion();
  const [playing, setPlaying] = useState(animate);
  const [mode, setMode] = useState<Mode>('3d');
  const [has3d, setHas3d] = useState(true);
  const [shown, setShown] = useState(false);
  const [source, setSource] = useState<MediaSource>(() => resolveMediaSource(exercise));

  useEffect(() => { setHas3d(true); setShown(false); setMode('3d'); setSource(resolveMediaSource(exercise)); }, [exercise.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const clip = !has3d || mode === 'clip';
  useEffect(() => {
    if (!clip) return; // only fetch the clip when it's about to be seen
    let live = true;
    cacheGif(exercise).then((uri) => { if (live && uri) setSource({ uri }); });
    return () => { live = false; };
  }, [clip, exercise]);

  const fade = useAnimatedStyle(() => ({ opacity: animate ? withTiming(shown ? 1 : 0, { duration: 220 }) : shown ? 1 : 0 }), [shown, animate]);

  return (
    <View style={[{ height, overflow: 'hidden' }, style]}>
      {has3d && (
        <Animated.View style={[StyleSheet.absoluteFill, fade, clip && { display: 'none' }]}>
          <Trainer3D exercise={exercise} playing={playing && !clip} onReady={() => setShown(true)} onUnavailable={() => setHas3d(false)} />
        </Animated.View>
      )}
      {clip && (source
        ? <View style={styles.clip}><Image source={source} style={StyleSheet.absoluteFill} contentFit="contain" autoplay={playing} transition={150} /></View>
        : <View style={styles.none}><Dumbbell color={colors.muted} size={44} strokeWidth={1.4} /></View>)}
      {has3d && shown && (
        <View style={styles.bar} pointerEvents="box-none">
          {!!source && (
            <View style={styles.switch}>
              {(['3d', 'clip'] as Mode[]).map((m) => (
                <Pressable key={m} onPress={() => setMode(m)} hitSlop={6} accessibilityRole="button" accessibilityState={{ selected: mode === m }} style={[styles.opt, mode === m && styles.optOn]}>
                  <Text style={[type.nav, { color: mode === m ? colors.text : colors.muted }]}>{m === '3d' ? '3D' : 'Clip'}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <View style={{ flex: 1 }} />
          {!clip && (
            <Pressable onPress={() => setPlaying((p) => !p)} hitSlop={10} accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : 'Play'} style={styles.play}>
              {playing ? <Pause color={colors.text} size={16} fill={colors.text} /> : <Play color={colors.text} size={16} fill={colors.text} />}
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  // The clips are drawn on white, so give them a tile instead of letting them float.
  clip: { flex: 1, alignSelf: 'center', aspectRatio: 1, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: '#ffffff' },
  none: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 8, flexDirection: 'row', alignItems: 'center' },
  switch: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.full, padding: 3 },
  opt: { minHeight: 30, minWidth: 48, paddingHorizontal: 12, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  optOn: { backgroundColor: colors.border },
  play: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
}));
