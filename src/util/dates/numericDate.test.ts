import {
  afterEach, describe, expect, it, vi,
} from 'vitest';

import type { OldLangFn } from '../../hooks/useOldLang';
import type { TimeFormat } from '../../types';
import type { LangFn } from '../localization';

import { formatDateTime, formatMessageListDate, resetDateFormatCache } from '../localization/dateFormat';
import { getDateLangCode } from './numericDate';
import {
  formatDateTimeToString, formatDateToString, formatFullDate, formatHumanDate,
  formatMonthAndYear, formatPastDatetime, formatRegistrationMonth,
} from './oldDateFormat';

const NUMERIC = ['my', 'mn', 'ne', 'si', 'km', 'lo', 'ky', 'tet', 'kk', 'uz'];
const OTHERS = [
  'en', 'ja', 'vi', 'id', 'ms', 'th', 'tl', 'zh-hans', 'zh-hant', 'ko', 'hi', 'bn', 'ta', 'ur', 'pt', 'ru',
];
const DATE = new Date(2026, 11, 5, 14, 5, 9);
const MIDNIGHT = new Date(2026, 0, 2, 0, 5, 9);

function buildLang(rawCode: string, timeFormat: TimeFormat = '24h') {
  // Tetum borrows the plural rules of English, see `bcgram/index.ts`
  const code = rawCode === 'tet' ? 'en' : rawCode;
  return Object.assign((key: string) => key, { code, rawCode, timeFormat }) as unknown as LangFn;
}

function forbidIntl() {
  const fail = () => {
    throw new Error('The browser was asked to format a date');
  };
  vi.spyOn(Date.prototype, 'toLocaleString').mockImplementation(fail);
  vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(fail);
  vi.spyOn(Intl, 'RelativeTimeFormat').mockImplementation(fail);
}

afterEach(() => {
  vi.restoreAllMocks();
  resetDateFormatCache();
});

describe.each(NUMERIC)('%s never takes a date from the browser', (code) => {
  it('in the old functions', () => {
    forbidIntl();
    const lang = buildLang(code);
    const oldLang = Object.assign((key: string) => key, { code, timeFormat: '24h' }) as unknown as OldLangFn;
    const locale = getDateLangCode(lang);

    expect(formatDateToString(DATE, locale)).toBe('2026-12-05');
    expect(formatDateToString(DATE, locale, true, 'long')).toBe('12-05');
    expect(formatMonthAndYear(oldLang, DATE)).toBe('2026-12');
    expect(formatMonthAndYear(lang, DATE)).toBe('2026-12');
    expect(formatFullDate(lang, DATE)).toBe('2026-12-05');
    expect(formatPastDatetime(lang, DATE.getTime(), DATE.getTime() + 60 * 86400 * 1000)).toBe('AtDateAgo');
    expect(formatHumanDate(oldLang, new Date(2020, 1, 3))).toBe('2020-02-03');
    expect(formatRegistrationMonth(locale, '3.2024')).toBe('2024-03');
    expect(formatDateTimeToString(DATE, locale, true)).toBe('2026-12-05 14:05');
    expect(formatDateTimeToString(DATE, locale)).toBe('2026-12-05 14:05:09');
    expect(formatDateTimeToString(DATE, locale, true, '12h')).toBe('2026-12-05 02:05\xa0PM');
    expect(formatDateTimeToString(MIDNIGHT, locale, true, '12h', true)).toBe('01-02 12:05\xa0AM');
  });

  it('in the new functions', () => {
    forbidIntl();
    const lang = buildLang(code);

    expect(formatDateTime(lang, DATE)).toBe('2026-12-05');
    expect(formatDateTime(lang, DATE, { date: 'long', includeYear: false })).toBe('12-05');
    expect(formatDateTime(lang, DATE, { date: 'long', includeDay: false })).toBe('2026-12');
    expect(formatDateTime(lang, DATE, { weekday: 'long' })).toBe('12-05');
    expect(formatDateTime(lang, DATE, { weekday: 'long', date: 'long' })).toBe('2026-12-05');
    expect(formatDateTime(lang, DATE, { time: 'short' })).toBe('14:05');
    expect(formatDateTime(lang, DATE, { date: 'long', time: 'long' })).toBe('2026-12-05 14:05:09');
    expect(formatDateTime(buildLang(code, '12h'), DATE, { time: 'short' })).toBe('02:05\xa0PM');
    expect(formatMessageListDate(lang, DATE, { anchorDate: new Date(2026, 11, 8) })).toBe('12-05');
    expect(formatMessageListDate(lang, DATE, { anchorDate: new Date(2027, 1, 8) })).toBe('2026-12-05');
  });

  it('for a time that is relative to now', () => {
    forbidIntl();
    const lang = buildLang(code);
    const relative = (anchorDate: Date) => formatDateTime(lang, DATE, { relative: 'auto', anchorDate });

    expect(relative(new Date(2026, 11, 5, 14, 5, 30))).toBe('RightNow');
    expect(relative(new Date(2026, 11, 5, 17, 0))).toBe('2026-12-05 14:05');
    expect(relative(new Date(2026, 11, 9))).toBe('2026-12-05');
  });
});

it.each(OTHERS)('%s keeps the format of its own language', (code) => {
  const lang = buildLang(code);
  const long = { year: 'numeric', month: 'long', day: 'numeric' } as const;

  expect(getDateLangCode(lang)).toBe(code);
  expect(formatDateToString(DATE, code, false, 'long')).toBe(DATE.toLocaleString(code, long));
  expect(formatDateTime(lang, DATE, { date: 'long' })).toBe(new Intl.DateTimeFormat(code, long).format(DATE));
  expect(formatDateTime(lang, DATE, { relative: 'numeric', anchorDate: new Date(2026, 11, 5, 17, 6) }))
    .toBe(new Intl.RelativeTimeFormat(code, { numeric: 'always' }).format(-3, 'hour'));
});
