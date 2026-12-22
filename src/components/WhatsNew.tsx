import { useState } from 'react';
import { ScrollView } from 'react-native';
import { useRouter } from 'expo-router';

import { BottomSheet } from '@/components/BottomSheet';
import { FsText, Button, Row } from '@/components/ui';
import { getMeta, setMeta } from '@/lib/db';
import { WHATS_NEW, WHATS_NEW_VERSION } from '@/lib/feedback';
import { space } from '@/theme/tokens';

const SEEN_KEY = 'whatsNewSeen';

/**
 * "What's new" sheet: shows once per `WHATS_NEW_VERSION` (tracked in `app_meta`),
 * lists what changed and nudges feedback.
 * Mounted once at the app root (after onboarding).
 */
export function WhatsNew() {
  const router = useRouter();
  const [open, setOpen] = useState(() => getMeta(SEEN_KEY) !== WHATS_NEW_VERSION);

  const dismiss = () => { setMeta(SEEN_KEY, WHATS_NEW_VERSION); setOpen(false); };

  return (
    <BottomSheet visible={open} onClose={dismiss}>
      <FsText variant="display">{WHATS_NEW.title}</FsText>
      <ScrollView style={{ flexShrink: 1, marginVertical: space[3] }} showsVerticalScrollIndicator={false}>
        {WHATS_NEW.items.map((it, i) => <Row key={it.title} first={i === 0} title={it.title} sub={it.text} />)}
        <FsText variant="caption" style={{ marginTop: space[3] }}>
          Something off? On TestFlight, take a screenshot and send it straight to me.
        </FsText>
      </ScrollView>
      <Button title="Got it" onPress={dismiss} />
      <Button title="Send feedback" variant="ghost" onPress={() => { dismiss(); router.push({ pathname: '/feedback', params: { type: 'bug' } }); }} />
    </BottomSheet>
  );
}
