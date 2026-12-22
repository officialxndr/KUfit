import { Pressable, View } from 'react-native';
import { ExternalLink } from 'lucide-react-native';

import { FsText, SectionHeader } from '@/components/ui';
import { HEALTH_SOURCES } from '@/lib/healthSources';
import { openLink } from '@/lib/links';
import { colors, space } from '@/theme/tokens';

/** Every health number the app works out, in plain words, with a link to the study behind it. */
export function SourcesPage() {
  return (
    <View>
      <FsText variant="body" style={{ color: colors.muted }}>
        Hale’s health numbers are estimates to guide you, not medical advice. Check with a doctor before you make decisions about your health, or start a diet or training plan.
      </FsText>
      {HEALTH_SOURCES.map((g) => (
        <View key={g.title} style={{ marginTop: space[5] }}>
          <SectionHeader title={g.title} />
          {g.items.map((s, i) => (
            <View key={s.title} style={{ paddingVertical: space[3], borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
              <FsText variant="cardTitle">{s.title}</FsText>
              <FsText variant="body" style={{ color: colors.muted, marginTop: 2 }}>{s.how}</FsText>
              {s.papers.map((p) => (
                <Pressable key={p.url} onPress={() => openLink(p.url)} accessibilityRole="link" accessibilityLabel={p.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40 }}>
                  <FsText variant="body" style={{ color: colors.primary, flexShrink: 1 }}>{p.name}</FsText>
                  <ExternalLink color={colors.primary} size={15} />
                </Pressable>
              ))}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
