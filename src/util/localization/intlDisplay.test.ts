import { describe, expect, it, vi } from 'vitest';

import {
  createSafeDisplayNames,
  getSafeIntlDisplayLocale,
  getSafeLanguageDisplayName,
  getSafeLanguageNativeName,
  isUnsupportedIntlDisplayLanguage,
  shouldUseBasicListFormat,
} from './intlDisplay';

const UNSUPPORTED = ['my', 'mn', 'ne', 'si', 'km', 'lo', 'ky', 'tet', 'kk', 'uz'];
const SUPPORTED = [
  'en', 'ja', 'vi', 'id', 'ms', 'th', 'tl', 'zh-hans', 'zh-hant', 'ko',
  'hi', 'bn', 'ta', 'ur', 'pt', 'ru',
];
const ALL_OFFICIAL_26 = [...SUPPORTED, ...UNSUPPORTED];

describe('intlDisplay', () => {
  it.each(UNSUPPORTED)('treats %s as unsupported by Chromium DisplayNames/ListFormat', (code) => {
    expect(isUnsupportedIntlDisplayLanguage(code)).toBe(true);
    expect(shouldUseBasicListFormat(code)).toBe(true);
    expect(getSafeIntlDisplayLocale(code)).toBe('en');
    expect(getSafeIntlDisplayLocale({ code: 'en', rawCode: code })).toBe('en');
    expect(createSafeDisplayNames(code, 'region').resolvedOptions().locale).toBe('en');
    expect(createSafeDisplayNames(code, 'language').resolvedOptions().locale).toBe('en');
  });

  it.each(SUPPORTED)('keeps %s as its own DisplayNames/ListFormat locale and strips -raw', (code) => {
    expect(isUnsupportedIntlDisplayLanguage(code)).toBe(false);
    expect(shouldUseBasicListFormat(code)).toBe(false);
    expect(getSafeIntlDisplayLocale(code)).toBe(code);
    expect(getSafeIntlDisplayLocale({ code, rawCode: `${code}-raw` })).toBe(code);
    expect(getSafeIntlDisplayLocale(`${code}-raw`)).toBe(code);
  });

  it('prefers code over rawCode for supported languages while stripping -raw', () => {
    expect(getSafeIntlDisplayLocale({ code: 'zh-hans', rawCode: 'zh-hans-raw' })).toBe('zh-hans');
    expect(getSafeIntlDisplayLocale({ code: 'zh-hant', rawCode: 'zh-hant-raw' })).toBe('zh-hant');
    expect(getSafeIntlDisplayLocale({ code: 'pt-br', rawCode: 'pt' })).toBe('pt-br');
    expect(getSafeIntlDisplayLocale('zh-hans-raw')).toBe('zh-hans');
    expect(getSafeIntlDisplayLocale('zh-hant-raw')).toBe('zh-hant');
    expect(getSafeIntlDisplayLocale('pt-br')).toBe('pt-br');
  });

  it('never throws for any of the 26 official languages, -raw variants, or pt-br', () => {
    const cases = [...ALL_OFFICIAL_26, 'zh-hans-raw', 'zh-hant-raw', 'pt-br'];
    cases.forEach((code) => {
      const safeLocale = getSafeIntlDisplayLocale(code);
      expect(safeLocale).not.toMatch(/-raw$/i);
      expect(() => createSafeDisplayNames(code, 'region').of('JP')).not.toThrow();
      expect(() => createSafeDisplayNames(code, 'language').of('ja')).not.toThrow();
      if (!shouldUseBasicListFormat(code)) {
        expect(() => new Intl.ListFormat(safeLocale, { type: 'conjunction' }).format(['a', 'b'])).not.toThrow();
        expect(() => new Intl.ListFormat(safeLocale, { type: 'disjunction' }).format(['a', 'b'])).not.toThrow();
      }
    });
  });

  it('checks rawCode rather than code so Tetum is not masked as English', () => {
    const tetum = { code: 'en', rawCode: 'tet' };
    expect(getSafeIntlDisplayLocale(tetum)).toBe('en');
    expect(getSafeLanguageDisplayName('tet', tetum)).toBe('Tetun');
    expect(getSafeLanguageDisplayName('ja', tetum)).toBe('Japanese');
    expect(getSafeLanguageNativeName('tet')).toBe('Tetun');
  });

  it('returns native names for unsupported languages and English names for cross-language display', () => {
    expect(getSafeLanguageNativeName('my')).toBe('မြန်မာ');
    expect(getSafeLanguageNativeName('km')).toBe('ខ្មែរ');
    expect(getSafeLanguageNativeName('kk')).toBe('kk');
    expect(getSafeLanguageNativeName('uz')).toBe('Oʻzbekcha');
    expect(getSafeLanguageDisplayName('my', 'my')).toBe('မြန်မာ');
    expect(getSafeLanguageDisplayName('ja', 'my')).toBe('Japanese');
    expect(getSafeLanguageDisplayName('tet', 'en')).toBe('Tetum');
    expect(getSafeLanguageDisplayName('ja', 'ja')).toBe('日本語');
    expect(createSafeDisplayNames('my', 'region').of('JP')).toBe('Japan');
    expect(createSafeDisplayNames('kk', 'region').of('JP')).toBe('Japan');
    expect(createSafeDisplayNames('uz', 'region').of('JP')).toBe('Japan');
  });
});

