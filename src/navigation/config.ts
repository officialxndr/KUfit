/**
 * Navigation shell config. Two levels: the bottom bar (a side rail when unfolded) switches
 * sections, and the text tabs under the title switch views inside one. The "+" opens quick
 * actions for the section you are in (FAB_ACTIONS).
 */
import {
  House, UtensilsCrossed, Dumbbell, Settings, Flame, LayoutGrid, Activity, Ruler, Search, ScanLine,
  Repeat, Plus, Sparkles, Percent, type LucideIcon,
} from 'lucide-react-native';

export type SectionKey = 'dashboard' | 'food' | 'workout' | 'health' | 'settings';

export interface NavItem {
  key: string;
  label: string;
}

export interface Section {
  key: SectionKey;
  label: string;
  icon: LucideIcon;
}

/** Top-level sections. The bottom bar (or side rail) shows the first four; Settings opens from the avatar. */
export const SECTIONS: Section[] = [
  { key: 'dashboard', label: 'Today', icon: House },
  { key: 'food', label: 'Food', icon: UtensilsCrossed },
  { key: 'workout', label: 'Train', icon: Dumbbell },
  { key: 'health', label: 'Body', icon: Activity },
  { key: 'settings', label: 'Settings', icon: Settings },
];

export const MAIN_SECTIONS = SECTIONS.filter((s) => s.key !== 'settings');

/** Text tabs under the title, per section. The first one is the default. */
export const SECTION_TABS: Partial<Record<SectionKey, NavItem[]>> = {
  dashboard: [
    { key: 'overview', label: 'Today' },
    { key: 'reports', label: 'Stats' },
  ],
  food: [
    { key: 'today', label: 'Today' },
    { key: 'recipes', label: 'Recipes' },
    { key: 'search', label: 'Search' },
    { key: 'trends', label: 'Stats' },
  ],
  workout: [
    { key: 'library', label: 'Library' },
    { key: 'history', label: 'History' },
    { key: 'exercises', label: 'Exercises' },
    { key: 'stats', label: 'Stats' },
  ],
  health: [
    { key: 'weight', label: 'Weight' },
    { key: 'body', label: 'Body' },
    { key: 'measure', label: 'Measure' },
    { key: 'trends', label: 'Stats' },
  ],
};

export interface FabAction {
  key: string;
  label: string;
  icon: LucideIcon;
}

/** Quick actions for the center FAB, per section. Settings has no FAB. */
export const FAB_ACTIONS: Partial<Record<SectionKey, FabAction[]>> = {
  dashboard: [
    { key: 'log-food', label: 'Log food', icon: UtensilsCrossed },
    { key: 'log-weight', label: 'Log weight', icon: Activity },
    { key: 'start-workout', label: 'Start workout', icon: Dumbbell },
  ],
  food: [
    { key: 'search-food', label: 'Search food', icon: Search },
    { key: 'scan-barcode', label: 'Scan barcode', icon: ScanLine },
    { key: 'estimate-meal', label: 'Estimate a meal (AI)', icon: Sparkles },
    { key: 'quick-add', label: 'Quick add calories', icon: Flame },
  ],
  workout: [
    { key: 'start-routine', label: 'Start routine', icon: Repeat },
    { key: 'start-empty', label: 'Empty workout', icon: Plus },
    { key: 'start-template', label: 'From template', icon: LayoutGrid },
  ],
  health: [
    { key: 'log-weight', label: 'Log weight', icon: Activity },
    { key: 'log-measurement', label: 'Log measurement', icon: Ruler },
    { key: 'log-skinfold', label: 'Log calipers', icon: Percent },
    { key: 'proportions', label: 'Ideal proportions', icon: Sparkles },
  ],
};

export const tabsFor = (section: SectionKey): NavItem[] => SECTION_TABS[section] ?? [];
