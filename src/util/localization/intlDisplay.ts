import { BCGRAM_LANGUAGES } from '../../assets/localization/bcgram';

// Chromium has no complete DisplayNames / ListFormat data for these ten languages:
// - my, mn, ne, si, km, lo, ky, tet fall back to the browser's own locale for all three;
// - kk and uz silently return the browser's own region names even though resolvedOptions().locale
//   reports kk/uz, and return raw language codes except self; uz also falls back to the browser's
//   own locale for ListFormat.
// Use browser-independent fallbacks (local native/English names, English DisplayNames, or basic
// comma-separated list formatting) instead.
const UNSUPPORTED_INTL_DISPLAY_LANGUAGES = new Set([
  'my', 'mn', 'ne', 'si', 'km', 'lo', 'ky', 'tet', 'kk', 'uz',
]);

const FALLBACK_INTL_LOCALE = 'en';

function normalizeBaseCode(langCode: string) {
  return langCode.toLowerCase().replace(/-raw$/, '').split('-')[0];
}

function normalizePackCode(langCode: string) {
  return langCode.toLowerCase().replace(/-raw$/, '');
}

export function isUnsupportedIntlDisplayLanguage(langCode: string) {
  return UNSUPPORTED_INTL_DISPLAY_LANGUAGES.has(normalizeBaseCode(langCode));
}

export function shouldUseBasicListFormat(langCode: string) {
  return isUnsupportedIntlDisplayLanguage(langCode);
}

/**
 * Locale tag safe to pass to `Intl.DisplayNames`.
 * Accepts a `LangFn`-like object so `rawCode` is checked first (Tetum uses `code: 'en'` for plural
 * rules, so checking `code` alone would miss it).
 */
export function getSafeIntlDisplayLocale(lang: string | { code?: string; rawCode?: string }) {
  const rawCode = typeof lang === 'string'
    ? lang
    : (lang.rawCode || lang.code || FALLBACK_INTL_LOCALE);
  if (isUnsupportedIntlDisplayLanguage(rawCode)) {
    return FALLBACK_INTL_LOCALE;
  }
  const preferred = typeof lang === 'string'
    ? lang
    : (lang.code || rawCode);
  return preferred.replace(/-raw$/i, '') || FALLBACK_INTL_LOCALE;
}

export function createSafeDisplayNames(
  lang: string | { code?: string; rawCode?: string },
  type: 'language' | 'region',
) {
  const locale = getSafeIntlDisplayLocale(lang);
  try {
    return new Intl.DisplayNames([locale], { type });
  } catch (e) {
    return new Intl.DisplayNames([FALLBACK_INTL_LOCALE], { type });
  }
}

export function getSafeLanguageDisplayName(
  targetLangCode: string,
  displayLang: string | { code?: string; rawCode?: string },
) {
  const rawDisplay = typeof displayLang === 'string'
    ? displayLang
    : (displayLang.rawCode || displayLang.code || FALLBACK_INTL_LOCALE);
  const normTarget = normalizePackCode(targetLangCode);
  const baseTarget = normalizeBaseCode(targetLangCode);

  if (isUnsupportedIntlDisplayLanguage(rawDisplay) && normalizeBaseCode(rawDisplay) === baseTarget) {
    return BCGRAM_LANGUAGES[normTarget]?.nativeName
      || BCGRAM_LANGUAGES[baseTarget]?.nativeName
      || targetLangCode;
  }

  const displayNames = createSafeDisplayNames(rawDisplay, 'language');
  const name = displayNames.of(targetLangCode);
  if (!name || name.toLowerCase() === normTarget) {
    return BCGRAM_LANGUAGES[normTarget]?.name
      || BCGRAM_LANGUAGES[baseTarget]?.name
      || name
      || targetLangCode;
  }

  return name;
}

export function getSafeLanguageNativeName(targetLangCode: string) {
  const normTarget = normalizePackCode(targetLangCode);
  const baseTarget = normalizeBaseCode(targetLangCode);

  if (isUnsupportedIntlDisplayLanguage(targetLangCode)) {
    return BCGRAM_LANGUAGES[normTarget]?.nativeName
      || BCGRAM_LANGUAGES[baseTarget]?.nativeName
      || targetLangCode;
  }

  return createSafeDisplayNames(targetLangCode, 'language').of(targetLangCode)
    || BCGRAM_LANGUAGES[normTarget]?.nativeName
    || targetLangCode;
}