describe('createFormatters via changeLanguage', () => {
  it('uses getIntlLocale() for non-10 languages and guards -raw and unsupported codes', async () => {
    window.matchMedia ||= () => (
      { matches: false, addEventListener() {}, addListener() {} } as unknown as MediaQueryList
    );
    window.CSS ||= { supports: () => false } as unknown as typeof CSS;
    vi.resetModules();
    vi.doMock('../browser/idb', () => ({
      MAIN_IDB_STORE: {
        get: vi.fn().mockResolvedValue(undefined),
        set: vi.fn().mockResolvedValue(undefined),
      },
    }));
    vi.doMock('../establishMultitabRole', () => ({
      initialEstablishmentPromise: Promise.resolve(),
      isCurrentTabMaster: () => true,
    }));
    vi.doMock('../../api/gramjs', () => ({
      callApi: vi.fn().mockResolvedValue({ version: 1, strings: {} }),
    }));
    vi.doMock('../../assets/localization/bcgram', () => ({
      BCGRAM_LANGUAGES: {},
      isBcgramLanguage: () => false,
      loadBcgramLangData: vi.fn().mockResolvedValue(undefined),
    }));
    vi.doMock('../../assets/localization/bcgram-fill', () => ({
      loadBcgramFillData: vi.fn().mockResolvedValue(undefined),
    }));
    vi.doMock('../data/readFallbackStrings', () => ({
      default: vi.fn().mockResolvedValue({
        language: {
          langCode: 'en', pluralCode: 'en', name: 'English', nativeName: 'English',
        },
        langPack: { langCode: 'en', version: 1, strings: {} },
      }),
    }));

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const localization = await import('./index');

    const cases: Array<{ langCode: string; pluralCode: string; expectedLocale?: string }> = [
      ...ALL_OFFICIAL_26.map((code) => ({
        langCode: code,
        pluralCode: code === 'tet' ? 'en' : code,
      })),
      { langCode: 'zh-hans-raw', pluralCode: 'zh-hans', expectedLocale: 'zh-Hans' },
      { langCode: 'zh-hant-raw', pluralCode: 'zh-hant', expectedLocale: 'zh-Hant' },
      { langCode: 'zh-hans-raw', pluralCode: 'zh-hans-raw', expectedLocale: 'zh-Hans' },
      { langCode: 'zh-hant-raw', pluralCode: 'zh-hant-raw', expectedLocale: 'zh-Hant' },
      { langCode: 'pt-br', pluralCode: 'pt-br', expectedLocale: 'pt-BR' },
      { langCode: 'pt', pluralCode: 'pt-br', expectedLocale: 'pt-BR' },
    ];

    for (const { langCode, pluralCode, expectedLocale } of cases) {
      await localization.changeLanguage({
        langCode,
        pluralCode,
        name: langCode,
        nativeName: langCode,
      });

      const fn = localization.getTranslationFn();
      const formatters = fn.internalFormatters;
      expect(formatters).toBeDefined();

      if (UNSUPPORTED.includes(langCode)) {
        expect(formatters.region.resolvedOptions().locale).toBe('en');
        expect(formatters.conjunction.format(['a', 'b', 'c'])).toBe('a, b, c');
        expect(formatters.disjunction.format(['a', 'b', 'c'])).toBe('a, b, c');
      } else {
        const cleanPlural = pluralCode.replace(/-raw$/i, '');
        const expectedRegionLocale = expectedLocale
          || new Intl.DisplayNames([cleanPlural], { type: 'region' }).resolvedOptions().locale;
        const expectedListLocale = new Intl.ListFormat(cleanPlural, { type: 'conjunction' }).resolvedOptions().locale;
        const expectedList = new Intl.ListFormat(cleanPlural, { type: 'conjunction' }).format(['a', 'b', 'c']);

        expect(formatters.region.resolvedOptions().locale).toBe(expectedRegionLocale);
        expect((formatters.conjunction as Intl.ListFormat).resolvedOptions().locale).toBe(expectedListLocale);
        expect(formatters.conjunction.format(['a', 'b', 'c'])).toBe(expectedList);
      }
    }

    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});
