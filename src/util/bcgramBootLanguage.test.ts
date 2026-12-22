import { describe, expect, it } from 'vitest';

import { type BootLanguageInput, resolveBootLanguage } from './bcgramBootLanguage';

const fresh: BootLanguageInput = { language: 'en' };

describe('BCGram boot language: the 26 BridgeCore languages', () => {
  it.each([
    ['ja', 'ja', 'shipped'],
    ['en', 'en', 'official'],
    ['zh-hans', 'zh-hans', 'official'],
    ['zh-hant', 'zh-hant', 'official'],
    ['ko', 'ko', 'official'],
    ['vi', 'vi', 'shipped'],
    ['id', 'id', 'official'],
    ['th', 'th', 'shipped'],
    ['my', 'my', 'shipped'],
    ['km', 'km', 'shipped'],
    ['ne', 'ne', 'shipped'],
    ['si', 'si', 'shipped'],
    ['bn', 'bn', 'shipped'],
    ['hi', 'hi', 'shipped'],
    ['mn', 'mn', 'shipped'],
    ['uz', 'uz', 'shipped'],
    ['ur', 'ur', 'shipped'],
    ['ta', 'ta', 'shipped'],
    ['tl', 'tl', 'shipped'],
    ['ms', 'ms', 'official'],
    ['lo', 'lo', 'shipped'],
    ['ky', 'ky', 'shipped'],
    ['kk', 'kk', 'official'],
    ['ru', 'ru', 'official'],
    ['pt', 'pt', 'shipped'],
    ['tet', 'tet', 'shipped'],
  ])('?hl=%s opens in %s (%s)', (hl, language, source) => {
    expect(resolveBootLanguage({ ...fresh, hl })).toMatchObject({ language, source });
  });

  it('ignores the case of the code', () => {
    expect(resolveBootLanguage({ ...fresh, hl: 'zh-Hans' }).language).toBe('zh-hans');
  });
});

describe('BCGram boot language: missing and unknown ?hl=', () => {
  it.each([undefined, ''])('no ?hl= (%s) is Japanese', (hl) => {
    expect(resolveBootLanguage({ ...fresh, hl })).toMatchObject({ language: 'ja', source: 'default' });
  });

  it.each(['xx', 'zh', 'jp'])('unknown ?hl=%s is English', (hl) => {
    expect(resolveBootLanguage({ ...fresh, hl })).toMatchObject({ language: 'en', source: 'fallback' });
  });
});

describe('BCGram boot language: picked by hand', () => {
  const picked: BootLanguageInput = { language: 'ko', wasLanguageSetManually: true, lastBootHl: 'vi' };

  it('stays when opened again with the same ?hl=', () => {
    expect(resolveBootLanguage({ ...picked, hl: 'vi' })).toMatchObject({
      language: 'ko', wasLanguageSetManually: true, lastBootHl: 'vi',
    });
  });

  it('gives way when ?hl= changed, and stays given way on the next opening', () => {
    const next = resolveBootLanguage({ ...picked, hl: 'th' });
    expect(next).toMatchObject({ language: 'th', wasLanguageSetManually: false, lastBootHl: 'th' });
    expect(resolveBootLanguage({ ...next, hl: 'th' }).language).toBe('th');
  });

  it('stays on an opening without ?hl= and the last ?hl= is remembered', () => {
    expect(resolveBootLanguage(picked)).toMatchObject({ language: 'ko', lastBootHl: 'vi' });
  });

  it('stays on the first opening after the update, when no last ?hl= is stored yet', () => {
    expect(resolveBootLanguage({ ...picked, lastBootHl: undefined, hl: 'th' })).toMatchObject({
      language: 'ko', wasLanguageSetManually: true, lastBootHl: 'th',
    });
  });

  it('records ?hl= on an ordinary opening', () => {
    expect(resolveBootLanguage({ ...fresh, hl: 'vi' }).lastBootHl).toBe('vi');
  });
});
