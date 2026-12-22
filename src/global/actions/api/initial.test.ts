import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { SharedSettings } from '../../types';

// How long the browser database takes, and how long the shared worker takes to answer
const delays = vi.hoisted(() => ({ database: 0, worker: 0 }));

vi.hoisted(() => {
  window.matchMedia ||= () => (
    { matches: false, addEventListener() {}, addListener() {} } as unknown as MediaQueryList
  );
  window.CSS ||= { supports: () => false } as unknown as typeof CSS;
});

vi.mock('../../../api/gramjs', () => ({ callApi: vi.fn(), callApiLocal: vi.fn(), initApi: vi.fn() }));
vi.mock('../../../util/cacheApi', async (importOriginal) => ({
  ...await importOriginal(), clear: vi.fn(), fetch: vi.fn(), save: vi.fn(), remove: vi.fn(),
}));
vi.mock('../../../util/passcode', () => ({ clearEncryptedSession: vi.fn() }));
vi.mock('../../../util/wallpaperStorage', () => ({ clearWallpaperBlobs: vi.fn() }));
vi.mock('../../../util/browser/idb', () => {
  const store = new Map<string, unknown>();
  const later = <T>(value: T) => new Promise<T>((resolve) => {
    setTimeout(() => resolve(value), delays.database);
  });
  return {
    MAIN_IDB_STORE: {
      get: (key: string) => later(store.get(key)),
      set: (key: string, value: unknown) => later(store.set(key, value)),
      del: (key: string) => later(store.delete(key)),
    },
  };
});

type Listener = (event: { data: unknown }) => void;

// The real worker script, behind ports that deliver after `delays.worker`
async function startSharedWorker() {
  await import('../../shared/sharedState.worker');
  const connect = (window as unknown as { onconnect: (e: { ports: unknown[] }) => void }).onconnect;
  const deliver = (callback: () => void) => setTimeout(callback, delays.worker);

  vi.stubGlobal('SharedWorker', class {
    port: unknown;

    constructor() {
      let listener: Listener | undefined;
      const workerSide = {
        onmessage: undefined as Listener | undefined,
        start() {},
        postMessage(data: unknown) {
          const copy = structuredClone(data);
          deliver(() => listener?.({ data: copy }));
        },
      };
      this.port = {
        start() {},
        close() { listener = undefined; },
        addEventListener(_: string, callback: Listener) { listener = callback; },
        removeEventListener() { listener = undefined; },
        postMessage(data: unknown) {
          const copy = structuredClone(data);
          deliver(() => workerSide.onmessage!({ data: copy }));
        },
      };
      connect({ ports: [workerSide] });
    }
  });
}

const settle = () => new Promise((resolve) => {
  setTimeout(resolve, 300);
});

// A signed-in tab with `previous` settings, then the reset that follows a logout
async function logOut(previous: Partial<SharedSettings>, pickedLater?: Partial<SharedSettings>) {
  await startSharedWorker();
  await import('../../init');
  await import('./initial');
  const { getActions, getGlobal, setGlobal } = await import('../..');
  const { INITIAL_GLOBAL_STATE } = await import('../../initialState');
  const { updateSharedSettings } = await import('../../reducers');

  let global = updateSharedSettings({ ...INITIAL_GLOBAL_STATE, byTabId: {} }, previous);
  setGlobal(global);
  // The worker now holds the settings the tab started with
  getActions().init({ isMasterTab: true });
  await settle();
  // Picked on the login screen: a never saved state is not passed on to the worker
  if (pickedLater) {
    global = getGlobal();
    global = updateSharedSettings(global, pickedLater);
    setGlobal(global);
  }

  getActions().reset();
  await settle();
  global = getGlobal();
  return global.sharedState.settings;
}

describe.each([
  ['answers before the settings are rebuilt', { database: 20, worker: 0 }],
  ['answers after the settings are rebuilt', { database: 0, worker: 30 }],
])('the language after logging out, when the shared worker %s', (_, timing) => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
    localStorage.clear();
    Object.assign(delays, timing);
    window.history.replaceState(undefined, '', '/?hl=vi&embed=chat');
  });

  it('is the one of `?hl=`', async () => {
    const settings = await logOut({ language: 'vi', wasLanguageSetManually: false, lastBootHl: 'vi' });

    expect(settings).toMatchObject({ language: 'vi', wasLanguageSetManually: false, lastBootHl: 'vi' });
  });

  it('is the one chosen by hand', async () => {
    const settings = await logOut({ language: 'ko', wasLanguageSetManually: true, lastBootHl: 'vi' });

    expect(settings).toMatchObject({ language: 'ko', wasLanguageSetManually: true, lastBootHl: 'vi' });
  });

  it('is the one chosen by hand on the login screen, which the worker has not heard of', async () => {
    const settings = await logOut(
      { language: 'vi', wasLanguageSetManually: false, lastBootHl: 'vi' },
      { language: 'ko', wasLanguageSetManually: true },
    );

    expect(settings).toMatchObject({ language: 'ko', wasLanguageSetManually: true, lastBootHl: 'vi' });
  });

  it('is the one of `?hl=` again once that has changed', async () => {
    const settings = await logOut({ language: 'ko', wasLanguageSetManually: true, lastBootHl: 'th' });

    expect(settings).toMatchObject({ language: 'vi', wasLanguageSetManually: false, lastBootHl: 'vi' });
  });
});

describe('rebuilding the state after a reset', () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
    delays.database = 0;
    window.history.replaceState(undefined, '', '/?hl=vi&embed=chat');
  });

  it('takes nothing but the language from before', async () => {
    const { initGlobal } = await import('../../../util/init');
    const { getGlobal } = await import('../..');
    const { INITIAL_GLOBAL_STATE } = await import('../../initialState');
    const { updateSharedSettings } = await import('../../reducers');
    const previous = updateSharedSettings({ ...INITIAL_GLOBAL_STATE, currentUserId: '777', byTabId: {} }, {
      language: 'ko', wasLanguageSetManually: true, lastBootHl: 'vi', messageTextSize: 24,
    });

    await initGlobal(true, previous);

    const global = getGlobal();
    expect(global.currentUserId).toBeUndefined();
    expect(global.sharedState.settings).toEqual({
      ...INITIAL_GLOBAL_STATE.sharedState.settings,
      language: 'ko',
      wasLanguageSetManually: true,
      lastBootHl: 'vi',
    });
  });
});
