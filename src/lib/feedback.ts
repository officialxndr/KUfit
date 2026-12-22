import { Linking } from 'react-native';

import { feedbackRepo, type FeedbackType } from '@/lib/repositories/FeedbackRepo';
import { FEEDBACK_EMAIL, gatherDiagnostics, type Diagnostics } from '@/lib/diagnostics';

// Re-exported so existing imports from '@/lib/feedback' keep working.
export { FEEDBACK_EMAIL, gatherDiagnostics, type Diagnostics };

/**
 * Bump this whenever there's something new for testers to see. The What's-New sheet
 * shows once per version (tracked in `app_meta`). Keep the list short + tester-focused.
 */
export const WHATS_NEW_VERSION = '1.1.0-b17';
export const WHATS_NEW: { title: string; items: { title: string; text: string }[] } = {
  title: "What's new in this build",
  items: [
    { title: 'Make your own food faster', text: 'Tap the plus beside the barcode scanner when a food is missing. It starts with the name you searched for.' },
    { title: 'Weigh a recipe as you cook', text: 'Open a recipe and weigh each ingredient in any order. The ring turns green when you hit it, and leftovers are remembered.' },
    { title: 'How hard was it?', text: 'Rate a workout when you finish, then watch it stack up and compare with last time.' },
    { title: 'Measurements on a body', text: 'Slide the tape to your size, or press the button on a Renpho tape.' },
    { title: 'Labels with Apple Intelligence', text: 'On an iPhone 15 Pro or newer with iOS 26, scan a nutrition label with nothing to download. Turn it on in Settings under AI.' },
    { title: 'Fixes and new animations', text: 'The plus menu no longer runs off the screen. You can turn animations off in Settings under Look and feel.' },
  ],
};

function diagnosticsText(d: Diagnostics): string {
  return [
    `App: ${d.app} ${d.version ?? '?'} (${d.variant})`,
    `Device: ${d.device ?? 'unknown'} — ${d.platform} ${d.osVersion}`,
  ].join('\n');
}

/**
 * Save the report locally, then open the user's mail app with everything pre-filled.
 * Nothing is sent automatically — the user reviews and taps send (fits the no-server,
 * private design). Returns false if no mail app could be opened.
 */
export async function submitFeedback(input: {
  type: FeedbackType;
  title: string;
  body: string;
  steps?: string;
}): Promise<boolean> {
  const diag = gatherDiagnostics();
  const id = feedbackRepo.create({
    type: input.type,
    title: input.title,
    body: input.body || null,
    steps: input.steps || null,
    diagnostics: JSON.stringify(diag),
  });

  const label = input.type === 'bug' ? 'Bug' : 'Feature';
  const subject = `[Hale ${label}] ${input.title.trim()}`;
  const body = [
    input.body || '',
    input.type === 'bug' && input.steps ? `\nSteps to reproduce:\n${input.steps}` : '',
    `\n\n— — —\n${diagnosticsText(diag)}`,
  ].join('\n');
  const url = `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  try {
    await Linking.openURL(url);
    feedbackRepo.markSent(id);
    return true;
  } catch {
    return false;
  }
}
