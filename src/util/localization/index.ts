import type { TeactNode } from '../../lib/teact/teact';

import type {
  ApiLanguage,
  CachedLangData,
  LangPack,
  LangPackStringValue,
} from '../../api/types';
import type { TimeFormat } from '../../types';
import type { LangKey, LangVariable } from '../../types/language';
import {
  type AdvancedLangFnOptions,
  type AdvancedLangFnOptionsWithPlural,
  type AdvancedLangFnParameters,
  areAdvancedLangFnOptions,
  isDeletedLangString,
  isPluralLangString,
  type LangFn,
  type LangFnOptions,
  type LangFnOptionsWithPlural,
  type LangFnParameters,
  type LangFormatters,
  type RegularLangFnParameters,
} from './types';

import { DEBUG, FORCE_FALLBACK_LANG, LANG_PACK } from '../../config';
import { callApi } from '../../api/gramjs';
import renderText, { type TextFilter } from '../../components/common/helpers/renderText';
import { IS_INTL_LIST_FORMAT_SUPPORTED } from '../browser/globalEnvironment';
import { MAIN_IDB_STORE } from '../browser/idb';
import { getBasicListFormat } from '../browser/intlListFormat';
import { notifyLangpackUpdate } from '../browser/multitab';
import { createCallbackManager } from '../callbacks';
import readFallbackStrings from '../data/readFallbackStrings';
import { initialEstablishmentPromise, isCurrentTabMaster } from '../establishMultitabRole';
import { omit, unique } from '../iteratees';
import { replaceInStringsWithTeact } from '../replaceWithTeact';
import { fastRaf } from '../schedulers';
import { resetDateFormatCache } from './dateFormat';
import { createSafeDisplayNames, shouldUseBasicListFormat } from './intlDisplay';

import Deferred from '../Deferred';
import LimitedMap from '../primitives/LimitedMap';

import { isBcgramLanguage, loadBcgramLangData } from '../../assets/localization/bcgram';
import { loadBcgramFillData } from '../../assets/localization/bcgram-fill';
import initialStrings from '../../assets/localization/initialStrings';

const FALLBACK_LANG_CODE = 'en';
const LANGPACK_STORE_PREFIX = 'langpack-';
const FORMATTERS_FALLBACK_LANG = FALLBACK_LANG_CODE;
const HAS_PLACEHOLDER_REGEX = /\{[^{}]+\}/;

// BCGram: BridgeCore says `zh-hans`, the server's pack may only be known as `zh-hans-raw`. Tried in order.
const SERVER_LANG_CODES: Record<string, string[]> = {
  'zh-hans': ['zh-hans-raw', 'zh-hans'],
  'zh-hant': ['zh-hant-raw', 'zh-hant'],
};

const STRING_CACHE_LIMIT = 400;
const TRANSLATION_CACHE = new LimitedMap<string, string>(STRING_CACHE_LIMIT);

let language: ApiLanguage | undefined;
let formatters: LangFormatters | undefined;

let langPack: LangPack | undefined;
let fallbackLangPack: LangPack | undefined;
// BCGram: our strings for the holes of the current official pack
let fillLangPack: LangPack | undefined;
let currentTimeFormat: TimeFormat = '24h';

let translationFn = createTranslationFn();

const {
  addCallback,
  removeCallback,
  runCallbacks,
} = createCallbackManager();

let areCallbacksScheduled = false;
function scheduleCallbacks() {
  if (areCallbacksScheduled) return;
  areCallbacksScheduled = true;
  fastRaf(() => {
    runCallbacks();
    areCallbacksScheduled = false;
  });
}

const localizationReady = new Deferred<void>();

function loadCachedLangData(langCode: string) {
  return MAIN_IDB_STORE.get<CachedLangData>(`${LANGPACK_STORE_PREFIX}${langCode}`);
}

function cacheLangData(data: CachedLangData) {
  notifyLangpackUpdate(data.language.langCode);
  return MAIN_IDB_STORE.set(`${LANGPACK_STORE_PREFIX}${data.language.langCode}`, data);
}

let fallbackLoadPromise: Promise<CachedLangData> | undefined;
async function loadFallbackPack() {
  if (fallbackLangPack || fallbackLoadPromise) return;
  fallbackLoadPromise = readFallbackStrings();
  const fallbackData = await fallbackLoadPromise;
  fallbackLangPack = fallbackData.langPack;

  TRANSLATION_CACHE.clear();

  if (!language) {
    updateLanguage(fallbackData.language);
  } else {
    translationFn = createTranslationFn();
    scheduleCallbacks();
  }
}

