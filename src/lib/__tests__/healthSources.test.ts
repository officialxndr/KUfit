import { describe, expect, it } from '@jest/globals';

import { HEALTH_SOURCES } from '../healthSources';

const items = HEALTH_SOURCES.flatMap((g) => g.items);

describe('health sources', () => {
  it('links only to secure pages, and none twice', () => {
    const urls = items.flatMap((s) => s.papers.map((p) => p.url));
    expect(urls.every((u) => u.startsWith('https://'))).toBe(true);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it('gives a study for everything except the two that have none', () => {
    expect(items.filter((s) => !s.papers.length).map((s) => s.title)).toEqual(['Body fat between measurements', 'Ideal sizes']);
  });
});
