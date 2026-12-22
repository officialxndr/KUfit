import type { ComponentType } from 'react';

import { AI_ENABLED } from '@/lib/aiConfig';
import { healthPlatformLabel } from '@/lib/health';
import { AboutPage } from './AboutPage';
import { AiPage } from './AiPage';
import { BodyFatPage } from './BodyFatPage';
import { DataPage } from './DataPage';
import { DevPage } from './DevPage';
import { HealthPage } from './HealthPage';
import { LookPage } from './LookPage';
import { ServerPage } from './ServerPage';
import { SourcesPage } from './SourcesPage';
import { WaterPage } from './WaterPage';
import { WorkoutsPage } from './WorkoutsPage';
import { YouPage } from './YouPage';

/** Every settings page, by the key used in `/settings/[page]`. */
export const SETTINGS_PAGES: Record<string, { title: string; Page: ComponentType }> = {
  you: { title: 'You', Page: YouPage },
  look: { title: 'Look and feel', Page: LookPage },
  workouts: { title: 'During a workout', Page: WorkoutsPage },
  water: { title: 'Water', Page: WaterPage },
  bodyfat: { title: 'Body fat', Page: BodyFatPage },
  health: { title: healthPlatformLabel, Page: HealthPage },
  ...(AI_ENABLED ? { ai: { title: 'AI', Page: AiPage } } : {}),
  data: { title: 'Your data', Page: DataPage },
  server: { title: 'Home server', Page: ServerPage },
  sources: { title: 'About these numbers', Page: SourcesPage },
  about: { title: 'About and credits', Page: AboutPage },
  ...(__DEV__ ? { dev: { title: 'Developer', Page: DevPage } } : {}),
};
