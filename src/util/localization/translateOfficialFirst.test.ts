import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { RegularLangFnParameters } from './types';

import readStrings from '../data/readStrings';

import fallback from '../../assets/localization/fallback.strings?raw';

const callApi = vi.hoisted(() => {
  // jsdom has no matchMedia or CSS, and the import chain asks for it while loading
  window.matchMedia ||= () => (
    { matches: false, addEventListener() {}, addListener() {} } as unknown as MediaQueryList
  );
  window.CSS ||= { supports: () => false } as unknown as typeof CSS;
  return vi.fn();
});

vi.mock('../../api/gramjs', () => ({ callApi }));
vi.mock('../../global/selectors/sharedState', () => ({ selectSharedSettings: () => ({}) }));
vi.mock('../cacheApi', () => ({ fetch: vi.fn(), save: vi.fn(), remove: vi.fn(), Type: {} }));
vi.mock('../browser/idb', () => ({ MAIN_IDB_STORE: { get: vi.fn(), set: vi.fn() } }));
vi.mock('../browser/multitab', () => ({ notifyLangpackUpdate: vi.fn() }));
vi.mock('../establishMultitabRole', () => ({
  initialEstablishmentPromise: Promise.resolve(),
  isCurrentTabMaster: () => true,
}));

const FILES = import.meta.glob<string>(
  '../../assets/localization/bcgram*/*.strings', { query: '?raw', import: 'default', eager: true },
);
const bundled = (folder: string, code: string) => (
  readStrings(FILES[`../../assets/localization/${folder}/${code}.strings`])
);
const english = readStrings(fallback);

const BOT = 'Helper';
// [key of the old provider, its value, what the new provider is asked for]
const TEXTS: [string, string | undefined, RegularLangFnParameters][] = [
  ['lng_bot_allow_write_title', undefined, { key: 'BotAllowWriteTitle' }],
  ['lng_bot_allow_write', undefined, { key: 'BotAllowWriteDescription', variables: { bot: BOT } }],
  ['lng_bot_close_warning_title', undefined, { key: 'BotCloseWarningTitle' }],
  ['lng_bot_close_warning', undefined, { key: 'BotCloseWarning' }],
  ['lng_bot_close_warning_sure', undefined, { key: 'BotCloseWarningSure' }],
  ['BotRemoveFromMenuTitle', undefined, { key: 'BotRemoveFromMenuTitle' }],
  ['BotRemoveFromMenu', BOT, { key: 'BotRemoveFromMenu', variables: { user: BOT } }],
  ['PermissionNoLocationPosition', undefined, { key: 'PermissionNoLocationPosition' }],
  ['lng_launch_svg_warning', undefined, { key: 'LaunchSvgWarning' }],
  ['lng_launch_exe_dont_ask', undefined, { key: 'LaunchExeDontAsk' }],
  ['lng_info_bot_title', undefined, { key: 'BotInfoImageAlt' }],
];

const fill = (value: string) => value.replace(/\{(bot|user)\}/, BOT);
const expected = (strings: Record<string, string>) => TEXTS.map(([, , { key }]) => fill(strings[key]));

type Packs = Record<string, Record<string, string>>;

/** Shows every text after picking `langCode`, with the given old packs on the server */
async function show(langCode: string, oldPacks: Packs) {
  callApi.mockImplementation((method: string, args: { langCode: string }) => {
    const pack = oldPacks[args.langCode];
    if (method === 'oldFetchLangPack') return Promise.resolve(pack && { langPack: pack });
    // The new packs of an official language hold none of these keys
    if (method === 'fetchLanguage') {
      return Promise.resolve({ langCode: args.langCode, pluralCode: args.langCode, name: '', nativeName: '' });
    }
    if (method === 'fetchLangPack') return Promise.resolve({ version: 1, strings: {} });
    return Promise.resolve(undefined);
  });

  const localization = await import('.');
  const oldProvider = await import('../oldLangProvider');
  const { default: translateOfficialFirst } = await import('./translateOfficialFirst');
  await localization.initLocalization(langCode, true);
  await oldProvider.oldSetLanguage(langCode as never);
  // The English file is read in the background
  await vi.waitFor(() => expect(localization.getEnglishString('LaunchExeDontAsk')).toBeDefined());

  return TEXTS.map(([oldKey, oldValue, params]) => translateOfficialFirst(
    localization.getTranslationFn(), oldProvider.getTranslationFn(), oldKey, params, oldValue,
  ));
}

