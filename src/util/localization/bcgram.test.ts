import { beforeEach, describe, expect, it, vi } from 'vitest';

import fixture from './__fixtures__/fill.strings?raw';

const callApi = vi.hoisted(() => {
  // jsdom has no matchMedia or CSS, and the import chain asks for it while loading
  window.matchMedia ||= () => (
    { matches: false, addEventListener() {}, addListener() {} } as unknown as MediaQueryList
  );
  window.CSS ||= { supports: () => false } as unknown as typeof CSS;
  return vi.fn();
});

vi.mock('../../api/gramjs', () => ({ callApi }));
vi.mock('../browser/idb', () => ({ MAIN_IDB_STORE: { get: vi.fn(), set: vi.fn() } }));
vi.mock('../browser/multitab', () => ({ notifyLangpackUpdate: vi.fn() }));
vi.mock('../establishMultitabRole', () => ({
  initialEstablishmentPromise: Promise.resolve(),
  isCurrentTabMaster: () => true,
}));

// The module keeps the current language, so every test starts from a clean copy
async function load() {
  const { buildStringsPack } = await import('../data/readFallbackStrings');
  vi.doMock('../../assets/localization/bcgram-fill', () => ({
    loadBcgramFillData: vi.fn((langCode: string) => Promise.resolve(langCode === 'ko' ? buildStringsPack(fixture, {
      langCode, name: 'Korean', nativeName: 'Korean', pluralCode: 'ko',
    }) : undefined)),
  }));
  return import('./index');
}

const koreanLanguage = {
  langCode: 'ko', name: 'Korean', nativeName: 'Korean', pluralCode: 'ko', stringsCount: 1, translatedCount: 1,
  translationsUrl: '',
};

function mockServer(codes: string[]) {
  const answers = (method: string, langCode: string) => {
    if (!codes.includes(langCode)) return undefined;
    if (method === 'fetchLanguage') return { ...koreanLanguage, langCode };
    if (method === 'fetchLangPack') return { version: 1, strings: { Back: 'server-back' } };
    return undefined;
  };
  callApi.mockImplementation((method: string, { langCode }: { langCode: string }) => (
    Promise.resolve(answers(method, langCode))
  ));
}

