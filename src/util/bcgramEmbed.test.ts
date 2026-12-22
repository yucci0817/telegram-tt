import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  window.matchMedia ||= () => (
    { matches: false, addEventListener() {}, addListener() {} } as unknown as MediaQueryList
  );
  window.CSS ||= { supports: () => false } as unknown as typeof CSS;
});

vi.mock('../api/gramjs', () => ({ callApi: vi.fn() }));
vi.mock('./folderManager', () => ({ getOrderedIds: () => [] }));

const parent = { postMessage: vi.fn() };

async function openInside(parentUrl: string) {
  vi.spyOn(document, 'referrer', 'get').mockReturnValue(parentUrl);
  const { setGlobal } = await import('../global');
  const { INITIAL_GLOBAL_STATE, INITIAL_TAB_STATE } = await import('../global/initialState');
  const { getCurrentTabId } = await import('./establishMultitabRole');
  const global = { ...INITIAL_GLOBAL_STATE, byTabId: { [getCurrentTabId()]: INITIAL_TAB_STATE } };
  setGlobal(global);
  const { initBcgramEmbedBridge } = await import('./bcgramEmbed');
  initBcgramEmbedBridge();
}

describe('the pages that may talk to BCGram', () => {
  beforeEach(() => {
    vi.resetModules();
    parent.postMessage.mockReset();
    document.documentElement.classList.add('embed-chat');
    vi.stubGlobal('parent', parent);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([
    'https://bc.aasiaa.jp', 'https://bridgecore-gray.vercel.app',
  ])('answers %s, and sends to that origin only', async (origin) => {
    await openInside(`${origin}/dashboard/ap`);

    const targets = parent.postMessage.mock.calls.map(([, target]) => target);
    expect(parent.postMessage).toHaveBeenCalledWith({ type: 'bcgram:ready' }, origin);
    expect(new Set(targets)).toEqual(new Set([origin]));
  });

  it.each([
    'http://bc.aasiaa.jp', 'https://bc.aasiaa.jp.example.com', 'https://x.bc.aasiaa.jp', 'https://aasiaa.jp',
    'https://bc.aasiaa.jp:8443',
  ])('stays silent inside %s and does not listen to it', async (origin) => {
    const listen = vi.spyOn(window, 'addEventListener');
    await openInside(`${origin}/dashboard/ap`);

    expect(parent.postMessage).not.toHaveBeenCalled();
    expect(listen.mock.calls.some(([type]) => type === 'message')).toBe(false);
  });

  describe('with the list of parents from the browser', () => {
    const PARENT = 'https://bc.aasiaa.jp';
    const OWN_ADDRESS = 'https://bcgram.example/?embed=chat';

    function setAncestorOrigins(ancestorOrigins?: string[]) {
      vi.stubGlobal('location', { ...window.location, ancestorOrigins });
    }

    it.each([
      ['on the first load', `${PARENT}/dashboard/ap`],
      ['after the frame has reloaded itself', OWN_ADDRESS],
    ])('answers the direct parent %s', async (_, referrer) => {
      setAncestorOrigins([PARENT]);
      await openInside(referrer);

      expect(parent.postMessage).toHaveBeenCalledWith({ type: 'bcgram:ready' }, PARENT);
    });

    it.each(['https://other.example', 'null'])('stays silent inside %s, whatever the referrer says', async (direct) => {
      setAncestorOrigins([direct, PARENT]);
      await openInside(`${PARENT}/dashboard/ap`);

      expect(parent.postMessage).not.toHaveBeenCalled();
    });

    it('goes by the referrer in a browser without that list', async () => {
      setAncestorOrigins(undefined);
      await openInside(`${PARENT}/dashboard/ap`);

      expect(parent.postMessage).toHaveBeenCalledWith({ type: 'bcgram:ready' }, PARENT);
    });

    it('does nothing when not embedded', async () => {
      vi.stubGlobal('parent', window);
      const listen = vi.spyOn(window, 'addEventListener');
      setAncestorOrigins([]);
      await openInside(`${PARENT}/dashboard/ap`);

      expect(listen.mock.calls.some(([type]) => type === 'message')).toBe(false);
    });
  });

  it('drops a message whose sender is not the page it was opened from', async () => {
    const listen = vi.spyOn(window, 'addEventListener');
    await openInside('https://bc.aasiaa.jp/dashboard/ap');
    const receive = listen.mock.calls.find(([type]) => type === 'message')![1] as (event: unknown) => void;
    parent.postMessage.mockReset();

    ['https://x.bc.aasiaa.jp', 'http://bc.aasiaa.jp', 'https://aasiaa.jp'].forEach((origin) => {
      receive({ origin, source: parent, data: { type: 'bcgram:startCall' } });
    });
    receive({ origin: 'https://bc.aasiaa.jp', source: window, data: { type: 'bcgram:startCall' } });
    expect(parent.postMessage).not.toHaveBeenCalled();

    receive({ origin: 'https://bc.aasiaa.jp', source: parent, data: { type: 'bcgram:startCall' } });
    expect(parent.postMessage).toHaveBeenCalledWith(expect.anything(), 'https://bc.aasiaa.jp');
  });
});
