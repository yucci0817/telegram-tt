import type { ApiOldLangPack } from '../../../api/types';

/**
 * BCGram: translations shipped with the build for strings the old provider shows and a language pack
 * from the server may lack. A file holds old keys only, with placeholders in the order the old provider fills them.
 */
const LOADERS = import.meta.glob<ApiOldLangPack>('./*.json', { import: 'default' });

export async function loadBcgramOldPack(langCode: string): Promise<ApiOldLangPack | undefined> {
  const loader = LOADERS[`./${langCode.replace(/-raw$/, '')}.json`];
  if (!loader) return undefined;

  try {
    return await loader();
  } catch (err) {
    // The server's strings are still usable without ours
    return undefined;
  }
}
