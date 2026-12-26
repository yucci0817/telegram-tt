import { describe, expect, it } from 'vitest';

import readStrings from '../data/readStrings';
import fallback from '../../assets/localization/fallback.strings?raw';

const BCGRAM_FILES = import.meta.glob<string>(
  '../../assets/localization/bcgram/*.strings',
  { query: '?raw', import: 'default', eager: true },
);
const FILL_FILES = import.meta.glob<string>(
  '../../assets/localization/bcgram-fill/*.strings',
  { query: '?raw', import: 'default', eager: true },
);

const TARGET_KEYS = [
  'AccDescrPageDown',
  'AccDescrMentionDown',
  'AccDescrReactionMentionDown',
  'AccDescrPollVoteDown',
  'AccDescrVoiceMessage',
  'AccDescrVideoMessage',
  'SendMessage',
  'Forward',
] as const;

const SHIPPED_LANGS = [
  'bn', 'hi', 'ja', 'km', 'ky', 'lo', 'mn', 'my', 'ne',
  'pt', 'si', 'ta', 'tet', 'th', 'tl', 'ur', 'uz', 'vi',
] as const;

const FILL_LANGS = ['id', 'kk', 'ko', 'ms', 'ru', 'zh-hans', 'zh-hant'] as const;

const english = readStrings(fallback);

function codeFromPath(path: string): string {
  return path.split('/').pop()!.replace('.strings', '');
}

describe('button accessibility labels in 26 languages', () => {
  it('defines every target key in English fallback.strings', () => {
    TARGET_KEYS.forEach((key) => {
      const value = english[key];
      expect(value, `missing English fallback for ${key}`).toBeTruthy();
    });
  });

  it('covers 26 languages across English, bundled packs, and fill packs', () => {
    const shippedCodes = Object.keys(BCGRAM_FILES).map(codeFromPath).sort();
    const fillCodes = Object.keys(FILL_FILES).map(codeFromPath).sort();

    expect(shippedCodes).toEqual([...SHIPPED_LANGS].sort());
    expect(fillCodes).toEqual([...FILL_LANGS].sort());
    expect(1 + shippedCodes.length + fillCodes.length).toBe(26);
  });

  it.each(Object.entries(BCGRAM_FILES))('%s translates every target key without English or key fallback', (_, data) => {
    const strings = readStrings(data);
    TARGET_KEYS.forEach((key) => {
      const value = strings[key];
      expect(value, `missing ${key}`).toBeTruthy();
      expect(value, `${key} equals key name`).not.toBe(key);
      expect(value, `${key} equals English text`).not.toBe(english[key]);
    });
  });

  it.each(Object.entries(FILL_FILES))('%s contains valid non-English values for any provided target key', (_, data) => {
    const strings = readStrings(data);
    TARGET_KEYS.forEach((key) => {
      const value = strings[key];
      if (value === undefined) return;
      expect(value, `empty ${key}`).toBeTruthy();
      expect(value, `${key} equals key name`).not.toBe(key);
      expect(value, `${key} equals English text`).not.toBe(english[key]);
    });
  });

  it('fills AccDescrPollVoteDown for official-pack languages missing it', () => {
    const idFill = readStrings(FILL_FILES['../../assets/localization/bcgram-fill/id.strings']);
    const zhHansFill = readStrings(FILL_FILES['../../assets/localization/bcgram-fill/zh-hans.strings']);

    expect(idFill.AccDescrPollVoteDown).toBeTruthy();
    expect(idFill.AccDescrPollVoteDown).not.toBe(english.AccDescrPollVoteDown);
    expect(zhHansFill.AccDescrPollVoteDown).toBeTruthy();
    expect(zhHansFill.AccDescrPollVoteDown).not.toBe(english.AccDescrPollVoteDown);
  });
});
