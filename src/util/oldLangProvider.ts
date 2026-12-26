import { getGlobal } from '../global';

import type { ApiOldLangPack, ApiOldLangString } from '../api/types';
import type { LangCode, TimeFormat } from '../types';

import {
  LANG_CACHE_NAME, LANG_PACKS,
} from '../config';
import { selectSharedSettings } from '../global/selectors/sharedState';
import { callApi } from '../api/gramjs';
import * as cacheApi from './cacheApi';
import { createCallbackManager } from './callbacks';
import { loadAndChangeLanguage } from './localization';
import { formatInteger } from './textFormat';

import { BCGRAM_LANGUAGES } from '../assets/localization/bcgram';
import { loadBcgramOldPack } from '../assets/localization/bcgram-old';

const FALLBACK_LANG_CODE = 'en';

export interface LangFn {
  (key: string, value?: any, format?: 'i', pluralValue?: number): string;

  isRtl?: boolean;
  // BCGram: the server has no pack for this language, these are its English strings
  isEnglishSubstitute?: boolean;
  code?: LangCode;
  langName?: string;
  timeFormat?: TimeFormat;
}

const SUBSTITUTION_REGEX = /%\d?\$?[sdf@]/g;
const HAS_SUBSTITUTION_REGEX = /%\d?\$?[sdf@]/;
// BCGram: the callers of the other strings pass values in the order of the English text, not by number
const NUMBERED_KEYS = new Set(['Of', 'formatDateAtTime']);
const PLURAL_OPTIONS = ['value', 'zeroValue', 'oneValue', 'twoValue', 'fewValue', 'manyValue', 'otherValue'] as const;
// Some rules edited from https://github.com/eemeli/make-plural/blob/master/packages/plurals/cardinals.js
const PLURAL_RULES = {
  /* eslint-disable @stylistic/max-len */
  en: (n: number) => (n !== 1 ? 6 : 2),
  ar: (n: number) => (n === 0 ? 1 : n === 1 ? 2 : n === 2 ? 3 : n % 100 >= 3 && n % 100 <= 10 ? 4 : n % 100 >= 11 ? 5 : 6),
  be: (n: number) => {
    const s = String(n).split('.');
    const t0 = Number(s[0]) === n;
    const n10 = t0 ? Number(s[0].slice(-1)) : 0;
    const n100 = t0 ? Number(s[0].slice(-2)) : 0;
    return n10 === 1 && n100 !== 11
      ? 2
      : (n10 >= 2 && n10 <= 4) && (n100 < 12 || n100 > 14)
        ? 4
        : (t0 && n10 === 0) || (n10 >= 5 && n10 <= 9) || (n100 >= 11 && n100 <= 14)
          ? 5
          : 6;
  },
  ca: (n: number) => (n !== 1 ? 6 : 2),
  cs: (n: number) => {
    const s = String(n).split('.');
    const i = Number(s[0]);
    const v0 = !s[1];
    return n === 1 && v0 ? 2 : (i >= 2 && i <= 4) && v0 ? 4 : !v0 ? 5 : 6;
  },
  de: (n: number) => (n !== 1 ? 6 : 2),
  es: (n: number) => (n !== 1 ? 6 : 2),
  fa: (n: number) => (n > 1 ? 6 : 2),
  fi: (n: number) => (n !== 1 ? 6 : 2),
  fr: (n: number) => (n > 1 ? 6 : 2),
  id: () => 0,
  kk: (n: number) => (n !== 1 ? 6 : 2),
  it: (n: number) => (n !== 1 ? 6 : 2),
  hr: (n: number) => {
    const s = String(n).split('.');
    const i = s[0];
    const f = s[1] || '';
    const v0 = !s[1];
    const i10 = Number(i.slice(-1));
    const i100 = Number(i.slice(-2));
    const f10 = Number(f.slice(-1));
    const f100 = Number(f.slice(-2));
    return (v0 && i10 === 1 && i100 !== 11) || (f10 === 1 && f100 !== 11) ? 2
      : (v0 && (i10 >= 2 && i10 <= 4) && (i100 < 12 || i100 > 14)) || ((f10 >= 2 && f10 <= 4) && (f100 < 12 || f100 > 14)) ? 4
        : 6;
  },
  hu: (n: number) => (n > 1 ? 6 : 2),
  ko: () => 0,
  ms: () => 0,
  nb: (n: number) => (n > 1 ? 6 : 2),
  nl: (n: number) => (n !== 1 ? 6 : 2),
  pl: (n: number) => (n === 1 ? 2 : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 4 : 5),
  'pt-br': (n: number) => (n > 1 ? 6 : 2),
  ru: (n: number) => (n % 10 === 1 && n % 100 !== 11 ? 2 : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 4 : 5),
  sk: (n: number) => {
    const s = String(n).split('.');
    const i = Number(s[0]);
    const v0 = !s[1];
    return n === 1 && v0 ? 2 : (i >= 2 && i <= 4) && v0 ? 4 : !v0 ? 5 : 6;
  },
  sr: (n: number) => {
    const s = String(n).split('.');
    const i = s[0];
    const f = s[1] || '';
    const v0 = !s[1];
    const i10 = Number(i.slice(-1));
    const i100 = Number(i.slice(-2));
    const f10 = Number(f.slice(-1));
    const f100 = Number(f.slice(-2));
    return (v0 && i10 === 1 && i100 !== 11) || (f10 === 1 && f100 !== 11) ? 2
      : (v0 && (i10 >= 2 && i10 <= 4) && (i100 < 12 || i100 > 14)) || ((f10 >= 2 && f10 <= 4) && (f100 < 12 || f100 > 14)) ? 4
        : 6;
  },
  tr: (n: number) => (n > 1 ? 6 : 2),
  uk: (n: number) => (n % 10 === 1 && n % 100 !== 11 ? 2 : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 4 : 5),
  uz: (n: number) => (n > 1 ? 6 : 2),
  'zh-hans': () => 6,
  'zh-hant': () => 6,
  /* eslint-enable @stylistic/max-len */
};