describe('BCGram localization', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.doUnmock('../../assets/localization/bcgram');
    callApi.mockReset();
  });

  it.each(['ja', 'vi', 'ur'])('the new localization module never asks the server about %s', async (langCode) => {
    const localization = await load();
    await localization.initLocalization(langCode, true);
    await localization.changeLanguage({ ...koreanLanguage, langCode: 'th' });
    localization.requestLangPackDifference('th');

    expect(callApi).not.toHaveBeenCalled();
  });

  it('names our own language on the page, at boot and when it is picked later', async () => {
    document.documentElement.lang = 'en';
    const localization = await load();
    await localization.initLocalization('vi', true);
    expect(document.documentElement.lang).toBe('vi');

    await localization.changeLanguage({ ...koreanLanguage, langCode: 'ur' });
    expect(document.documentElement.lang).toBe('ur');
  });

  it('names the language on the page while the official pack is still missing', async () => {
    document.documentElement.lang = 'en';
    mockServer([]);
    const localization = await load();
    await localization.initLocalization('ko', true);
    expect(document.documentElement.lang).toBe('ko');
  });

  it('leaves the page in English when there are no words for the language', async () => {
    document.documentElement.lang = 'en';
    mockServer([]);
    const localization = await load();
    await localization.initLocalization('fr', true);
    expect(document.documentElement.lang).toBe('en');
  });

  it('names the language on the page when it starts from the cached pack', async () => {
    document.documentElement.lang = 'en';
    mockServer([]);
    const localization = await load();
    const { MAIN_IDB_STORE } = await import('../browser/idb');
    vi.mocked(MAIN_IDB_STORE.get).mockResolvedValueOnce({
      langPack: { langCode: 'ko', version: 1, strings: { Back: 'server-back' } }, language: koreanLanguage,
    });
    await localization.initLocalization('ko', true);
    expect(document.documentElement.lang).toBe('ko');
  });

  it('marks Urdu, and only it among these, as right-to-left', async () => {
    const localization = await load();
    await localization.initLocalization('ur', true);
    expect(localization.getTranslationFn().isRtl).toBe(true);

    await localization.changeLanguage({ ...koreanLanguage, langCode: 'vi' });
    expect(localization.getTranslationFn().isRtl).toBeFalsy();
  });

  it('takes a string from our file first, then from the official pack, and only then from English', async () => {
    mockServer(['ko']);
    const localization = await load();
    await localization.initLocalization('ko', true);
    await vi.waitFor(() => expect(localization.getTranslationFn()('Delete')).toBe('Delete'));
    const lang = localization.getTranslationFn();

    expect(lang('Back')).toBe('fill-back');
    expect(lang('Cancel')).toBe('fill-cancel');
  });

  it('drops our holes file when another language is picked', async () => {
    mockServer(['ko', 'ru']);
    const localization = await load();
    await localization.initLocalization('ko', true);
    await vi.waitFor(() => expect(localization.getTranslationFn()('Delete')).toBe('Delete'));
    await localization.changeLanguage({ ...koreanLanguage, langCode: 'ru' });

    expect(localization.getTranslationFn()('Cancel')).toBe('Cancel');
  });

  it('uses our holes file for a -raw pack picked from the server list', async () => {
    mockServer(['ko-raw']);
    const localization = await load();
    await localization.initLocalization('ko-raw', true);

    expect(localization.getTranslationFn()('Cancel')).toBe('fill-cancel');
  });

  it('has no holes file for an unknown code, and lists exactly the languages that have a file', async () => {
    vi.doUnmock('../../assets/localization/bcgram-fill');
    const { loadBcgramFillData } = await import('../../assets/localization/bcgram-fill');
    const { getBcgramLanguages } = await import('../../assets/localization/bcgram');
    const files = Object.keys(import.meta.glob('../../assets/localization/bcgram/*.strings'))
      .map((path) => path.split('/').pop()!.replace('.strings', ''));

    expect(await loadBcgramFillData('xx')).toBeUndefined();
    expect(getBcgramLanguages().map(({ langCode }) => langCode).sort()).toEqual(files.sort());
  });

  it('speaks our words before the official pack arrives, and keeps them when it never does', async () => {
    callApi.mockReturnValue(new Promise(() => {}));
    const localization = await load();
    void localization.initLocalization('ko', true);
    await localization.bootStringsReady.promise;

    expect(localization.getTranslationFn()('Cancel')).toBe('fill-cancel');
  });

  it.each(['ko', 'id', 'ms', 'ru', 'kk', 'zh-hans', 'zh-hant'])('ships the first screen of %s', async (langCode) => {
    vi.doUnmock('../../assets/localization/bcgram-fill');
    const { loadBcgramFillData } = await import('../../assets/localization/bcgram-fill');
    const strings = (await loadBcgramFillData(langCode))?.langPack.strings;

    ['LoginQRTitle', 'LoginQRHelp1', 'LoginQRHelp2', 'LoginQRHelp3', 'LoginQRCancel', 'LoginNext', 'StartText']
      .forEach((key) => expect(strings).toHaveProperty(key));
  });

  it('opens in English when the server has no pack under any spelling', async () => {
    mockServer([]);
    const localization = await load();
    await localization.initLocalization('zh-hans', true);

    await vi.waitFor(() => expect(localization.getTranslationFn()('Back')).toBe('Back'));
  });

  it.each([
    ['zh-hans', 'zh-hans-raw'],
    ['zh-hant', 'zh-hant'],
  ])('tries the spellings of %s and keeps our code when the server answers to %s', async (langCode, serverCode) => {
    mockServer([serverCode]);
    const localization = await load();
    await localization.initLocalization(langCode, true);

    expect(localization.getTranslationFn()('Back')).toBe('server-back');
    expect(localization.getTranslationFn().languageInfo.langCode).toBe(langCode);
  });

  it.each([
    ['tl', [0, 1, 2, 3, 4, 5, 21], { one: 'one-fixed', other: '{count} other' }],
    ['bn', [0, 1, 2], { one: 'one-fixed', other: '{count} other' }],
    ['hi', [0, 1, 2], { one: 'one-fixed', other: '{count} other' }],
    ['pt', [0, 1, 2], { one: 'one-fixed', other: '{count} other' }],
    ['si', [0, 1, 2], { one: 'one-fixed', other: '{count} other' }],
    ['vi', [0, 1, 2], { one: 'one-fixed', other: '{count} other' }],
  ])('falls back to other when %s selects `one` without a placeholder for counts other than 1', async (
    langCode,
    counts,
    forms,
  ) => {
    vi.doMock('../../assets/localization/bcgram', async () => {
      const actual = await vi.importActual<typeof import('../../assets/localization/bcgram')>(
        '../../assets/localization/bcgram',
      );
      return {
        ...actual,
        loadBcgramLangData: vi.fn((code: string) => Promise.resolve(code === langCode ? {
          langPack: { langCode, version: 1, strings: { TestMinutesAgo: forms } },
          language: {
            ...koreanLanguage, langCode, pluralCode: langCode,
          },
        } : undefined)),
      };
    });
    vi.doMock('../../assets/localization/bcgram-fill', () => ({
      loadBcgramFillData: vi.fn(() => Promise.resolve(undefined)),
    }));
    callApi.mockImplementation((method: string, { langCode: code }: { langCode: string }) => {
      if (method === 'fetchLanguage') return Promise.resolve({ ...koreanLanguage, langCode: code, pluralCode: code });
      if (method === 'fetchLangPack') return Promise.resolve({ version: 1, strings: {} });
      return Promise.resolve(undefined);
    });
    const localization = await import('./index');
    await localization.initLocalization(langCode, true);
    const lang = localization.getTranslationFn();
    const pluralRules = new Intl.PluralRules(langCode);
    const numberFormat = new Intl.NumberFormat(langCode);

    counts.forEach((count) => {
      const rendered = lang('TestMinutesAgo' as never, { count } as never, { pluralValue: count });
      const expected = (count === 1 && pluralRules.select(1) === 'one')
        ? 'one-fixed'
        : `${numberFormat.format(count)} other`;
      expect(rendered).toBe(expected);
    });
  });

  it('keeps the one form in Russian when it contains a placeholder for 1 and 21', async () => {
    const forms = {
      one: '{count} one', few: '{count} few', many: '{count} many', other: '{count} other',
    };
    vi.doMock('../../assets/localization/bcgram-fill', () => ({
      loadBcgramFillData: vi.fn((code: string) => Promise.resolve(code === 'ru' ? {
        langPack: { langCode: 'ru', version: 1, strings: { TestMinutesAgo: forms } },
        language: { ...koreanLanguage, langCode: 'ru', pluralCode: 'ru' },
      } : undefined)),
    }));
    callApi.mockImplementation((method: string, { langCode: code }: { langCode: string }) => {
      if (method === 'fetchLanguage') return Promise.resolve({ ...koreanLanguage, langCode: code, pluralCode: code });
      if (method === 'fetchLangPack') return Promise.resolve({ version: 1, strings: {} });
      return Promise.resolve(undefined);
    });
    const localization = await import('./index');
    await localization.initLocalization('ru', true);
    const lang = localization.getTranslationFn();

    expect(lang('TestMinutesAgo' as never, { count: 1 } as never, { pluralValue: 1 })).toBe('1 one');
    expect(lang('TestMinutesAgo' as never, { count: 21 } as never, { pluralValue: 21 })).toBe('21 one');
  });
});
