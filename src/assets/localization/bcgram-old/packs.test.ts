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
const NUMBERED_CHECK_KEYS = new Set(['Of', 'formatDateAtTime']);
const ONE_NO_TOKEN_KEYS = new Set([
  'LastSeen.MinutesAgo',
  'LiveLocationUpdated.MinutesAgo',
  'PeerInfo.AllowedReactions.MaxCountValue',
  'StickerPack.StickerCount',
  'Time.MinutesAgo',
]);

// These are split by name in the component, not by the provider
const NAMED_TOKENS: Record<string, string[]> = {
  lng_credits_box_out_about: ['{link}'],
  lng_credits_summary_options_about: ['{link}'],
  lng_mini_apps_disclaimer_button: ['{link}'],
  lng_premium_emoji_status_title: ['{link}', '{user}'],
  lng_report_sponsored_reported_learn: ['{link}'],
  lng_username_purchase_available: ['{link}'],
};

const keys: Record<string, { plural: boolean; tokens: string[] }> = KEYS;

describe('bundled strings of the old provider', () => {
  it('exist for exactly the languages that need them', () => {
    expect(Object.keys(PACKS).sort()).toEqual(LANGUAGES.map((code) => `./${code}.json`).sort());
    expect(Object.keys(keys)).toHaveLength(1300);
  });

  it.each(LANGUAGES)('%s holds only known keys, with the expected placeholders in order', (code) => {
    const wrong: string[] = [];

    Object.entries(PACKS[`./${code}.json`]).forEach(([key, value]) => {
      const expected = keys[key];
      if (!expected || (typeof value === 'object') !== expected.plural) {
        wrong.push(key);
        return;
      }

      Object.entries(typeof value === 'string' ? { value } : value!).forEach(([form, text]: [string, string]) => {
        if (NAMED_TOKENS[key]) {
          const named = (text.match(/\{\w+\}/g) || []).sort();
          if (!text.trim() || /[\\%]/.test(text) || named.join() !== NAMED_TOKENS[key].join()) {
            wrong.push(key);
          }
          return;
        }
        const found = text.match(SUBSTITUTION_REGEX) || [];
        if (NUMBERED_CHECK_KEYS.has(key)) found.sort(); // The provider reads its placeholders by number
        const allowNoTokenOne = expected.plural && form === 'oneValue' && ONE_NO_TOKEN_KEYS.has(key) && found.length === 0;
        if (!text.trim() || /\{\w+\}|\\/.test(text) || (!allowNoTokenOne && found.join() !== expected.tokens.join())) {
          wrong.push(key);
        }
      });
      if (expected.plural && !(value as { otherValue?: string }).otherValue) wrong.push(key);
    });

    expect(wrong).toEqual([]);
  });
});
