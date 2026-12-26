import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ApiOldLangPack } from '../api/types';

import ky from '../assets/localization/bcgram-old/ky.json';

const { callApi, cache, save, slowLoad } = vi.hoisted(() => {
  // jsdom has no matchMedia or CSS, and the import chain asks for it while loading
  window.matchMedia ||= () => (
    { matches: false, addEventListener() {}, addListener() {} } as unknown as MediaQueryList
  );
  window.CSS ||= { supports: () => false } as unknown as typeof CSS;
  return {
    callApi: vi.fn(),
    cache: new Map<string, object>(),
    save: vi.fn(),
    // Set by a test to hold one language's file back
    slowLoad: { langCode: '', wait: Promise.resolve() },
  };
});

vi.mock('../api/gramjs', () => ({ callApi }));
vi.mock('../global/selectors/sharedState', () => ({ selectSharedSettings: () => ({}) }));
vi.mock('./cacheApi', () => ({
  fetch: (_: string, key: string) => Promise.resolve(cache.get(key)), save, remove: vi.fn(), Type: {},
}));
vi.mock('./localization', () => ({ loadAndChangeLanguage: vi.fn() }));
vi.mock('../assets/localization/bcgram-old', async (importOriginal) => {
  const original = await importOriginal<typeof import('../assets/localization/bcgram-old')>();
  return {
    loadBcgramOldPack: async (langCode: string) => {
      const pack = await original.loadBcgramOldPack(langCode);
      if (langCode === slowLoad.langCode) await slowLoad.wait;
      return pack;
    },
  };
});

const OFFICIAL_BUNDLED_LANGUAGES = ['ja', 'id', 'kk', 'ko', 'ms', 'ru', 'ta', 'uz', 'vi', 'zh-hans', 'zh-hant'];

function serve(packs: Record<string, ApiOldLangPack>) {
  callApi.mockImplementation((_: string, { langCode }: { langCode: string }) => (
    Promise.resolve(packs[langCode] && { langPack: packs[langCode] })
  ));
}

async function load(langCode: string) {
  const provider = await import('./oldLangProvider');
  await provider.oldSetLanguage(langCode as never);
  return provider.getTranslationFn();
}

beforeEach(() => {
  vi.resetModules();
  cache.clear();
  save.mockClear();
  slowLoad.langCode = '';
});

