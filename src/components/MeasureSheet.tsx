import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { BodyZoom } from '@/components/BodyFigure';
import { BottomSheet } from '@/components/BottomSheet';
import { TapeRuler } from '@/components/TapeRuler';
import { Button, FsText } from '@/components/ui';
import { Text, TextInput } from '@/components/ui/Text';
import { shortDate, todayLocal } from '@/lib/date';
import { haptic } from '@/lib/haptics';
import { siteLabel, SITES, type SiteKey } from '@/lib/measureSites';
import { healthRepo } from '@/lib/repositories/HealthRepo';
import { useMotion } from '@/lib/useMotion';
import { type } from '@/theme/text';
import { colors, space, themedStyles } from '@/theme/tokens';

/** Where the tape opens for a spot that has never been measured. */
const START_CM: Record<SiteKey, number> = {
  neck: 38, shoulders: 112, chest: 97, leftArm: 32, rightArm: 32, waist: 86, hips: 99, leftThigh: 55, rightThigh: 55, leftCalf: 37, rightCalf: 37,
};

/**
 * Measuring one spot by hand: slide the tape to the size, or tap the number and type it. Saving
 * pulls the tape snug around the body and offers the next spot.
 */
export function MeasureSheet({ site, readings, imperial, next, onSaved, onNext, onClose }: {
  /** The spot being measured; null keeps the sheet closed. */
  site: SiteKey | null;
  /** Every reading of this spot, newest first. */
  readings: { date: string; cm: number }[];
  imperial: boolean;
  /** The spot to offer after this one. */
  next: SiteKey | null;
  onSaved: () => void;
  onNext: (site: SiteKey) => void;
  onClose: () => void;
}) {
  const kept = useRef<SiteKey | null>(null);
  if (site) kept.current = site;
  const shown = site ?? kept.current;
  return (
    <BottomSheet visible={!!site} onClose={onClose}>
      {shown && <Measure key={shown} site={shown} readings={readings} imperial={imperial} next={next} onSaved={onSaved} onNext={onNext} onClose={onClose} />}
    </BottomSheet>
  );
}

function Measure({ site, readings, imperial, next, onSaved, onNext, onClose }: Omit<Parameters<typeof MeasureSheet>[0], 'site'> & { site: SiteKey }) {
  const { animate } = useMotion();
  const toDisp = (cm: number) => Math.round((imperial ? cm / 2.54 : cm) * 10) / 10;
  const unit = imperial ? 'in' : 'cm';
  // Read once: saving changes the list, and the comparison is with the time before.
  const [before] = useState(() => readings.find((r) => r.date !== todayLocal()) ?? null);
  const [value, setValue] = useState(() => toDisp(readings[0]?.cm ?? START_CM[site]));
  const [text, setText] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [snug, setSnug] = useState(false);
  const min = imperial ? 3 : 8, max = imperial ? 90 : 230;
  const typed = text == null ? value : Number(text.trim().replace(',', '.'));
  const ok = typed >= min && typed <= max;

  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => { setSnug(true); haptic.success(); }, animate ? 420 : 0);
    return () => clearTimeout(t);
  }, [saved, animate]);

  const save = () => {
    if (!ok || saved) return;
    setValue(typed);
    healthRepo.upsertMeasurementSite(todayLocal(), site, imperial ? typed * 2.54 : typed);
    onSaved();
    setSaved(true);
  };

  if (saved) {
    const d = before ? Math.round((value - toDisp(before.cm)) * 10) / 10 : null;
    return (
      <Animated.View entering={animate ? FadeIn.duration(180) : undefined}>
        <FsText variant="h2">{siteLabel(site)}</FsText>
        <Text style={[type.display, { fontSize: 64, lineHeight: 72 }, snug && { color: colors.primary }]}>
          {value.toFixed(1)}<Text style={[type.h2, { color: colors.muted }]}> {unit}</Text>
        </Text>
        <FsText variant="caption">
          {d == null ? 'Saved. Your first one for this spot.' : d === 0 ? `Saved. Same as ${shortDate(before!.date)}.` : `Saved. ${Math.abs(d).toFixed(1)} ${unit} ${d > 0 ? 'more' : 'less'} than ${shortDate(before!.date)}.`}
        </FsText>
        <BodyZoom site={site} height={230} tape={{ loose: snug ? 0 : 1, cm: imperial ? value * 2.54 : value }} />
        <View style={styles.buttons}>
          <Button title="Done" variant={next ? 'soft' : 'primary'} onPress={onClose} style={{ flex: 1 }} />
          {next && <Button title={`Next: ${siteLabel(next)}`} onPress={() => onNext(next)} style={{ flex: 1.6 }} />}
        </View>
      </Animated.View>
    );
  }
  return (
    <View>
      <FsText variant="h2">{siteLabel(site)}</FsText>
      <FsText variant="caption">{SITES.find((s) => s.key === site)!.hint}</FsText>
      <View style={styles.number}>
        <View>
          {/* An unseen copy sets the width, so the unit sits right beside the number. */}
          <Text aria-hidden numberOfLines={1} style={[styles.big, { opacity: 0, minWidth: 60 }]}>{text ?? value.toFixed(1)}</Text>
          <TextInput
            value={text ?? value.toFixed(1)}
            onChangeText={(t) => {
              setText(t);
              const n = Number(t.trim().replace(',', '.'));
              if (n >= min && n <= max) setValue(Math.round(n * 10) / 10);
            }}
            onBlur={() => { if (ok) setText(null); }}
            keyboardType="decimal-pad"
            selectTextOnFocus
            maxLength={5}
            accessibilityLabel={`${siteLabel(site)} in ${imperial ? 'inches' : 'centimeters'}`}
            style={[styles.big, StyleSheet.absoluteFill]}
          />
        </View>
        <Text style={[type.h2, { color: colors.muted, marginBottom: 12 }]}> {unit}</Text>
      </View>
      <View style={{ marginHorizontal: -space[5] }}>
        <TapeRuler value={value} min={min} max={max} last={before ? toDisp(before.cm) : null} unitWidth={imperial ? 90 : 60} onChange={(n) => { setText(null); setValue(n); }} />
      </View>
      <FsText variant="caption" style={{ textAlign: 'center', marginTop: 2 }}>
        {ok ? 'Slide the tape, or tap the number to type it' : `That should be between ${min} and ${max} ${unit}`}
      </FsText>
      <Button title="Save" onPress={save} disabled={!ok} style={{ marginTop: space[4] }} />
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  number: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', marginVertical: space[2] },
  big: { fontSize: 72, lineHeight: 84, height: 84, letterSpacing: -2, color: colors.text, paddingVertical: 0, paddingHorizontal: 0 },
  buttons: { flexDirection: 'row', gap: space[2], marginTop: space[3] },
}));
