import type { TimeFormat } from '../../types';

// Chromium has no date names for the first eight and shows the browser's own language instead;
// for the last two it prints months as "M12". All ten get digits only.
const NUMERIC_DATE_LANGUAGES = new Set(['my', 'mn', 'ne', 'si', 'km', 'lo', 'ky', 'tet', 'kk', 'uz']);

export function isNumericDateLanguage(langCode: string) {
  return NUMERIC_DATE_LANGUAGES.has(langCode.toLowerCase().split('-')[0]);
}

/**
 * The code to format dates with. `lang.code` picks the plural rules and is English for Tetum,
 * so it cannot tell such a language apart.
 */
export function getDateLangCode(lang: { code: string; rawCode: string }) {
  return isNumericDateLanguage(lang.rawCode) ? lang.rawCode : lang.code;
}

export function formatNumericDate(date: Date, noYear?: boolean, noDay?: boolean) {
  const month = padNumber(date.getMonth() + 1);
  return [
    !noYear && String(date.getFullYear()),
    month,
    !noDay && padNumber(date.getDate()),
  ].filter(Boolean).join('-');
}

export function formatNumericTime(date: Date, timeFormat?: TimeFormat, withSeconds?: boolean) {
  const hours = date.getHours();
  const is12h = timeFormat === '12h';
  const marker = is12h ? (hours >= 12 ? '\xa0PM' : '\xa0AM') : ''; // NBSP
  const parts = [is12h ? hours % 12 || 12 : hours, date.getMinutes()];
  if (withSeconds) parts.push(date.getSeconds());

  return `${parts.map(padNumber).join(':')}${marker}`;
}

function padNumber(value: number) {
  return String(value).padStart(2, '0');
}
