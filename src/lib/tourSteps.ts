import type { SectionKey } from '@/navigation/config';

/**
 * The guided feature tour, grouped into **pages** (one per app area). Each step's
 * `section`/`subTab` is what the `FeatureTour` overlay navigates to (via
 * `navStore.setSection`) so the real screen shows behind the explainer card; `scroll`
 * (a y offset, default 0) reveals lower content. Keep copy short.
 *
 * Steps flagged `advanced` only appear in the **Advanced** tour (and that page's own
 * replay). The **Basic** tour is every non-advanced step — the essentials. On replay a
 * user can pick a single page, which plays that page's full set. Resolve a run with
 * `tourStepsFor(tier, pageKey?)`.
 */
export interface TourStep {
  section: SectionKey;
  subTab?: string;
  scroll?: number;
  title: string;
  body: string;
  /** Shown only in the Advanced tour (and in this page's own replay). */
  advanced?: boolean;
}

export interface TourPage {
  key: string;
  label: string;
  steps: TourStep[];
}

/** A step flattened out of its page, tagged with the page label for the progress UI. */
export type ResolvedTourStep = TourStep & { page: string };

export type TourTier = 'basic' | 'advanced';

export const TOUR_PAGES: TourPage[] = [
  {
    key: 'welcome', label: 'Getting around',
    steps: [
      { section: 'dashboard', subTab: 'overview', title: 'This is Today', body: 'What’s left to eat, your meals, and what to train next. Each meal is a block that grows with its calories.' },
      { section: 'dashboard', subTab: 'overview', title: 'Four places', body: 'Today, Food, Train and Body live at the bottom. The words under the title switch between each one’s pages.' },
      { section: 'dashboard', subTab: 'overview', title: 'The plus button', body: 'The quickest way to log food, weigh in or start a workout, wherever you are.' },
    ],
  },
  {
    key: 'dashboard', label: 'Today',
    steps: [
      { section: 'dashboard', subTab: 'overview', title: 'Set your goals', body: 'The target at the top holds everything you’re aiming for: weight, calories, macros and workouts a week.', advanced: true },
      { section: 'dashboard', subTab: 'reports', title: 'The bigger picture', body: 'Stats puts food, training and weight side by side for any week, month or year.', advanced: true },
    ],
  },
  {
    key: 'food', label: 'Food',
    steps: [
      { section: 'food', subTab: 'today', title: 'Log a meal', body: 'Tap a meal to add to it by search or barcode. Swipe a food left to remove it.' },
      { section: 'food', subTab: 'today', title: 'Let the camera do it', body: 'Making a new food? Take a photo of the label and the numbers fill in. With AI switched on, it can guess a whole plate.', advanced: true },
      { section: 'food', subTab: 'recipes', title: 'Cook once, log in a tap', body: 'Put a recipe together, then log a serving whenever you eat it. Whole meals can be saved the same way.', advanced: true },
      { section: 'food', subTab: 'search', title: 'Your regulars', body: 'Star the foods you eat often and they stay at hand.', advanced: true },
      { section: 'food', subTab: 'trends', title: 'How it’s going', body: 'Calories and macros over time, plus any nutrient you want to watch.', advanced: true },
    ],
  },
  {
    key: 'workout', label: 'Train',
    steps: [
      { section: 'workout', subTab: 'library', title: 'Pick a workout', body: 'Start one of yours, take a ready-made one, or begin with an empty page. Last time’s numbers are waiting, and rest starts by itself.' },
      { section: 'workout', subTab: 'exercises', title: 'See how it’s done', body: 'Every exercise has a 3D demo you can turn around, with the muscles it works lit up.' },
      { section: 'workout', subTab: 'history', title: 'What you’ve done', body: 'Every workout ends up here. New personal bests are marked for you.', advanced: true },
      { section: 'workout', subTab: 'stats', title: 'Is it adding up?', body: 'Weight lifted, sets per muscle and records, over any stretch of time.', advanced: true },
    ],
  },
  {
    key: 'health', label: 'Body',
    steps: [
      { section: 'health', subTab: 'weight', title: 'Weigh in', body: 'The thick line is your real trend, without the daily ups and downs. The dotted part is where you’re heading.' },
      { section: 'health', subTab: 'measure', title: 'Get the tape out', body: 'Tap a ring on the figure to log that spot. A Renpho Bluetooth tape fills it in for you.' },
      { section: 'health', subTab: 'body', title: 'What you’re made of', body: 'Body fat, muscle and more, from a DEXA scan, calipers or just a tape measure.', advanced: true },
      { section: 'health', subTab: 'trends', title: 'Slow changes', body: 'Weight, body fat and every measurement over months.', advanced: true },
    ],
  },
  {
    key: 'settings', label: 'Settings',
    steps: [
      { section: 'settings', title: 'Make it yours', body: 'Your photo at the top opens Settings: colors, units, reminders, and this tour again.' },
      { section: 'settings', title: 'Keep a backup', body: 'Everything lives on this phone. Save a backup file now and then, under Your data.', advanced: true },
    ],
  },
];

/**
 * Flatten the pages into the ordered step list for a run. `tier` decides whether
 * advanced steps are included; an optional `pageKey` narrows to one page (its full set,
 * used by the per-page replay). Each step is tagged with its page label for the overlay.
 */
export function tourStepsFor(tier: TourTier, pageKey?: string): ResolvedTourStep[] {
  return TOUR_PAGES
    .filter((p) => !pageKey || p.key === pageKey)
    .flatMap((p) => p.steps.map((s) => ({ ...s, page: p.label })))
    .filter((s) => tier === 'advanced' || !s.advanced);
}

/** Step counts for the menu labels. */
export const BASIC_STEP_COUNT = tourStepsFor('basic').length;
export const ADVANCED_STEP_COUNT = tourStepsFor('advanced').length;