const cache = new Map<string, string>();

let langPack: ApiOldLangPack | undefined;

const {
  addCallback,
  removeCallback,
  runCallbacks,
} = createCallbackManager();

export { addCallback, removeCallback };

let currentLangCode: string | undefined;
let requestedLangCode: string | undefined;
// Counts the calls that came with a callback: those are a person's choice, and the callback stores it
let lastChoice = 0;
// The server had no pack for the current language, so strings that are not ours are English
let isUsingEnglishSubstitute = false;
// Plural strings that came from our own files, see `processTranslation`
const bundledPlurals = new WeakSet<object>();
let currentTimeFormat: TimeFormat | undefined;

function createLangFn() {
  return (key: string, value?: any, format?: 'i', pluralValue?: number) => {
    if (value !== undefined) {
      const cacheValue = Array.isArray(value) ? JSON.stringify(value) : value;
      const cached = cache.get(`${key}_${cacheValue}_${format}${pluralValue ? `_${pluralValue}` : ''}`);
      if (cached) {
        return cached;
      }
    }

    const langString = langPack?.[key];
    if (!langString) {
      return key;
    }

    return processTranslation(langString, key, value, format, pluralValue);
  };
}

let translationFn: LangFn = createLangFn();

/**
 * @deprecated Do not translate inside non-reactive contexts. Pass parameters to the component instead
 */
export function oldTranslate(...args: Parameters<LangFn>) {
  return translationFn(...args);
}

export function getTranslationFn(): LangFn {
  return translationFn;
}

// An empty object (`{}`) is still truthy, so a cache entry or server response with no strings
// must be treated the same as "no pack" - otherwise it silently skips `fetchRemote` and the
// English fallback below, and every key renders as its raw key name instead of real text.
function isUsableOldLangPack(pack: unknown): pack is ApiOldLangPack {
  return Boolean(pack) && typeof pack === 'object' && Object.keys(pack as object).length > 0;
}

/**
 * @deprecated Migrate to `changeLanguage` in `util/localization.ts` instead
 */
