import { useEffect } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';

import { FsText, Button } from '@/components/ui';
import { useTourStore } from '@/stores/tourStore';
import { useNavStore } from '@/stores/navStore';
import { scrollMainTo } from '@/lib/appScroll';
import { useMotion } from '@/lib/useMotion';
import { DURATION, EASE } from '@/theme/motion';
import { haptic } from '@/lib/haptics';
import { colors, space, shadow, themedStyles } from '@/theme/tokens';

/**
 * The guided feature tour overlay. Rendered once at the top of `AppShell`; shows
 * only when `tourStore.active`. Each step drives the shell to a real screen via
 * `navStore.setSection`, with a docked explainer card floating above the bottom
 * nav (so the nav/FAB still peek through). A transparent touch-blocker keeps the
 * live UI non-interactive mid-tour — navigation is via the card's buttons only.
 */
export function FeatureTour() {
  const active = useTourStore((s) => s.active);
  const step = useTourStore((s) => s.step);
  const steps = useTourStore((s) => s.steps);
  const next = useTourStore((s) => s.next);
  const back = useTourStore((s) => s.back);
  const insets = useSafeAreaInsets();
  const { animate } = useMotion();

  // Drive the shell to the step's screen, then scroll it into view.
  useEffect(() => {
    if (!active) return;
    const s = steps[step];
    if (!s) return;
    useNavStore.getState().setSection(s.section, s.subTab ?? null);
    // Reset to top immediately, then scroll to the step's target once the new
    // screen has mounted/laid out.
    scrollMainTo(0, false);
    const t = setTimeout(() => scrollMainTo(s.scroll ?? 0, true), 280);
    return () => clearTimeout(t);
  }, [active, step, steps]);

  if (!active || steps.length === 0) return null;

  const s = steps[step];
  const isLast = step === steps.length - 1;
  const finish = () => {
    useTourStore.getState().stop();
    useNavStore.getState().setSection('dashboard', 'overview');
  };

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* Blocks the live UI from being tapped during the tour (no dim — screens stay visible). */}
      <Pressable style={StyleSheet.absoluteFill} onPress={() => {}} />

      <View style={[styles.cardWrap, { bottom: insets.bottom + 70 }]} pointerEvents="box-none">
        <Animated.View entering={animate ? SlideInDown.duration(DURATION.base).easing(EASE.standard) : undefined} style={styles.card}>
          <View style={styles.bars}>
            {steps.map((_, i) => <View key={i} style={[styles.bar, i <= step && { backgroundColor: colors.primary }]} />)}
          </View>
          <Animated.View key={step} entering={animate ? FadeIn.duration(DURATION.base) : undefined}>
            <FsText variant="caption">{s.page}</FsText>
            <FsText variant="h1" style={{ marginTop: 2 }}>{s.title}</FsText>
            <FsText variant="body" style={{ marginTop: space[1], color: colors.muted }}>{s.body}</FsText>
          </Animated.View>
          <View style={styles.actions}>
            <Button small title={isLast ? 'Close' : 'Skip'} variant="ghost" onPress={() => { haptic.tap(); finish(); }} />
            <View style={{ flex: 1 }} />
            {step > 0 && <Button small title="Back" variant="soft" onPress={() => { haptic.tap(); back(); }} style={{ backgroundColor: colors.border }} />}
            <Button small title={isLast ? 'Done' : 'Next'} onPress={() => { haptic.tap(); if (isLast) finish(); else next(); }} />
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  cardWrap: { position: 'absolute', left: space[3], right: space[3], alignItems: 'center' },
  card: { width: '100%', maxWidth: 480, backgroundColor: colors.surfaceHigh, borderRadius: 28, padding: 20, ...shadow.pop },
  bars: { flexDirection: 'row', gap: 4, marginBottom: space[4] },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.border },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space[2], marginTop: space[4] },
}));