async function fetchDifference() {
  // BCGram: our own packs have no version on the server, so asking for a difference either
  // returns nothing or overwrites the bundled strings. Stop here for them.
  if (langPack && isBcgramLanguage(langPack.langCode)) return;

  if (!langPack || !language) {
    if (DEBUG) {
      // eslint-disable-next-line no-console
      console.warn('[Localization] Trying to fetch difference without loaded data');
    }
    return;
  }

  await initialEstablishmentPromise;
  if (!isCurrentTabMaster()) return;

  const result = await callApi('fetchLangDifference', {
    langPack: LANG_PACK,
    langCode: langPack.langCode,
    fromVersion: langPack.version,
  });
  if (!result) return;

  applyLangPackDifference(result.version, result.strings, result.keysToRemove);
}

export function applyLangPackDifference(
  version: number, strings: Record<string, LangPackStringValue>, keysToRemove: string[],
) {
  if (!langPack || !language || version === langPack.version) return;

  const newLangPack = {
    ...langPack,
    version,
    strings: {
      ...omit(langPack.strings, keysToRemove),
      ...strings,
    },
  };
  updateLangPack(newLangPack);

  cacheLangData({
    langPack: newLangPack,
    language,
  });
  scheduleCallbacks();
}

async function loadFillPack(langCode: string) {
  // A pack picked from the server's list may carry the `-raw` suffix; our file does not
  return (await loadBcgramFillData(langCode.replace(/-raw$/, '')))?.langPack;
}

function updateFillPack(newFillPack: LangPack | undefined) {
  fillLangPack = newFillPack;
  TRANSLATION_CACHE.clear();
}

function updateLanguage(newLang: ApiLanguage) {
  language = newLang;

  createFormatters();

  translationFn = createTranslationFn();

  scheduleCallbacks();
}

function updateDocumentLanguage(newLang: ApiLanguage) {
  document.documentElement.lang = newLang.baseLangCode || newLang.langCode;
}

function createFormatters() {
  if (!language) return;
  const intlLocale = getIntlLocale().replace(/-raw$/i, '') || FORMATTERS_FALLBACK_LANG;
  const rawLangCode = language.langCode || FORMATTERS_FALLBACK_LANG;
  const listFormatFallback = getBasicListFormat();

  function createListFormat(lang: string, type: 'conjunction' | 'disjunction', checkLang = lang) {
    if (!IS_INTL_LIST_FORMAT_SUPPORTED || shouldUseBasicListFormat(checkLang)) {
      return listFormatFallback;
    }
    return new Intl.ListFormat(lang, { type });
  }

  try {
    formatters = {
      pluralRules: new Intl.PluralRules(intlLocale),
      region: createSafeDisplayNames({ code: intlLocale, rawCode: rawLangCode }, 'region'),
      conjunction: createListFormat(intlLocale, 'conjunction', rawLangCode),
      disjunction: createListFormat(intlLocale, 'disjunction', rawLangCode),
      number: new Intl.NumberFormat(intlLocale),
      preciseNumber: new Intl.NumberFormat(intlLocale, {
        minimumFractionDigits: 0,
        maximumFractionDigits: 10,
      }),
    };
  } catch (e) {
    // eslint-disable-next-line no-console
    console.warn('Failed to create formatters:', e);
    formatters = {
      pluralRules: new Intl.PluralRules(FORMATTERS_FALLBACK_LANG),
      region: createSafeDisplayNames(FORMATTERS_FALLBACK_LANG, 'region'),
      conjunction: createListFormat(FORMATTERS_FALLBACK_LANG, 'conjunction'),
      disjunction: createListFormat(FORMATTERS_FALLBACK_LANG, 'disjunction'),
      number: new Intl.NumberFormat(FORMATTERS_FALLBACK_LANG),
      preciseNumber: new Intl.NumberFormat(FORMATTERS_FALLBACK_LANG, {
        minimumFractionDigits: 0,
        maximumFractionDigits: 10,
      }),
    };
  }

  resetDateFormatCache();
}

function updateLangPack(newLangPack: LangPack) {
  langPack = newLangPack;

  TRANSLATION_CACHE.clear();

  scheduleCallbacks();
}

// BCGram: resolved once the words that need no server are in place, so the first screen is not drawn in English
export const bootStringsReady = new Deferred();

export async function initLocalization(langCode: string, canLoadFromServer?: boolean) {
  try {
    await initBootLocalization(langCode, canLoadFromServer);
  } finally {
    bootStringsReady.resolve();
  }
}

