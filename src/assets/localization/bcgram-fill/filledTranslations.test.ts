import { describe, expect, it } from 'vitest';

import readStrings from '../../../util/data/readStrings';

const FILES = import.meta.glob<string>('./*.strings', { query: '?raw', import: 'default', eager: true });

const ENGLISH: Record<string, string> = {
  ActionSuggestedVideoTitle: 'Suggested Video',
  FormatDateAtTime: '{date} at {time}',
  PageContentUnsupported: 'Unsupported content',
  SubtitleFrozenAccount: 'Tap to view details and submit an appeal.',
  ToDoListErrorChooseTasks: 'Please enter at least one task.',
  ToDoListErrorChooseTitle: 'Please enter a title.',
};

const INSERTED_BY_LANG: Record<string, string[]> = {
  id: [
    'ActionSuggestedVideoTitle', 'PageContentUnsupported', 'SubtitleFrozenAccount', 'ToDoListErrorChooseTasks',
    'ToDoListErrorChooseTitle',
  ],
  kk: [
    'ActionSuggestedVideoTitle', 'PageContentUnsupported', 'ToDoListErrorChooseTasks', 'ToDoListErrorChooseTitle',
  ],
  ko: [
    'ActionSuggestedVideoTitle', 'ToDoListErrorChooseTasks', 'ToDoListErrorChooseTitle',
  ],
  ms: [
    'ActionSuggestedVideoTitle', 'PageContentUnsupported', 'ToDoListErrorChooseTasks', 'ToDoListErrorChooseTitle',
  ],
  ru: [
    'ActionSuggestedVideoTitle', 'FormatDateAtTime', 'PageContentUnsupported', 'ToDoListErrorChooseTasks',
    'ToDoListErrorChooseTitle',
  ],
  'zh-hans': [
    'ActionSuggestedVideoTitle', 'ToDoListErrorChooseTasks', 'ToDoListErrorChooseTitle',
  ],
  'zh-hant': [
    'ActionSuggestedVideoTitle', 'PageContentUnsupported', 'ToDoListErrorChooseTasks', 'ToDoListErrorChooseTitle',
  ],
};

describe('filled translations in bcgram-fill', () => {
  it.each(Object.entries(INSERTED_BY_LANG))(
    '%s holds every inserted key as neither English nor raw key name',
    (langCode, keys) => {
      const data = FILES[`./${langCode}.strings`];
      expect(data, `${langCode}.strings should exist`).toBeTruthy();
      const parsed = readStrings(data);

      keys.forEach((key) => {
        const value = parsed[key];
        const english = ENGLISH[key];

        expect(value, `${langCode}:${key} should be non-empty`).toBeTruthy();
        expect(value, `${langCode}:${key} should not equal key name`).not.toBe(key);
        expect(
          value.trim().toLowerCase(),
          `${langCode}:${key} should not equal English`,
        ).not.toBe(english.toLowerCase());
      });
    },
  );
});
