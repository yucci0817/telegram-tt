import * as langProvider from '../util/oldLangProvider';
import useEffectOnce from './useEffectOnce';
import useForceUpdate from './useForceUpdate';

export type OldLangFn = langProvider.LangFn;
/**
 * @deprecated
 */
const useOldLang = (): OldLangFn => {
  const forceUpdate = useForceUpdate();

  const translationFn = langProvider.getTranslationFn();

  useEffectOnce(() => {
    const unsubscribe = langProvider.addCallback(forceUpdate);
    // The pack may arrive between the first render and this subscription; without this check the raw keys stay
    if (langProvider.getTranslationFn() !== translationFn) forceUpdate();

    return unsubscribe;
  });

  return translationFn;
};

export default useOldLang;
