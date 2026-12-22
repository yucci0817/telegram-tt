import '../all';

import { describe, expect, it, vi } from 'vitest';

import type { ApiUser } from '../../../api/types';

import { getCurrentTabId } from '../../../util/establishMultitabRole';
import { getActions, getGlobal, setGlobal } from '../../index';
import { INITIAL_GLOBAL_STATE, INITIAL_TAB_STATE } from '../../initialState';
import { selectTabState } from '../../selectors';

const callApi = vi.hoisted(() => {
  window.matchMedia = () => ({
    matches: false, addEventListener: () => {}, addListener: () => {}, removeEventListener: () => {},
  }) as unknown as MediaQueryList;
  window.CSS = { supports: () => false } as unknown as typeof CSS;
  return vi.fn((..._args: unknown[]) => Promise.resolve(undefined));
});

vi.mock('../../../api/gramjs', async (importOriginal) => ({
  ...await importOriginal<object>(),
  callApi,
}));

// jsdom has no IndexedDB
vi.mock('idb-keyval', () => ({
  createStore: () => undefined,
  get: () => Promise.resolve(undefined),
  getMany: () => Promise.resolve([]),
  set: () => Promise.resolve(),
  setMany: () => Promise.resolve(),
  del: () => Promise.resolve(),
  delMany: () => Promise.resolve(),
  keys: () => Promise.resolve([]),
  values: () => Promise.resolve([]),
  entries: () => Promise.resolve([]),
  clear: () => Promise.resolve(),
}));

const BOT = {
  id: '42', type: 'userTypeBot', isBot: true, firstName: 'Bot', usernames: [{ username: 'somebot', isActive: true }],
} as unknown as ApiUser;

describe('a link with a start parameter', () => {
  it('does not send it to a bot the user has not started', async () => {
    const tabId = getCurrentTabId();
    let global = getGlobal();
    global = {
      ...global,
      ...INITIAL_GLOBAL_STATE,
      users: { ...INITIAL_GLOBAL_STATE.users, byId: { [BOT.id]: BOT }, fullInfoById: { [BOT.id]: {} } },
      chats: {
        ...INITIAL_GLOBAL_STATE.chats,
        byId: { [BOT.id]: { id: BOT.id, type: 'chatTypePrivate', title: 'Bot', usernames: BOT.usernames } },
      },
      byTabId: { [tabId]: { ...INITIAL_TAB_STATE, id: tabId, isMasterTab: true } },
    } as any;
    setGlobal(global);

    getActions().openChatByUsername({ username: 'somebot', startParam: 'abc', tabId });
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(callApi.mock.calls.map(([name]) => name)).not.toContain('startBot');
    global = getGlobal();
    expect(selectTabState(global, tabId).pendingBotStart).toEqual({ botId: BOT.id, param: 'abc' });
  });

  // The call `bcgramEmbed.ts` makes for `bcgram:openChat` from the parent page
  it('still opens a chat at once when there is no start parameter', async () => {
    const tabId = getCurrentTabId();
    getActions().openChat({ id: undefined, tabId });
    await new Promise((resolve) => setTimeout(resolve, 50));
    callApi.mockClear();

    getActions().openChatByUsername({ username: 'somebot', tabId });
    await new Promise((resolve) => setTimeout(resolve, 300));

    const global = getGlobal();
    const { messageLists, pendingBotStart } = selectTabState(global, tabId);
    expect(messageLists[messageLists.length - 1]?.chatId).toBe(BOT.id);
    expect(pendingBotStart).toBeUndefined();
    expect(callApi.mock.calls.map(([name]) => name)).not.toContain('startBot');
  });
});