describe('the old provider with our bundled strings', () => {
  it('puts the position first and the total last by number, whatever the word order', async () => {
    serve({ ne: { unrelated: 'kept' } });
    const lang = await load('ne');
    expect(lang('Of', [3, 10])).toBe('10 मध्ये 3');
  });

  it('keeps the official string and fills only the absent ones', async () => {
    const official = { StarsNeededTextLink: 'official', unrelated: 'kept' };
    serve({ ky: official });
    const lang = await load('ky');

    expect(lang('StarsNeededTextLink')).toBe('official');
    expect(lang('unrelated')).toBe('kept');
    expect(lang('TelegramStarsInfo')).toBe(ky.TelegramStarsInfo);
    expect(lang('MissingEverywhere')).toBe('MissingEverywhere');
    expect(lang.isEnglishSubstitute).toBeFalsy();
    // Neither the server pack nor what is cached of it gets our strings
    expect(official).toEqual({ StarsNeededTextLink: 'official', unrelated: 'kept' });
    expect(save.mock.calls[0][2]).toBe(official);
  });

  it('fills a cached official pack as well', async () => {
    cache.set('ky', { StarsNeededTextLink: 'cached' });
    serve({});
    const lang = await load('ky');

    expect(lang('StarsNeededTextLink')).toBe('cached');
    expect(lang('TelegramStarsInfo')).toBe(ky.TelegramStarsInfo);
    expect(save).not.toHaveBeenCalled();
  });

  it('prefers ours to the English substitute when the language has no pack', async () => {
    serve({ en: { TelegramStarsInfo: 'English', unrelated: 'kept' } });
    const lang = await load('ky');

    expect(lang('TelegramStarsInfo')).toBe(ky.TelegramStarsInfo);
    expect(lang('unrelated')).toBe('kept');
    expect(lang.isEnglishSubstitute).toBe(true);
  });

  it('asks the server again after a call that got no pack at all', async () => {
    serve({});
    await load('ky');
    serve({ en: { unrelated: 'kept' } });
    const lang = await load('ky');

    expect(lang('unrelated')).toBe('kept');
    expect(lang('TelegramStarsInfo')).toBe(ky.TelegramStarsInfo);
  });

  it('leaves English without a bundled pack', async () => {
    const official = { StarsNeededTextLink: 'official' };
    serve({ en: official });
    const lang = await load('en');
    const { loadBcgramOldPack } = await import('../assets/localization/bcgram-old');

    expect(await loadBcgramOldPack('en')).toBeUndefined();
    expect(lang('StarsNeededTextLink')).toBe('official');
    expect(lang('TelegramStarsInfo')).toBe('TelegramStarsInfo');
  });

  it.each(OFFICIAL_BUNDLED_LANGUAGES)(
    'does not overwrite server translations of %s and fills only absent keys',
    async (langCode) => {
      const official = { StarsNeededTextLink: 'official', New: 'server-new' };
      serve({ [langCode]: official });
      const lang = await load(langCode);
      const { loadBcgramOldPack } = await import('../assets/localization/bcgram-old');
      const bundled = await loadBcgramOldPack(langCode);

      expect(bundled).toBeDefined();
      expect(lang.isEnglishSubstitute).toBeFalsy();
      expect(lang('StarsNeededTextLink')).toBe('official');
      expect(lang('New')).toBe('server-new');
      expect(lang('AudioPlay')).toBe(bundled!.AudioPlay);
      expect(official).toEqual({ StarsNeededTextLink: 'official', New: 'server-new' });
    },
  );

  it.each(['zh-hans-raw', 'zh-hant-raw'])('strips -raw suffix when loading bundled pack for %s', async (langCode) => {
    const official = { New: 'server-new' };
    serve({ [langCode]: official });
    const lang = await load(langCode);
    const { loadBcgramOldPack } = await import('../assets/localization/bcgram-old');
    const bundled = await loadBcgramOldPack(langCode);

    expect(bundled).toBeDefined();
    expect(lang('New')).toBe('server-new');
    expect(lang('AudioPlay')).toBe(bundled!.AudioPlay);
  });

  it('fills placeholders and picks the plural form of our strings', async () => {
    serve({ en: { unrelated: 'kept' } });
    const lang = await load('pt');
    const { default: pt } = await import('../assets/localization/bcgram-old/pt.json');
    const { oneValue, otherValue } = pt.Participants;

    expect(oneValue).not.toBe(otherValue);
    expect(lang('Participants', 1)).toBe(oneValue.replace('%1$d', '1'));
    expect(lang('Participants', 5, 'i')).toBe(otherValue.replace('%1$d', '5'));
    expect(lang('Participants', '7', undefined, 7)).toBe(otherValue.replace('%1$d', '7'));
    expect(lang('Participants')).toBe(otherValue);
    expect(lang('CallMessageWithDuration', ['A', 'B']))
      .toBe(pt.CallMessageWithDuration.replace('%1$s', 'A').replace('%2$s', 'B'));
  });

  it.each(['id', 'ko', 'ms'])('shows a server plural string of %s for any amount', async (langCode) => {
    serve({ [langCode]: { Participants: { otherValue: '%d other' } } });
    const lang = await load(langCode);

    [0, 1, 2, 5].forEach((amount) => {
      expect(lang('Participants', amount)).toBe(`${amount} other`);
    });
  });

  it('reads the other form of a server plural string when no amount is passed', async () => {
    serve({ ru: { Participants: { oneValue: '%d one', otherValue: '%d other' } } });
    const lang = await load('ru');

    expect(lang('Participants')).toBe('%d other');
  });

  it('keeps reading the value of an older cached string', async () => {
    cache.set('ru', { Participants: { value: 'cached', otherValue: 'other' } });
    serve({});
    const lang = await load('ru');

    expect(lang('Participants')).toBe('cached');
  });

  it('reads a server plural string that has only the other form', async () => {
    serve({ ja: { Participants: { otherValue: '%d other' } } });
    const lang = await load('ja');

    expect(lang('Participants', 1)).toBe('1 other');
    expect(lang('Participants', 5)).toBe('5 other');
    expect(lang('Participants', '7', undefined, 7)).toBe('7 other');
    expect(lang('Participants')).toBe('%d other');
  });

  it('picks the form of a server plural string for a language without its own rule', async () => {
    serve({ ky: { Participants: { oneValue: '%d one', otherValue: '%d other' } } });
    const lang = await load('ky');

    expect(lang('Participants', 1)).toBe('1 one');
    expect(lang('Participants', 5)).toBe('5 other');
    expect(lang('Participants', '7', undefined, 7)).toBe('7 other');
    expect(lang('Participants')).toBe('%d other');
  });

  it('reads the English substitute with English rules', async () => {
    serve({ en: { Participants: { oneValue: '%d one', otherValue: '%d other' } } });
    // Japanese rules never choose `one`
    const lang = await load('ja');

    expect(lang('Participants', 1)).toBe('1 one');
    expect(lang('Participants', 0)).toBe('0 other');
    expect(lang('Participants')).toBe('%d other');
  });

  it('still reads a string cached in the older form', async () => {
    cache.set('ja', { Participants: { value: '%d old' } });
    serve({});
    const lang = await load('ja');

    expect(lang('Participants', 1)).toBe('1 old');
    expect(lang('Participants')).toBe('%d old');
  });

  it('takes the other form when the language code is not a valid locale', async () => {
    serve({ my_pack: { Participants: { oneValue: 'one', otherValue: 'other' } } });
    const lang = await load('my_pack');

    expect(lang('Participants', 1)).toBe('other');
  });

  it('does not let a slow earlier language replace a later one', async () => {
    let release!: () => void;
    slowLoad.langCode = 'ky';
    slowLoad.wait = new Promise<void>((resolve) => {
      release = resolve;
    });
    serve({ ky: { Back: 'ky' }, ja: { Back: 'ja' } });
    const provider = await import('./oldLangProvider');
    const callback = vi.fn();

    const earlier = provider.oldSetLanguage('ky' as never, callback);
    await provider.oldSetLanguage('ja' as never);
    release();
    await earlier;

    expect(provider.getTranslationFn().code).toBe('ja');
    expect(provider.getTranslationFn()('Back')).toBe('ja');
    expect(callback).toHaveBeenCalled();
  });

  // The screens store the chosen language in the callback, and a stored change loads that language
  async function chooseLikeTheScreens() {
    const provider = await import('./oldLangProvider');
    const stored = { langCode: 'en' };
    const choose = (langCode: string) => provider.oldSetLanguage(langCode as never, () => {
      if (stored.langCode === langCode) return;
      stored.langCode = langCode;
      void provider.oldSetLanguage(langCode as never);
    });
    return { provider, stored, choose };
  }

  it('does not let an earlier choice be stored over a later one', async () => {
    let release!: () => void;
    slowLoad.langCode = 'ky';
    slowLoad.wait = new Promise<void>((resolve) => {
      release = resolve;
    });
    serve({ ky: { Back: 'ky' }, ja: { Back: 'ja' } });
    const { provider, stored, choose } = await chooseLikeTheScreens();

    const earlier = choose('ky');
    await choose('ja');
    release();
    await earlier;

    expect(stored.langCode).toBe('ja');
    expect(provider.getTranslationFn().code).toBe('ja');
  });

  it('does not let an earlier choice that got no pack be stored over a later one', async () => {
    let release!: () => void;
    const wait = new Promise<void>((resolve) => {
      release = resolve;
    });
    callApi.mockImplementation((_: string, { langCode }: { langCode: string }) => (
      langCode === 'ja'
        ? Promise.resolve({ langPack: { Back: 'ja' } })
        : wait.then(() => undefined)
    ));
    const { stored, choose } = await chooseLikeTheScreens();

    const earlier = choose('ky');
    await choose('ja');
    release();
    await earlier;

    expect(stored.langCode).toBe('ja');
  });

  it('uses otherValue when `one` is selected for a count other than 1 and omits a placeholder (tl)', async () => {
    serve({
      tl: {
        'LastSeen.MinutesAgo': {
          oneValue: 'one-fixed',
          otherValue: '%@ other',
        },
      },
    });
    const lang = await load('tl');

    expect(lang('LastSeen.MinutesAgo', 1)).toBe('one-fixed');
    [0, 2, 3, 4, 5, 21].forEach((amount) => {
      expect(lang('LastSeen.MinutesAgo', amount)).toBe(`${amount} other`);
    });
  });

  it.each(['bn', 'hi', 'pt', 'si', 'vi'])(
    'uses otherValue for 0 in %s when `one` omits a placeholder',
    async (langCode) => {
      serve({
        [langCode]: {
          'LastSeen.MinutesAgo': {
            oneValue: 'one-fixed',
            otherValue: '%@ other',
          },
        },
      });
      const lang = await load(langCode);

      expect(lang('LastSeen.MinutesAgo', 0)).toBe('0 other');
      // Whether Vietnamese has the form `one` depends on the version of the language data
      const isOne = new Intl.PluralRules(langCode).select(1) === 'one';
      expect(lang('LastSeen.MinutesAgo', 1)).toBe(isOne ? 'one-fixed' : '1 other');
      expect(lang('LastSeen.MinutesAgo', 2)).toBe('2 other');
    },
  );

  it('keeps oneValue in Russian when it contains a placeholder for 1 and 21', async () => {
    serve({
      ru: {
        Participants: {
          oneValue: '%d one',
          fewValue: '%d few',
          manyValue: '%d many',
          otherValue: '%d other',
        },
      },
    });
    const lang = await load('ru');

    expect(lang('Participants', 1)).toBe('1 one');
    expect(lang('Participants', 21)).toBe('21 one');
  });
});
