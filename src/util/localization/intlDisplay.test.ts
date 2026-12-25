import { describe, expect, it } from 'vitest';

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

describe('intlDisplay', () => {
  it.each(UNSUPPORTED)('treats %s as unsupported by Chromium DisplayNames/ListFormat', (code) => {
    expect(isUnsupportedIntlDisplayLanguage(code)).toBe(true);
    expect(shouldUseBasicListFormat(code)).toBe(true);
    expect(getSafeIntlDisplayLocale(code)).toBe('en');
    expect(getSafeIntlDisplayLocale({ code: 'en', rawCode: code })).toBe('en');
    expect(createSafeDisplayNames(code, 'region').resolvedOptions().locale).toBe('en');
    expect(createSafeDisplayNames(code, 'language').resolvedOptions().locale).toBe('en');
  });

  it.each(SUPPORTED)('keeps %s as its own DisplayNames/ListFormat locale', (code) => {
    expect(isUnsupportedIntlDisplayLanguage(code)).toBe(false);
    expect(shouldUseBasicListFormat(code)).toBe(false);
    expect(getSafeIntlDisplayLocale(code)).toBe(code);
    expect(getSafeIntlDisplayLocale({ code, rawCode: `${code}-raw` })).toBe(`${code}-raw`);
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