// English as the old packs word it: `%1$s` where our files say `{user}`
const oldEnglish = Object.fromEntries(TEXTS.map(([oldKey, , { key }]) => [oldKey, english[key]]));
oldEnglish.BotRemoveFromMenu = english.BotRemoveFromMenu.replace('{user}', '%1$s');
oldEnglish.lng_bot_allow_write = 'Do you want to allow this bot to send you messages?';
oldEnglish.lng_info_bot_title = 'Bot Info';

const officialPack = Object.fromEntries(TEXTS.map(([oldKey]) => [oldKey, `official ${oldKey}`]));
officialPack.BotRemoveFromMenu = 'official %1$s';
const officialTexts = TEXTS.map(([oldKey]) => (
  oldKey === 'BotRemoveFromMenu' ? `official ${BOT}` : `official ${oldKey}`
));

const BUNDLED = 'bn hi km ky lo mn my ne pt si ta tet th tl ur uz vi'.split(' ');

describe('texts of the old provider', () => {
  beforeEach(() => {
    vi.resetModules();
    callApi.mockReset();
  });

  it.each(BUNDLED)('are our own %s ones when the server has no pack for it', async (langCode) => {
    expect(await show(langCode, { en: oldEnglish })).toEqual(expected(bundled('bcgram', langCode)));
  });

  it.each(['th', 'ja', 'uz'])('are the official %s ones when the server has them', async (langCode) => {
    expect(await show(langCode, { [langCode]: officialPack, en: oldEnglish })).toEqual(officialTexts);
  });

  it('are our own when the server answers with English under the code of a bundled language', async () => {
    const texts = await show('lo', { lo: oldEnglish });
    const ours = expected(bundled('bcgram', 'lo'));
    // Two English texts of the old packs differ from ours, so they cannot be told from a translation
    const differs = ['lng_bot_allow_write', 'lng_info_bot_title'];
    TEXTS.forEach(([oldKey], i) => {
      expect(texts[i]).toBe(differs.includes(oldKey) ? oldEnglish[oldKey] : ours[i]);
    });
  });

  it('are the official ones of a language from the server', async () => {
    expect(await show('de', { de: officialPack, en: oldEnglish })).toEqual(officialTexts);
  });

  it('take our holes file, else English, for what an official pack lacks', async () => {
    const texts = await show('ru', { ru: { lng_launch_exe_dont_ask: 'official' } });
    const ours = bundled('bcgram-fill', 'ru');
    expect(texts).toEqual(TEXTS.map(([oldKey, , { key }]) => (
      oldKey === 'lng_launch_exe_dont_ask' ? 'official' : fill(ours[key] || english[key])
    )));
    expect(ours.BotAllowWriteDescription).toBeDefined();
  });

  it('are English when English is picked', async () => {
    const texts = await show('en', { en: oldEnglish });
    const own = expected(english);
    TEXTS.forEach(([oldKey], i) => {
      const isOldWording = ['lng_bot_allow_write', 'lng_info_bot_title'].includes(oldKey);
      expect(texts[i]).toBe(isOldWording ? oldEnglish[oldKey] : own[i]);
    });
  });

  it('are English for a language with no translation anywhere', async () => {
    expect(await show('de', { de: { Other: 'x' } })).toEqual(expected(english));
  });
});
