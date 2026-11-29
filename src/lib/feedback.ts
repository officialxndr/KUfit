import { Linking } from 'react-native';

import { feedbackRepo, type FeedbackType } from '@/lib/repositories/FeedbackRepo';
import { FEEDBACK_EMAIL, gatherDiagnostics, type Diagnostics } from '@/lib/diagnostics';

// Re-exported so existing imports from '@/lib/feedback' keep working.
export { FEEDBACK_EMAIL, gatherDiagnostics, type Diagnostics };

/**
 * Bump this whenever there's something new for testers to see. The What's-New sheet
 * shows once per version (tracked in `app_meta`). Keep the list short + tester-focused.
 */
export const WHATS_NEW_VERSION = '1.0.0-b20';
export const WHATS_NEW = {
  title: "What's new to test",
  items: [
    'Log basic ingredients by the spoon or cup: butter, oil, flour, sugar, honey, peanut butter, rice, oats, milk and ~80 more now offer tbsp / tsp / cup (and milk-type liquids offer grams). The sheet shows the estimate it uses, e.g. "1 tbsp ≈ 14.2 g".',
    'Packaged foods whose label lists a spoon or cup serving now get the other spoon sizes too.',
    'Fixed the big blank space above the title on Add Food and other pop-up screens.',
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