async function initBootLocalization(langCode: string, canLoadFromServer?: boolean) {
  if (language) return;

  // BCGram: same reason as in `changeLanguage` - read our own packs from the build, not the cache.
  if (isBcgramLanguage(langCode)) {
    await loadAndChangeLanguage(langCode);
    loadFallbackPack();
    translationFn = createTranslationFn();
    scheduleCallbacks();
    localizationReady.resolve();
    return;
  }

  const cachedData = await loadCachedLangData(langCode);
  if (cachedData) {
    langPack = cachedData.langPack;
    language = cachedData.language;
    createFormatters();
    updateDocumentLanguage(language);
    updateFillPack(await loadFillPack(langCode));

    fetchDifference();
  } else if (canLoadFromServer) {
    // The official pack takes seconds to arrive, or never does: our file speaks until then
    updateFillPack(await loadFillPack(langCode));
    // Screen readers pick the voice by this, so it has to follow the words on the page
    if (fillLangPack) document.documentElement.lang = langCode;
    translationFn = createTranslationFn();
    scheduleCallbacks();
    bootStringsReady.resolve();
    await loadAndChangeLanguage(langCode);
  }

  // Always start loading fallback pack in the background. Some languages may not have every string translated.
  loadFallbackPack();

  translationFn = createTranslationFn();
  scheduleCallbacks();
  localizationReady.resolve();
}

export async function refreshFromCache(langCode: string) {
  if (isCurrentTabMaster()) return;

  const cachedData = await loadCachedLangData(langCode);
  if (cachedData) {
    updateFillPack(await loadFillPack(langCode));
    updateLangPack(cachedData.langPack);
    updateLanguage(cachedData.language);
  }
}

export async function loadAndChangeLanguage(langCode: string, shouldCheckCache?: boolean) {
  if (shouldCheckCache) { // Can be removed when old lang provider is phased out. Cache is checked in `initLocalization`.
    const cachedData = await loadCachedLangData(langCode);
    if (cachedData) {
      return changeLanguage(cachedData.language);
    }
  }

  // BCGram: a language we ship ourselves never goes to the server.
  // This is the boot path - `initLocalization` lands here when nothing is cached yet.
  const localData = await loadBcgramLangData(langCode);
  if (localData) {
    updateFillPack(undefined);
    updateLangPack(localData.langPack);
    updateLanguage(localData.language);
    updateDocumentLanguage(localData.language);
    await cacheLangData(localData);
    return undefined;
  }

  await initialEstablishmentPromise;
  if (!isCurrentTabMaster()) return undefined;

  let remoteLanguage: ApiLanguage | undefined;
  for (const serverCode of SERVER_LANG_CODES[langCode] || [langCode]) {
    remoteLanguage = await callApi('fetchLanguage', {
      langPack: LANG_PACK,
      langCode: serverCode,
    });
    if (remoteLanguage) break;
  }

  if (!remoteLanguage) {
    if (DEBUG) {
      // eslint-disable-next-line no-console
      console.warn('Failed to fetch language', langCode);
    }
    return undefined;
  }

  // Keep our code as the identity (settings, cache), remember the server's one for requests
  if (remoteLanguage.langCode !== langCode) {
    remoteLanguage = { ...remoteLanguage, langCode, serverLangCode: remoteLanguage.langCode };
  }

  return changeLanguage(remoteLanguage);
}

export function requestLangPackDifference(langCode: string) {
  if (language?.langCode !== langCode && langPack?.langCode !== langCode) return;
  fetchDifference();
}

