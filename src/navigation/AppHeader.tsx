import { useMemo, useState } from 'react';
import { View, Pressable, StyleSheet, Image, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Flame, UserRound, ChevronLeft, type LucideIcon } from 'lucide-react-native';

import { SlidingHighlight } from '@/components/anim/SlidingHighlight';
import { FsText, IconButton } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { useSettingsStore } from '@/stores/settingsStore';
import { useNavStore } from '@/stores/navStore';
import { resolveAvatarUri } from '@/lib/avatar';
import { haptic } from '@/lib/haptics';
import { MAX_CONTENT, useLayout } from '@/lib/useLayout';
import { type } from '@/theme/text';
import { colors, radius, PAGE_PADDING, themedStyles, veil } from '@/theme/tokens';
import { SECTIONS, tabsFor, type SectionKey } from './config';

/**
 * Section title, then its tabs as plain words. On Today the title is the date. The avatar opens
 * Settings; in Settings a back arrow returns to the section you came from.
 */
export function AppHeader({
  section, activeTab, onTab, onOpenProfile, onBack, rightAction,
}: {
  section: SectionKey;
  activeTab: string;
  onTab: (key: string) => void;
  onOpenProfile: () => void;
  onBack: () => void;
  rightAction?: { icon: LucideIcon; onPress: () => void; label: string };
}) {
  const insets = useSafeAreaInsets();
  const { tiny } = useLayout();
  const storedAvatar = useSettingsStore((s) => s.profile.avatarUri);
  const avatarUri = useMemo(() => resolveAvatarUri(storedAvatar), [storedAvatar]);
  const streak = useNavStore((s) => s.streak);
  const tabs = tabsFor(section);
  const [spots, setSpots] = useState<Record<string, { from: number; size: number }>>({});
  const title = section === 'dashboard'
    ? new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
    : SECTIONS.find((s) => s.key === section)?.label ?? '';

  return (
    <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
      <View style={styles.row}>
        {section === 'settings' && (
          <Pressable onPress={onBack} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back" style={{ marginLeft: -6, marginRight: 4 }}>
            <ChevronLeft color={colors.text} size={26} />
          </Pressable>
        )}
        <FsText variant="h1" numberOfLines={1} style={{ flex: 1 }}>{title}</FsText>
        {section === 'dashboard' && streak > 1 && (
          <View style={styles.pill} accessibilityLabel={`${streak} day streak`}>
            <Flame color={colors.text} size={15} />
            <Text style={[type.caption, { color: colors.text, fontWeight: '600' }]}>{tiny ? streak : `${streak} days`}</Text>
          </View>
        )}
        {rightAction && <IconButton icon={rightAction.icon} onPress={rightAction.onPress} label={rightAction.label} size={38} />}
        {section !== 'settings' && (avatarUri ? (
          <Pressable onPress={onOpenProfile} hitSlop={8} accessibilityRole="button" accessibilityLabel="Settings and profile">
            <Image source={{ uri: avatarUri }} style={styles.avatar} />
          </Pressable>
        ) : (
          <IconButton icon={UserRound} onPress={onOpenProfile} label="Settings and profile" size={38} />
        ))}
      </View>
      {tabs.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabScroll} contentContainerStyle={styles.tabs}>
          <SlidingHighlight key={section} at={spots[`${section}:${activeTab}`] ?? null} style={styles.under} />
          {tabs.map((t) => {
            const on = t.key === activeTab;
            return (
              <Pressable
                key={t.key}
                onLayout={(e) => { const { x, width } = e.nativeEvent.layout; setSpots((s) => ({ ...s, [`${section}:${t.key}`]: { from: x, size: width } })); }}
                onPress={() => { haptic.tap(); onTab(t.key); }}
                hitSlop={{ top: 6, bottom: 8, left: 4, right: 4 }}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={styles.tab}
              >
                <Text style={[type.body, { fontSize: 16, color: on ? colors.text : colors.muted, fontWeight: on ? '600' : '400' }]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  header: { paddingHorizontal: PAGE_PADDING, paddingBottom: 6, width: '100%', maxWidth: MAX_CONTENT, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 13, borderRadius: radius.full, backgroundColor: veil() },
  avatar: { width: 38, height: 38, borderRadius: radius.full, backgroundColor: colors.surfaceHigh },
  tabScroll: { flexGrow: 0, marginHorizontal: -PAGE_PADDING, marginTop: 4 },
  tabs: { gap: 22, paddingHorizontal: PAGE_PADDING },
  tab: { minHeight: 34, justifyContent: 'center' },
  under: { bottom: 0, height: 3, borderRadius: 2, backgroundColor: colors.primary },
}));