export async function oldSetLanguage(langCode: LangCode, callback?: NoneToVoidFunction) {
  loadAndChangeLanguage(langCode, true);
  requestedLangCode = langCode;
  const choice = callback ? ++lastChoice : undefined;
  // An older choice must not be stored over a newer one, which reports back itself
  const reportBack = () => {
    if (choice === lastChoice) callback?.();
  };
  if (langPack && langCode === currentLangCode) {
    if (callback) {
      callback();
    }

    return;
  }

  const cachedLangPack = await cacheApi.fetch(LANG_CACHE_NAME, langCode, cacheApi.Type.Json);
  let newLangPack = isUsableOldLangPack(cachedLangPack) ? cachedLangPack : undefined;
  let isEnglishSubstitute = false;
  if (!newLangPack) {
    if (cachedLangPack) {
      // Cached pack exists but has no usable strings (e.g. a stale empty `{}`). Remove it so
      // future loads retry `fetchRemote` instead of hitting this dead entry again.
      await cacheApi.remove(LANG_CACHE_NAME, langCode);
    }

    newLangPack = await fetchRemote(langCode);
    if (!newLangPack) {
      // A language BCGram ships itself has no pack on the server. Fall back to the server's
      // English pack so untranslated keys still show real text instead of the raw key name.
      // `fetchRemote` fetches/caches under its own `langCode` argument (here `en`), never under
      // the originally requested `langCode`, so this substitution can't shadow a real pack for
      // this language if the server adds one later.
      newLangPack = langCode !== FALLBACK_LANG_CODE ? await fetchRemote(FALLBACK_LANG_CODE) : undefined;
      isEnglishSubstitute = true;
      if (!newLangPack) {
        // Even English is unavailable. `loadAndChangeLanguage` above has already switched the
        // app to the bundled one, so report back - the caller clears its loading state in the
        // callback. Nothing is set here, so a later call asks the server again.
        reportBack();

        return;
      }
    }
  }

  const bundledPack = await loadBcgramOldPack(langCode);
  if (bundledPack) {
    newLangPack = addBundledStrings(newLangPack, bundledPack, isEnglishSubstitute);
  }

  // Another language was asked for while this one was loading
  if (requestedLangCode !== langCode) {
    reportBack();

    return;
  }

  cache.clear();

  currentLangCode = langCode;
  langPack = newLangPack;
  isUsingEnglishSubstitute = isEnglishSubstitute;
  document.documentElement.lang = langCode;

  const global = getGlobal();
  const { languages, timeFormat } = selectSharedSettings(global);
  const langInfo = languages?.find((lang) => lang.langCode === langCode);
  translationFn = createLangFn();
  translationFn.isEnglishSubstitute = isEnglishSubstitute;
  translationFn.isRtl = Boolean(langInfo?.isRtl || BCGRAM_LANGUAGES[langCode]?.isRtl);
  translationFn.code = langCode.replace('-raw', '') as LangCode;
  translationFn.langName = langInfo?.nativeName;
  translationFn.timeFormat = timeFormat;

  if (callback) {
    callback();
  }

  runCallbacks();
}

export function setTimeFormat(timeFormat: TimeFormat) {
  if (timeFormat && timeFormat === currentTimeFormat) {
    return;
  }

  currentTimeFormat = timeFormat;
  translationFn.timeFormat = timeFormat;

  runCallbacks();
}

/**
 * BCGram: adds our translations where the language's own pack has no string. An English substitute
 * is not the language's own pack, so ours replace its strings. The result is never cached: the cache
 * holds server packs only, so a changed file takes effect on the next load.
 */
function addBundledStrings(
  pack: ApiOldLangPack, bundledPack: ApiOldLangPack, isEnglishSubstitute: boolean,
) {
  const result: ApiOldLangPack = { ...pack };

  Object.entries(bundledPack).forEach(([key, value]) => {
    if (!isEnglishSubstitute && result[key]) return;

    result[key] = value;
    if (typeof value === 'object') {
      bundledPlurals.add(value);
    }
  });

  return result;
}

async function fetchRemote(langCode: string): Promise<ApiOldLangPack | undefined> {
  const remote = await callApi('oldFetchLangPack', { sourceLangPacks: LANG_PACKS, langCode });
  if (remote && isUsableOldLangPack(remote.langPack)) {
    await cacheApi.save(LANG_CACHE_NAME, langCode, remote.langPack);
    return remote.langPack;
  }

  return undefined;
}