export async function changeLanguage(newLanguage: ApiLanguage) {
  if (langPack && language?.langCode === newLanguage.langCode) return;

  // BCGram: our own packs are read from the build every time, ahead of the cache.
  // The cache is keyed by language code alone, so a cached pack would keep being served after the
  // bundled .strings is replaced. There is no network call to save here, so reading the file wins.
  // This is also the half that runs when the operator picks the language in Settings - wiring only
  // the boot path in `loadAndChangeLanguage` would leave this one asking the server for a pack
  // that does not exist there.
  if (isBcgramLanguage(newLanguage.langCode)) {
    const localData = await loadBcgramLangData(newLanguage.langCode);
    if (!localData) return;
    updateFillPack(undefined);
    updateLangPack(localData.langPack);
    updateLanguage(localData.language);
    updateDocumentLanguage(localData.language);
    await cacheLangData(localData); // written for other tabs to read; never read back here
    return;
  }

  const newFillPack = await loadFillPack(newLanguage.langCode);
  const cachedData = await loadCachedLangData(newLanguage.langCode);
  if (cachedData) {
    updateFillPack(newFillPack);
    updateLangPack(cachedData.langPack);
    updateLanguage(cachedData.language);

    fetchDifference();
  } else {
    await initialEstablishmentPromise;
    if (!isCurrentTabMaster()) return;
    const serverCode = newLanguage.serverLangCode || newLanguage.langCode;
    const remoteLangPack = await callApi('fetchLangPack', {
      langPack: LANG_PACK,
      langCode: serverCode,
    });
    if (!remoteLangPack) {
      // eslint-disable-next-line no-console
      console.warn('Failed to fetch lang pack');
      return;
    }

    updateFillPack(newFillPack);
    updateLangPack({
      langCode: serverCode,
      version: remoteLangPack.version,
      strings: remoteLangPack.strings,
    });
    updateLanguage(newLanguage);

    cacheLangData({
      langPack: langPack!,
      language: newLanguage,
    });
  }

  updateDocumentLanguage(newLanguage);

  scheduleCallbacks();
}

function createTranslationFn(): LangFn {
  const fn: LangFn = ((
    key: LangKey,
    variables: LangFnParameters['variables'],
    options: LangFnOptions | AdvancedLangFnOptions | undefined,
  ) => {
    if (options && areAdvancedLangFnOptions(options)) {
      return processTranslationAdvanced(key, variables as Record<string, TeactNode>, options);
    }
    return processTranslation(key, variables as Record<string, string | number>, options);
  }) as LangFn;
  fn.rawCode = language?.langCode || FORMATTERS_FALLBACK_LANG;
  fn.isRtl = language?.isRtl;
  fn.code = language?.pluralCode || FORMATTERS_FALLBACK_LANG;
  fn.timeFormat = currentTimeFormat;
  fn.with = ({ key, variables, options }: LangFnParameters) => {
    if (options && areAdvancedLangFnOptions(options)) {
      return processTranslationAdvanced(key, variables as Record<string, TeactNode | undefined>, options);
    }
    return processTranslation(key, variables as Record<string, LangVariable>, options);
  };
  fn.withRegular = ({ key, variables, options }: RegularLangFnParameters) => {
    return processTranslation(key, variables, options);
  };
  fn.withAdvanced = ({ key, variables, options }: AdvancedLangFnParameters) => {
    return processTranslationAdvanced(key, variables, options);
  };
  fn.region = (code: string) => formatters?.region.of(code);
  fn.conjunction = (list: string[]) => formatters?.conjunction.format(list) || list.join(', ');
  fn.disjunction = (list: string[]) => formatters?.disjunction.format(list) || list.join(', ');
  fn.number = (value: number) => formatters?.number.format(value) || String(value);
  fn.preciseNumber = (value: number) => formatters?.preciseNumber.format(value) || String(value);
  fn.internalFormatters = formatters!;
  fn.languageInfo = language;
  return fn;
}

export function getTranslationFn(): LangFn {
  return translationFn;
}

export function setTimeFormat(timeFormat: TimeFormat) {
  if (timeFormat === currentTimeFormat) {
    return;
  }

  currentTimeFormat = timeFormat;
  resetDateFormatCache();
  translationFn = createTranslationFn();
  scheduleCallbacks();
}

function getIntlLocale(languageInfo = language) {
  return languageInfo?.pluralCode || FORMATTERS_FALLBACK_LANG;
}

function getString(langKey: LangKey, count: number) {
  const shouldForceFallback = FORCE_FALLBACK_LANG && language?.langCode === FALLBACK_LANG_CODE;
  // BCGram: our file, then the official pack, then English
  let langPackStringValue = !shouldForceFallback
    ? fillLangPack?.strings[langKey] || langPack?.strings[langKey] : undefined;

  if (!langPackStringValue && !fallbackLangPack) {
    loadFallbackPack();
  }

  if (!langPackStringValue || isDeletedLangString(langPackStringValue)) {
    langPackStringValue = fallbackLangPack?.strings[langKey];
  }
  langPackStringValue ||= initialStrings[langKey];

  if (!langPackStringValue || isDeletedLangString(langPackStringValue)) return undefined;

  const pluralSuffix = formatters?.pluralRules.select(count) || 'other';

  let string: string | undefined;
  if (isPluralLangString(langPackStringValue)) {
    const picked = langPackStringValue[pluralSuffix];
    // Locales such as tl (0, 2, 3, 5, ...) and bn/hi/pt/si/vi (0) select `one` for counts other than 1;
    // when `one` has no placeholder and hardcodes "1", fall back to `other`.
    string = (
      pluralSuffix === 'one' && count !== 1
      && picked && !HAS_PLACEHOLDER_REGEX.test(picked) && langPackStringValue.other
    ) ? langPackStringValue.other : (picked || langPackStringValue.other);
  } else {
    string = langPackStringValue;
  }

  return string;
}

