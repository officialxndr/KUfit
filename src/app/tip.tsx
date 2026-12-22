import { useEffect, useState } from 'react';
import { View, StyleSheet, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { Coffee } from 'lucide-react-native';

import { FsText, Button } from '@/components/ui';
import { ModalHeader } from '@/components/ModalHeader';
import { LoudPanel } from '@/components/mono';
import { Confetti } from '@/components/anim/Confetti';
import { useTipJar, tipJarSupported, type TipTier } from '@/lib/iap';
import { useDonationStore } from '@/stores/donationStore';
import { openSupport } from '@/lib/support';
import { useMotion } from '@/lib/useMotion';
import { haptic } from '@/lib/haptics';
import { colors, PAGE_PADDING, radius, space, themedStyles, pageGlow } from '@/theme/tokens';

/**
 * "Buy the dev a coffee" — the native StoreKit tip jar (iOS). Reached from the Dashboard
 * support nudge and Settings → Buy the dev a coffee. Android never opens this (it uses the
 * Ko-fi link); if it's somehow reached without IAP support, it falls back to that link.
 */
export default function TipScreen() {
  const router = useRouter();
  return (
    <View style={styles.screen}>
      <ModalHeader title="Buy the dev a coffee" onClose={() => router.back()} />
      {tipJarSupported ? <TipJarBody /> : <UnsupportedBody />}
    </View>
  );
}

function Intro() {
  return (
    <>
      <Coffee color={colors.primary} size={72} strokeWidth={1.2} />
      <FsText variant="display" style={{ marginTop: space[4] }}>Hale is free, and stays free</FsText>
      <FsText variant="body" style={{ color: colors.muted, marginTop: space[3] }}>
        No ads, no account, nothing locked away. If it’s useful to you, a coffee helps me keep building it. It’s optional and unlocks nothing.
      </FsText>
    </>
  );
}

function TipJarBody() {
  const router = useRouter();
  const { animate, confetti } = useMotion();
  const { tiers, ready, purchasing, thanked, error, buy } = useTipJar();
  const [waited, setWaited] = useState(false);

  // Once a tip lands, snooze the Dashboard nudge (same as the old "Donate" tap did).
  useEffect(() => {
    if (thanked) {
      haptic.success();
      useDonationStore.getState().markDonated();
    }
  }, [thanked]);

  // Give the store a generous window to load before showing "unavailable" — on a
  // personal-team build (no Paid Apps Agreement) products never arrive, which is expected.
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 8000);
    return () => clearTimeout(t);
  }, []);

  if (thanked) {
    return (
      <View style={styles.center}>
        {confetti && <Confetti />}
        <LoudPanel style={{ alignSelf: 'stretch', paddingVertical: 48 }}>
          <Coffee color={colors.onPrimary} size={72} strokeWidth={1.2} />
          <FsText variant="display" style={{ color: colors.onPrimary, marginTop: space[4] }}>Thanks for the coffee!</FsText>
        </LoudPanel>
        <FsText variant="body" style={{ color: colors.muted }}>
          It means a lot, and it helps keep Hale free for everyone.
        </FsText>
        <View style={{ alignSelf: 'stretch', marginTop: space[4] }}>
          <Button title="Done" onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  if (!ready) {
    if (waited) return <UnavailableBody />;
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
        <FsText variant="caption" style={{ marginTop: space[3] }}>
          Loading
        </FsText>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.body}>
      <Intro />
      <View style={{ gap: space[2], marginTop: space[6] }}>
        {tiers.map((t) => (
          <TierRow
            key={t.sku}
            tier={t}
            busy={purchasing === t.sku}
            disabled={purchasing != null}
            animate={animate}
            onPress={() => {
              haptic.tap();
              buy(t.sku);
            }}
          />
        ))}
      </View>
      {error && (
        <FsText variant="caption" style={{ color: colors.danger, marginTop: space[4] }}>
          {error}
        </FsText>
      )}
      <FsText variant="caption" style={styles.fineprint}>
        Paid through the App Store, once. You can give one any time.
      </FsText>
    </ScrollView>
  );
}

function TierRow({
  tier,
  busy,
  disabled,
  animate,
  onPress,
}: {
  tier: TipTier;
  busy: boolean;
  disabled: boolean;
  animate: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [styles.tier, pressed && animate && { opacity: 0.85 }]}>
      <View style={styles.cups}>
        {Array.from({ length: tier.cups }).map((_, i) => (
          <Coffee key={i} color={colors.primary} size={18} />
        ))}
      </View>
      <FsText variant="cardTitle" style={{ flex: 1 }}>
        {tier.label}
      </FsText>
      {busy ? (
        <ActivityIndicator color={colors.primary} />
      ) : (
        <FsText variant="h2">
          {tier.price}
        </FsText>
      )}
    </Pressable>
  );
}

/** Store products never loaded (e.g. personal-team build / sandbox not yet configured). */
function UnavailableBody() {
  const router = useRouter();
  return (
    <View style={styles.center}>
      <Coffee color={colors.muted} size={72} strokeWidth={1.2} />
      <FsText variant="h1" style={{ marginTop: space[4] }}>The coffee shop is closed</FsText>
      <FsText variant="body" style={{ color: colors.muted, marginTop: space[2] }}>
        In-app purchases aren’t available on this device. Thanks for the thought!
      </FsText>
      <View style={{ alignSelf: 'stretch', marginTop: space[4] }}>
        <Button title="Close" variant="ghost" onPress={() => router.back()} />
      </View>
    </View>
  );
}

/** Reached on a platform/build without the native tip jar (Expo Go, etc.) — fall back to Ko-fi. */
function UnsupportedBody() {
  const router = useRouter();
  return (
    <View style={styles.center}>
      <Intro />
      <View style={{ alignSelf: 'stretch', marginTop: space[4], gap: space[2] }}>
        <Button
          title="Buy me a coffee"
          onPress={() => {
            useDonationStore.getState().markDonated();
            openSupport();
            router.back();
          }}
        />
        <Button title="Maybe later" variant="ghost" onPress={() => router.back()} />
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg, ...pageGlow() },
    center: { flex: 1, justifyContent: 'center', paddingHorizontal: PAGE_PADDING, paddingBottom: 60, width: '100%', maxWidth: 560, alignSelf: 'center' },
    body: { paddingHorizontal: PAGE_PADDING, paddingTop: space[6], paddingBottom: 60, width: '100%', maxWidth: 560, alignSelf: 'center' },
    tier: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space[3],
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      minHeight: 68,
      paddingHorizontal: 18,
    },
    cups: { flexDirection: 'row', gap: 2, width: 64 },
    fineprint: { color: colors.muted, marginTop: space[6] },
  })
);
