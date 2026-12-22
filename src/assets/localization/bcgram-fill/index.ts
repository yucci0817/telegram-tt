import type { CachedLangData } from '../../../api/types';

import { buildStringsPack } from '../../../util/data/readFallbackStrings';

/**
 * BCGram: our strings for the holes of an official (server) language pack.
 * Optional `<code>.strings` files in this folder, same format as ../bcgram, only the missing keys needed.
 * They are read after the official pack and before English.
 * Each official language also carries the words of the first screen here (taken from the official pack): the
 * official pack arrives seconds after the screen is drawn, and until then this file is all there is.
 * Kept apart from ../bcgram on purpose: a file there would replace the official pack altogether.
 */
const LOADERS = import.meta.glob<string>('./*.strings', { query: '?raw', import: 'default' });

export async function loadBcgramFillData(langCode: string): Promise<CachedLangData | undefined> {
  const loader = LOADERS[`./${langCode}.strings`];
  if (!loader) return undefined;

  return buildStringsPack(await loader(), {
    langCode, name: langCode, nativeName: langCode, pluralCode: langCode,
  });
}