function processTranslation(
  langKey: LangKey,
  variables?: Record<string, LangVariable | RegularLangFnParameters>,
  options?: LangFnOptions | LangFnOptionsWithPlural,
): string {
  const isCacheable = !options?.withNodes;
  const cacheKey = isCacheable ? `${langKey}-${JSON.stringify(variables)}-${JSON.stringify(options)}` : undefined;
  if (cacheKey) {
    if (TRANSLATION_CACHE.has(cacheKey)) {
      return TRANSLATION_CACHE.get(cacheKey)!;
    }
  }

  const pluralValue = options && 'pluralValue' in options ? Number(options.pluralValue) : 0;
  const string = getString(langKey, pluralValue);

  if (!string) return langKey;

  const variableEntries = variables ? Object.entries(variables) : [];
  const finalString = variableEntries.reduce((result, [key, value]) => {
    if (value === undefined) return result;
    if (typeof value === 'object') { // Allow recursive variables in basic `lang.with`
      value = processTranslation(value.key, value.variables, value.options);
    }

    const valueAsString = Number.isFinite(value) ? formatters!.number.format(value as number) : String(value);
    return result.replaceAll(`{${key}}`, valueAsString);
  }, string);

  if (cacheKey) {
    TRANSLATION_CACHE.set(cacheKey, finalString);
  }

  return finalString;
}

function processTranslationAdvanced(
  langKey: LangKey,
  variables?: Record<string, TeactNode | undefined>,
  options?: AdvancedLangFnOptions | AdvancedLangFnOptionsWithPlural,
): TeactNode {
  const pluralValue = options && 'pluralValue' in options ? Number(options.pluralValue) : 0;
  const string = getString(langKey, pluralValue);
  if (!string) return langKey;

  const variableEntries = variables ? Object.entries(variables) : [];

  let tempResult: TeactNode = string;
  if (options?.specialReplacement) {
    const specialReplacements = Object.entries(options.specialReplacement);
    tempResult = specialReplacements.reduce((acc, [key, value]) => {
      return replaceInStringsWithTeact(acc, key, value);
    }, tempResult as TeactNode);
  }

  const withRenderText = options?.withNodes;

  if (withRenderText) {
    const initialFilters: TextFilter[] = options.withMarkdown ? ['simple_markdown', 'emoji'] : ['emoji'];

    const filters = unique([...initialFilters, ...options.renderTextFilters || []]);

    const tempResultArray = Array.isArray(tempResult) ? tempResult : [tempResult];
    return tempResultArray.flatMap((curr: TeactNode) => {
      if (typeof curr !== 'string') {
        return curr;
      }

      return renderText(curr, filters, {
        markdownPostProcessor: (part: string) => {
          return variableEntries.reduce((result, [key, value]): TeactNode => {
            if (value === undefined) return result;

            const preparedValue = Number.isFinite(value) ? formatters!.number.format(value as number) : value;
            return replaceInStringsWithTeact(result, `{${key}}`, renderText(preparedValue));
          }, part as TeactNode);
        },
      });
    });
  }

  return variableEntries.reduce((result, [key, value]): TeactNode => {
    if (value === undefined) return result;

    const preparedValue = Number.isFinite(value) ? formatters!.number.format(value as number) : value;
    return replaceInStringsWithTeact(result, `{${key}}`, renderText(preparedValue));
  }, tempResult);
}

/** BCGram: the English text of a string, to tell an untranslated server string apart */
export function getEnglishString(key: LangKey, variables?: object) {
  const value = fallbackLangPack?.strings[key];
  if (typeof value !== 'string') return undefined;

  return Object.entries(variables || {}).reduce((result, [name, variable]) => (
    result.replaceAll(`{${name}}`, String(variable))
  ), value);
}

export const localizationReadyPromise = localizationReady.promise;

export {
  addCallback as addLocalizationCallback,
  removeCallback as removeLocalizationCallback,
};

export type {
  LangFn,
  LangFnParameters,
  RegularLangFnParameters,
  AdvancedLangFnParameters,
};
