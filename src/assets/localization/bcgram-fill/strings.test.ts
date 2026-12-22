import { describe, expect, it } from 'vitest';

import readStrings from '../../../util/data/readStrings';
import fallback from '../fallback.strings?raw';

const FILES = import.meta.glob<string>('./*.strings', { query: '?raw', import: 'default', eager: true });

const english = readStrings(fallback);

const placeholders = (value: string) => [...new Set(value.match(/\{\w+\}/g) || [])].sort().join();

describe('BCGram strings for the holes of the official packs', () => {
  it.each(Object.entries(FILES))('%s has only keys of English, with its placeholders', (_, data) => {
    const mismatches = Object.entries(readStrings(data)).filter(([key, value]) => (
      !english[key] || placeholders(value) !== placeholders(english[key])
    ));
    expect(mismatches.map(([key]) => key)).toEqual([]);
  });
});
