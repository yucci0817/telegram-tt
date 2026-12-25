import { describe, expect, it } from 'vitest';

import type { ApiOldLangPack } from '../../../api/types';

import KEYS from './__fixtures__/keys.json';

const PACKS = import.meta.glob<ApiOldLangPack>('./*.json', { import: 'default', eager: true });
const LANGUAGES = [
  'bn', 'hi', 'id', 'ja', 'kk', 'km', 'ko', 'ky', 'lo', 'mn', 'ms', 'my', 'ne',
  'pt', 'ru', 'si', 'ta', 'tet', 'th', 'tl', 'ur', 'uz', 'vi', 'zh-hans', 'zh-hant',
];
// The same expression the old provider splits a template by
const SUBSTITUTION_REGEX = /%\d?\$?[sdf@]/g;

const keys: Record<string, { plural: boolean; tokens: string[] }> = KEYS;

describe('bundled strings of the old provider', () => {
  it('exist for exactly the languages that need them', () => {
    expect(Object.keys(PACKS).sort()).toEqual(LANGUAGES.map((code) => `./${code}.json`).sort());
    expect(Object.keys(keys)).toHaveLength(1038);
  });

  it.each(LANGUAGES)('%s holds only known keys, with the expected placeholders in order', (code) => {
    const wrong: string[] = [];

    Object.entries(PACKS[`./${code}.json`]).forEach(([key, value]) => {
      const expected = keys[key];
      if (!expected || (typeof value === 'object') !== expected.plural) {
        wrong.push(key);
        return;
      }

      Object.values(typeof value === 'string' ? { value } : value!).forEach((text: string) => {
        const found = text.match(SUBSTITUTION_REGEX) || [];
        if (key === 'Of') found.sort(); // The provider reads its placeholders by number
        if (!text.trim() || /\{\w+\}|\\/.test(text) || found.join() !== expected.tokens.join()) {
          wrong.push(key);
        }
      });
      if (expected.plural && !(value as { otherValue?: string }).otherValue) wrong.push(key);
    });

    expect(wrong).toEqual([]);
  });
});
