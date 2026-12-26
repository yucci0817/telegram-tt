import {
  addLocalizationCallback,
  getTranslationFn,
  type LangFn,
} from '../util/localization';
import useEffectOnce from './useEffectOnce';
import useForceUpdate from './useForceUpdate';

const useLang = (): LangFn => {
  const forceUpdate = useForceUpdate();

  const translationFn = getTranslationFn();

  useEffectOnce(() => {
    const unsubscribe = addLocalizationCallback(forceUpdate);
    // The pack may arrive between the first render and this subscription; without this check the raw keys stay
    if (getTranslationFn() !== translationFn) forceUpdate();

    return unsubscribe;
  });

  return translationFn;
};

export default useLang;
