import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Check, Plus } from 'lucide-react-native';

import { ColorPickerSheet } from '@/components/ColorPickerSheet';
import { Button, FsText, SectionHeader } from '@/components/ui';
import { SwitchRow } from '@/components/ui/form';
import { applyAccentIcon, iconMatchesAccent } from '@/lib/appIcon';
import { useSettingsStore } from '@/stores/settingsStore';
import { useThemeStore } from '@/stores/themeStore';
import { ACCENT_PRESETS, colors, hueBar, radius, readableOn, space, SURFACE_PRESETS, themedStyles } from '@/theme/tokens';

export function LookPage() {
  const profile = useSettingsStore((s) => s.profile);
  const setProfile = useSettingsStore((s) => s.setProfile);
  const { preset, accent, setPreset, setAccent } = useThemeStore();
  const isCustom = !ACCENT_PRESETS.some((a) => a.key === accent);
  const [picking, setPicking] = useState(false);
  const [, bump] = useState(0); // the icon button's label depends on native state
  const iconMatches = iconMatchesAccent(accent);

  return (
    <View style={{ gap: space[6] }}>
      <View style={styles.themes}>
        {Object.values(SURFACE_PRESETS).map((p) => {
          const on = preset === p.key;
          return (
            <Pressable key={p.key} onPress={() => setPreset(p.key)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={p.label}
              style={[styles.theme, { backgroundColor: p.surface.bg, borderColor: on ? colors.primary : colors.border }]}>
              {/* A tiny screen in that theme. */}
              <FsText style={{ fontSize: 26, lineHeight: 32, fontWeight: '300', color: p.surface.text }}>Aa</FsText>
              <View style={{ flexDirection: 'row', gap: 4 }}>
                <View style={[styles.bit, { backgroundColor: colors.primary, flex: 2 }]} />
                <View style={[styles.bit, { backgroundColor: p.surface.surfaceHigh, flex: 1 }]} />
              </View>
              <FsText variant="caption" style={{ color: p.surface.text, marginTop: 6 }}>{p.label}</FsText>
            </Pressable>
          );
        })}
      </View>

      <View>
        <SectionHeader title="Color" />
        <View style={styles.dots}>
          {ACCENT_PRESETS.map((a) => (
            <Pressable key={a.key} onPress={() => setAccent(a.key)} accessibilityRole="radio" accessibilityState={{ checked: accent === a.key }} accessibilityLabel={a.label} style={[styles.dot, { backgroundColor: a.hex }]}>
              {accent === a.key && <Check color="#fff" size={20} strokeWidth={3} />}
            </Pressable>
          ))}
          <Pressable onPress={() => setPicking(true)} accessibilityRole="radio" accessibilityState={{ checked: isCustom }} accessibilityLabel="Your own color" style={[styles.dot, { backgroundColor: colors.surface }, hueBar(135)]}>
            <View style={[styles.own, { backgroundColor: isCustom ? colors.primary : colors.bg }]}>
              {isCustom ? <Check color={readableOn(colors.primary)} size={16} strokeWidth={3} /> : <Plus color={colors.text} size={16} />}
            </View>
          </Pressable>
        </View>
        <ColorPickerSheet
          visible={picking}
          start={colors.primary}
          onClose={() => setPicking(false)}
          // A new color repaints the whole page, so let the sheet slide away first.
          onPick={(hex) => { setPicking(false); setTimeout(() => setAccent(hex), 230); }}
        />
        {Platform.OS === 'ios' && (
          <Button
            variant="soft"
            title={iconMatches ? 'App icon matches' : 'Match the app icon'}
            disabled={iconMatches}
            onPress={() => { applyAccentIcon(accent); bump((n) => n + 1); }}
            style={{ marginTop: space[3] }}
          />
        )}
      </View>

      <View>
        <SectionHeader title="Motion" />
        <SwitchRow first title="Animations" sub="Also follows your phone’s reduce motion setting" value={profile.animationsEnabled} onValueChange={(v) => setProfile({ animationsEnabled: v })} />
        <SwitchRow title="Confetti" sub="For personal bests and reaching your goal weight" value={profile.confettiEnabled} onValueChange={(v) => setProfile({ confettiEnabled: v })} />
      </View>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  themes: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  theme: { flexGrow: 1, flexBasis: '45%', maxWidth: 240, borderRadius: radius.lg, borderWidth: 2, padding: space[4], gap: space[2] },
  bit: { height: 10, borderRadius: 5 },
  dots: { flexDirection: 'row', gap: 7 },
  dot: { flex: 1, maxWidth: 42, aspectRatio: 1, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  own: { position: 'absolute', top: 6, left: 6, right: 6, bottom: 6, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
}));
