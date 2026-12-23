import { describe, expect, it } from '@jest/globals';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(__dirname, '../..');
const PAYMENT_SITE = /ko-fi\.com|patreon\.com|paypal\.(com|me)|buymeacoffee\.com|venmo\.com|stripe\.com/i;

describe('outside payment links', () => {
  it('are only in the Android file, because Apple rejects them', () => {
    const files = (fs.readdirSync(SRC, { recursive: true }) as string[])
      .filter((f) => /\.(ts|tsx|json)$/.test(f) && !f.includes('__tests__'));
    const found = files.filter((f) => PAYMENT_SITE.test(fs.readFileSync(path.join(SRC, f), 'utf8')));
    expect(found.map((f) => f.replace(/\\/g, '/'))).toEqual(['lib/support.android.ts']);
  });
});
