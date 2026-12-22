import { View } from 'react-native';
import { ExternalLink } from 'lucide-react-native';

import { FsText, Row } from '@/components/ui';
import { openLink, PRIVACY_URL } from '@/lib/links';
import { colors, space } from '@/theme/tokens';

// Attribution is required by these licenses. Keep every line.
const CREDITS = [
  { name: 'ExerciseDB by AscendAPI', what: 'Exercise data', url: 'https://ascendapi.com' },
  { name: 'Open Food Facts', what: 'Food and barcode data, under the Open Database License (ODbL)', url: 'https://world.openfoodfacts.org' },
  { name: 'MakeHuman', what: 'The body and hair behind the 3D trainer (CC0)', url: 'http://www.makehumancommunity.org' },
  { name: 'Gemma by Google', what: 'The AI model that reads labels on your phone', url: 'https://ai.google.dev/gemma' },
  { name: 'llama.cpp', what: 'Runs that model, through llama.rn', url: 'https://github.com/ggml-org/llama.cpp' },
];

export function AboutPage() {
  return (
    <View>
      <FsText variant="display">Free, private, no ads</FsText>
      <FsText variant="body" style={{ color: colors.muted, marginTop: space[2], marginBottom: space[5] }}>
        Hale has no account and no tracking. Its numbers are estimates to guide you, not medical advice. It stands on the work of these projects.
      </FsText>
      {CREDITS.map((c, i) => (
        <Row key={c.url} first={i === 0} title={c.name} sub={c.what} right={<ExternalLink color={colors.muted} size={17} />} onPress={() => openLink(c.url)} />
      ))}
      <Row title="Privacy policy" sub="What stays on your phone, and what can leave it" right={<ExternalLink color={colors.muted} size={17} />} onPress={() => openLink(PRIVACY_URL)} />
    </View>
  );
}
