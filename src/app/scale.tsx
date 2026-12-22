import { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronDown } from 'lucide-react-native';

import { Hero } from '@/components/mono';
import { Button, FsText, Row, SectionHeader } from '@/components/ui';
import { FormPage } from '@/components/ui/form';
import { useScale } from '@/lib/scales/useScale';
import { SUPPORTED_SCALE_MODELS } from '@/lib/scales/registry';
import { colors, radius, space, themedStyles } from '@/theme/tokens';

/**
 * Settings → Bluetooth scale: connect + live readout + tare, plus a raw-packet inspector
 * to confirm a scale's BLE frame layout on first connect (the protocol-confirmation tool).
 */
export default function ScaleScreen() {
  const router = useRouter();
  const [sim, setSim] = useState(false);
  const [raw, setRaw] = useState(false);
  const scale = useScale({ simulate: sim });

  useEffect(() => {
    scale.start();
    return () => scale.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim]);

  const live = scale.reading;
  const status = scale.status === 'connected' ? scale.deviceName ?? 'Connected' : scale.status === 'error' ? 'Not connected' : 'Searching';

  return (
    <FormPage title="Kitchen scale" onClose={() => router.back()}>
      <Hero
        value={live ? live.grams.toFixed(live.grams % 1 ? 1 : 0) : '–'}
        suffix="g"
        caption={live ? (live.stable ? 'steady' : 'settling') : scale.status === 'connected' ? 'Put something on it' : 'Switch the scale on nearby'}
      />
      <FsText variant="caption" style={{ marginTop: -space[2], marginBottom: space[3] }}>{status}</FsText>
      {scale.status === 'error' && !!scale.error && <FsText variant="caption" style={{ marginBottom: space[3] }}>{scale.error}</FsText>}
      <View style={{ flexDirection: 'row', gap: space[2] }}>
        <Button title="Set to zero" onPress={scale.tare} disabled={scale.status !== 'connected'} style={{ flex: 1 }} />
        <Button title={sim ? 'Stop demo' : 'Try a demo'} variant="soft" onPress={() => setSim((s) => !s)} style={{ flex: 1 }} />
      </View>

      <View style={{ marginTop: space[6] }}>
        <SectionHeader title="Works with" />
        {SUPPORTED_SCALE_MODELS.map((m, i) => <Row key={m} first={i === 0} title={m} />)}
        <FsText variant="caption" style={{ marginTop: space[2] }}>It connects by itself while you weigh food. More scales are added over time.</FsText>
      </View>

      <View style={{ marginTop: space[5] }}>
        <Row title="Scale data" sub="For getting a new scale to work" onPress={() => setRaw((v) => !v)} right={<ChevronDown color={colors.muted} size={18} style={raw ? { transform: [{ rotate: '180deg' }] } : undefined} />} />
        {raw && (
          <View style={styles.raw}>
            <FsText variant="caption" style={{ color: colors.text }}>{scale.lastRawHex ?? 'Nothing received yet'}</FsText>
            {live && (
              <FsText variant="caption" style={{ marginTop: space[2] }}>
                {live.grams} g, {live.stable ? 'stable' : 'live'}{live.raw != null ? `, raw ${live.raw}` : ''}{live.displayUnit ? `, shows ${live.displayUnit}` : ''}
              </FsText>
            )}
          </View>
        )}
      </View>
    </FormPage>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  raw: { backgroundColor: colors.surface, borderRadius: radius.md, padding: space[4] },
}));
