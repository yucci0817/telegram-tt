import type { OldLangFn } from '../../hooks/useOldLang';
import type { LangFn, RegularLangFnParameters } from './types';

import { getEnglishString } from '.';

/**
 * BCGram: for screen texts that only the old provider translates, and it reads the server alone.
 * The official translation wins. Without one the new provider answers: its pack, our files, then English.
 */
export default function translateOfficialFirst(
  lang: LangFn, oldLang: OldLangFn, oldKey: string, params: RegularLangFnParameters, oldValue?: string,
) {
  if (!oldLang.isEnglishSubstitute) {
    const official = oldLang(oldKey, oldValue);
    // A missing string comes back as the key itself, an untranslated one as English
    if (official !== oldKey && official !== getEnglishString(params.key, params.variables)) return official;
  }

  return lang.withRegular(params);
}