function getCurrentPluralLangCode() {
  return currentLangCode?.replace('-raw', '') || FALLBACK_LANG_CODE;
}

function getPluralOption(amount: number) {
  const langCode = getCurrentPluralLangCode();
  const optionIndex = PLURAL_RULES[langCode as keyof typeof PLURAL_RULES]
    ? PLURAL_RULES[langCode as keyof typeof PLURAL_RULES](amount)
    : 0;

  return PLURAL_OPTIONS[optionIndex];
}

// BCGram: for strings that `PLURAL_RULES` can't read
function getIntlPluralOption(langCode: string, amount: number) {
  try {
    const rules = new Intl.PluralRules(BCGRAM_LANGUAGES[langCode]?.pluralCode || langCode);
    return `${rules.select(amount)}Value` as const;
  } catch (err) {
    // A custom pack's code may not be a valid locale
    return 'otherValue';
  }
}

function processTemplate(template: string, value: any, isNumbered: boolean) {
  value = Array.isArray(value) ? value : [value];
  if (isNumbered) {
    return template.replace(SUBSTITUTION_REGEX, (token) => String(value[Number(token[1]) - 1] ?? ''));
  }

  const translationSlices = template.split(SUBSTITUTION_REGEX);
  const initialValue = translationSlices.shift();

  return translationSlices.reduce((result, str, index) => {
    return `${result}${String(value[index] ?? '')}${str}`;
  }, initialValue || '');
}

// BCGram: locales such as tl (0, 2, 3, 5, ...) and bn/hi/pt/si/vi (0) select `one` for counts other than 1;
// when `one` has no placeholder and hardcodes "1", fall back to `other`.
function pickPluralTemplate(
  langString: Exclude<ApiOldLangString, string>,
  option: (typeof PLURAL_OPTIONS)[number],
  amount: number | undefined,
) {
  const picked = (langString as Record<string, string | undefined>)[option];
  if (
    option === 'oneValue' && amount !== 1
    && picked && !HAS_SUBSTITUTION_REGEX.test(picked) && langString.otherValue
  ) {
    return langString.otherValue;
  }

  return picked || langString.otherValue;
}

function processTranslation(
  langString: ApiOldLangString | undefined, key: string, value?: any, format?: 'i', pluralValue?: number,
) {
  const isBundled = typeof langString === 'object' && bundledPlurals.has(langString);
  const isEnglish = isUsingEnglishSubstitute && !isBundled;
  const langCode = isEnglish ? FALLBACK_LANG_CODE : getCurrentPluralLangCode();
  // BCGram: our strings, the English substitute and languages without a rule use `Intl.PluralRules`
  const shouldUseIntl = isBundled || isEnglish || !Object.hasOwn(PLURAL_RULES, langCode);
  const amount: number | undefined = pluralValue ?? (typeof value === 'number' ? value : undefined);

  let template: string | undefined;
  if (typeof langString === 'string') {
    template = langString;
  } else if (shouldUseIntl) {
    const option = amount !== undefined ? getIntlPluralOption(langCode, amount) : 'otherValue';
    // `value` is the form of older cached strings
    template = langString && (pickPluralTemplate(langString, option, amount) || (langString as any).value);
  } else {
    const option = amount !== undefined ? getPluralOption(amount) : 'value';
    template = option === 'value'
      // Support cached older `langString` interface
      // BCGram: server plural strings have no `value`, only the plural forms
      ? (typeof langString === 'object' ? (langString as any).value || langString.otherValue : langString)
      : typeof langString === 'object'
        ? pickPluralTemplate(langString, option, amount)
        : undefined;
  }

  if (!template?.trim()) {
    const parts = key.split('.');

    return parts[parts.length - 1];
  }

  if (value !== undefined) {
    const formattedValue = format === 'i' ? formatInteger(value) : value;
    const result = processTemplate(template, formattedValue, NUMBERED_KEYS.has(key));
    const cacheValue = Array.isArray(value) ? JSON.stringify(value) : value;
    cache.set(`${key}_${cacheValue}_${format}${pluralValue ? `_${pluralValue}` : ''}`, result);
    return result;
  }

  return template;
}
