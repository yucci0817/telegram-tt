import { describe, expect, it } from 'vitest';

import readStrings from '../../../util/data/readStrings';
import fallback from '../fallback.strings?raw';
import untranslated from './__fixtures__/pt-tet-missing.txt?raw';
import ja from './ja.strings?raw';

const FILES = import.meta.glob<string>('./*.strings', { query: '?raw', import: 'default', eager: true });
const SHIPPED = 'bn hi ja km ky lo mn my ne pt si ta tet th tl ur uz vi'.split(' ');

/** `Key_one`, `Key_other` -> { Key: { one, other } }. A key without plurals gets the form ''. */
function group(data: string) {
  const result = new Map<string, Record<string, string>>();
  Object.entries(readStrings(data)).forEach(([rawKey, value]) => {
    const [key, form = ''] = rawKey.split('_');
    result.set(key, { ...result.get(key), [form]: value });
  });
  return result;
}

const placeholders = (forms: Record<string, string>) => (
  [...new Set(Object.values(forms).flatMap((value) => value.match(/\{\w+\}/g) || []))].sort().join()
);

const english = group(fallback);

// New in Japanese first. The others say these in English until their files get them; then empty this list.
const JAPANESE_ONLY: string[] = [];
const japaneseKeys = Object.keys(readStrings(ja)).filter((key) => !JAPANESE_ONLY.includes(key));

// The only keys pt and tet may lack (they show in English): not delivered, or delivered for a different English
const PT_TET_MISSING = untranslated.split('\n').filter(Boolean);

// Not delivered yet. These languages say the key in English until their files get it; then empty this list.
const AWAITED = 'bn hi km ky lo mn my ne pt si tet th tl ur'.split(' ');
const AWAITING: Record<string, string[]> = {
  AriaReplaceAttachment: [...AWAITED, 'vi'],
  DownloadKeepAppOpen: [...AWAITED, 'vi'],
  VideoPlayerPictureInPicture: AWAITED,
};

describe('BCGram shipped translations', () => {
  it('ships at least the 18 languages', () => {
    expect(Object.keys(FILES)).toEqual(expect.arrayContaining(SHIPPED.map((code) => `./${code}.strings`)));
  });

  it('lists as Japanese only just the keys that no other file has', () => {
    const others = Object.entries(FILES).filter(([path]) => path !== './ja.strings')
      .map(([, data]) => readStrings(data));
    expect(JAPANESE_ONLY.filter((key) => !readStrings(ja)[key] || others.some((raw) => raw[key]))).toEqual([]);
  });

  const title = '%s has every key of ja, with the placeholders and plurals of English';
  it.each(Object.entries(FILES))(title, (path, data) => {
    const raw = readStrings(data);
    const awaiting = Object.keys(AWAITING).filter((key) => AWAITING[key].includes(path.slice(2, -'.strings'.length)));
    const allowed = ['./pt.strings', './tet.strings'].includes(path) ? PT_TET_MISSING : [];
    expect(japaneseKeys.filter((key) => !raw[key]).sort()).toEqual([...allowed, ...awaiting].sort());

    const mismatches: string[] = [];
    group(data).forEach((forms, key) => {
      const source = english.get(key);
      if (!source) return;
      if (placeholders(forms) !== placeholders(source)) mismatches.push(`placeholders: ${key}`);
      const isPlural = !('' in forms);
      if (isPlural === ('' in source) || (isPlural && !forms.other)) mismatches.push(`plural: ${key}`);
    });
    expect(mismatches).toEqual([]);
  });
});
