import { useMemo, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronDown } from 'lucide-react-native';

import { SearchField } from '@/components/mono';
import { FsText } from '@/components/ui';
import { FormPage } from '@/components/ui/form';
import { GUIDE, type GuideEntry } from '@/lib/guideContent';
import { colors, space, themedStyles } from '@/theme/tokens';

const haystack = (e: GuideEntry, label: string) =>
  `${e.title} ${e.body} ${e.keywords ?? ''} ${(e.tips ?? []).join(' ')} ${label}`.toLowerCase();

/**
 * Searchable feature reference (Settings → Feature guide). Hand-written docs from `guideContent.ts`,
 * grouped by app area. Each topic opens on tap; a search opens everything it finds.
 */
export default function GuideScreen() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const query = q.trim().toLowerCase();

  const sections = useMemo(
    () => GUIDE
      .map((s) => ({ ...s, entries: query ? s.entries.filter((e) => haystack(e, s.label).includes(query)) : s.entries }))
      .filter((s) => s.entries.length > 0),
    [query]
  );

  return (
    <FormPage title="How it works" onClose={() => router.back()}>
      <SearchField value={q} onChangeText={setQ} placeholder="Search the guide" />
      {sections.length === 0 && <FsText variant="body" style={{ marginTop: space[4] }}>Nothing about “{q}” here.</FsText>}
      {sections.map((s) => (
        <View key={s.key} style={{ marginTop: space[6] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
            <s.icon color={colors.primary} size={20} strokeWidth={1.8} />
            <FsText variant="h1">{s.label}</FsText>
          </View>
          {!query && <FsText variant="caption" style={{ marginTop: 2 }}>{s.intro}</FsText>}
          <View style={{ marginTop: space[2] }}>
            {s.entries.map((e, i) => {
              const id = `${s.key}-${e.title}`;
              const on = !!query || open === id;
              return (
                <Pressable
                  key={id}
                  onPress={() => setOpen(on ? null : id)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: on }}
                  style={[styles.entry, i > 0 && styles.line]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
                    <FsText variant={on ? 'bodyMedium' : 'body'} style={{ flex: 1 }}>{e.title}</FsText>
                    {!query && <ChevronDown color={colors.muted} size={18} style={on ? { transform: [{ rotate: '180deg' }] } : undefined} />}
                  </View>
                  {on && (
                    <>
                      <FsText variant="body" style={{ color: colors.muted, marginTop: 6 }}>{e.body}</FsText>
                      {e.tips?.map((t) => <FsText key={t} variant="body" style={{ color: colors.muted, marginTop: 8 }}>{t}</FsText>)}
                    </>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </FormPage>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  entry: { paddingVertical: 13, minHeight: 48, justifyContent: 'center' },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
}));
