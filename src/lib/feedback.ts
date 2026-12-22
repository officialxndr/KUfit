import { Linking } from 'react-native';

import { feedbackRepo, type FeedbackType } from '@/lib/repositories/FeedbackRepo';
import { FEEDBACK_EMAIL, gatherDiagnostics, type Diagnostics } from '@/lib/diagnostics';

// Re-exported so existing imports from '@/lib/feedback' keep working.
export { FEEDBACK_EMAIL, gatherDiagnostics, type Diagnostics };

/**
 * Bump this whenever there's something new for testers to see. The What's-New sheet
 * shows once per version (tracked in `app_meta`). Keep the list short + tester-focused.
 */
export const WHATS_NEW_VERSION = '1.1.0-b15';
export const WHATS_NEW: { title: string; items: { title: string; text: string }[] } = {
  title: 'A new Hale',
  items: [
    { title: 'A whole new look', text: 'Darker, calmer, with one big number per screen. Sections are at the bottom now, and their pages are along the top.' },
    { title: 'See every exercise in 3D', text: 'Turn it, slow it down, and watch the working muscles light up. It works offline.' },
    { title: 'More to train with', text: '51 common machines and exercises were added.' },
    { title: 'Swap, warm up, load up', text: 'In a workout you can swap an exercise, get warm-up sets, and see which plates to put on the bar.' },
    { title: 'Weigh a recipe as you cook', text: 'Open a recipe and weigh each ingredient in any order. The ring turns green when you hit it, and leftovers are remembered.' },
    { title: 'How hard was it?', text: 'Rate a workout when you finish, then watch it stack up and compare with last time.' },
    { title: 'Measurements on a body', text: 'Slide the tape to your size, or press the button on a Renpho tape. Tap a spot to see how it changes.' },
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
