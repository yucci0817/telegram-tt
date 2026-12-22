import type { CachedLangData } from '../../../api/types';

import { buildStringsPack, type LocalLangMeta } from '../../../util/data/readFallbackStrings';

/**
 * BCGram: languages whose translation BridgeCore ships with the build.
 *
 * A language is switched on by the presence of `<code>.strings` in this folder; this table only says
 * what each one is called. A string that a file does not have shows in English.
 * The list is merged into the language list *behind* whatever the server returns.
 *
 * `pluralCode` picks the plural rules. Where a language has no distinct plural forms in the
 * source strings, 'en' rules are correct enough - the translated values read the same either way.
 */
const LANGUAGE_META: Record<string, LocalLangMeta> = {
  bn: { langCode: 'bn', name: 'Bengali', nativeName: 'বাংলা', pluralCode: 'bn' },
  hi: { langCode: 'hi', name: 'Hindi', nativeName: 'हिन्दी', pluralCode: 'hi' },
  my: { langCode: 'my', name: 'Burmese', nativeName: 'မြန်မာ', pluralCode: 'my' },
  ne: { langCode: 'ne', name: 'Nepali', nativeName: 'नेपाली', pluralCode: 'ne' },
  tl: { langCode: 'tl', name: 'Tagalog', nativeName: 'Tagalog', pluralCode: 'tl' },
  th: { langCode: 'th', name: 'Thai', nativeName: 'ไทย', pluralCode: 'th' },
  ja: { langCode: 'ja', name: 'Japanese', nativeName: '日本語', pluralCode: 'ja' },
  vi: { langCode: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', pluralCode: 'vi' },
  km: { langCode: 'km', name: 'Khmer', nativeName: 'ខ្មែរ', pluralCode: 'km' },
  ky: { langCode: 'ky', name: 'Kyrgyz', nativeName: 'Кыргызча', pluralCode: 'ky' },
  lo: { langCode: 'lo', name: 'Lao', nativeName: 'ລາວ', pluralCode: 'lo' },
  mn: { langCode: 'mn', name: 'Mongolian', nativeName: 'Монгол', pluralCode: 'mn' },
  si: { langCode: 'si', name: 'Sinhala', nativeName: 'සිංහල', pluralCode: 'si' },
  ta: { langCode: 'ta', name: 'Tamil', nativeName: 'தமிழ்', pluralCode: 'ta' },
  ur: {
    langCode: 'ur', name: 'Urdu', nativeName: 'اردو', pluralCode: 'ur', isRtl: true,
  },
  uz: { langCode: 'uz', name: 'Uzbek', nativeName: 'Oʻzbekcha', pluralCode: 'uz' },
  pt: { langCode: 'pt', name: 'Portuguese', nativeName: 'Português', pluralCode: 'pt' },
  tet: { langCode: 'tet', name: 'Tetum', nativeName: 'Tetun', pluralCode: 'en' },
};

const LOADERS = import.meta.glob<string>('./*.strings', { query: '?raw', import: 'default' });

export const BCGRAM_LANGUAGES: Record<string, LocalLangMeta> = Object.fromEntries(
  Object.entries(LANGUAGE_META).filter(([langCode]) => `./${langCode}.strings` in LOADERS),
);

export function isBcgramLanguage(langCode: string): boolean {
  return Object.hasOwn(BCGRAM_LANGUAGES, langCode);
}

export function getBcgramLanguages(): LocalLangMeta[] {
  return Object.values(BCGRAM_LANGUAGES);
}

/** Reads the bundled .strings for one of our languages. Returns undefined for anything else. */
export async function loadBcgramLangData(langCode: string): Promise<CachedLangData | undefined> {
  if (!isBcgramLanguage(langCode)) return undefined;

  const file = await LOADERS[`./${langCode}.strings`]();
  return buildStringsPack(file, BCGRAM_LANGUAGES[langCode]);
}
