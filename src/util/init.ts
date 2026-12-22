import type { GlobalState } from '../global/types';

import { IS_MOCKED_CLIENT } from '../config';
import { loadCache, loadCachedSharedState } from '../global/cache';
import {
  getGlobal, setGlobal,
} from '../global/index';
import { INITIAL_GLOBAL_STATE } from '../global/initialState';
import { updatePasscodeSettings, updateSharedSettings } from '../global/reducers';
import { selectSharedSettings } from '../global/selectors/sharedState';
import { resolveBootLanguage } from './bcgramBootLanguage';
import { cloneDeep } from './iteratees';
import { clearStoredSession } from './sessions';

/**
 * BCGram: the language settings that go on after a reset, chosen by the same rules as at boot (`index.tsx`).
 * A reset drops the saved settings, and nothing but these three is to be taken from the previous ones.
 */
export function resolveResetLanguage(global: GlobalState) {
  const { language, wasLanguageSetManually, lastBootHl } = selectSharedSettings(global);
  const { source, ...next } = resolveBootLanguage({
    hl: new URLSearchParams(window.location.search).get('hl') || undefined,
    language,
    wasLanguageSetManually,
    lastBootHl,
  });

  return next;
}

export async function initGlobal(force: boolean = false, prevGlobal?: GlobalState) {
  prevGlobal = prevGlobal || getGlobal();
  if (!force && 'byTabId' in prevGlobal) {
    return;
  }

  const initial = cloneDeep(INITIAL_GLOBAL_STATE);
  const cache = await loadCache(initial);
  let global = cache || initial;
  if (IS_MOCKED_CLIENT) global.auth.state = 'authorizationStateReady';

  const { hasPasscode, isScreenLocked } = global.passcode;
  if (hasPasscode && !isScreenLocked) {
    global = updatePasscodeSettings(global, {
      isScreenLocked: true,
    });

    clearStoredSession();
  }

  if (force) {
    global.byTabId = prevGlobal.byTabId;
  }

  if (!cache) { // Try loading shared state separately
    const storedSharedState = await loadCachedSharedState();
    if (storedSharedState) {
      global.sharedState = storedSharedState;
    }
  }

  // `force` is the start over after a reset
  if (force) {
    global = updateSharedSettings(global, resolveResetLanguage(prevGlobal));
  }

  setGlobal(global);
}
