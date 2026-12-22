import { describe, expect, it, vi } from 'vitest';

import { formatShareText, processDeepLink } from './deeplink';

const actions = vi.hoisted(() => {
  window.matchMedia = () => ({
    matches: false, addEventListener: () => {}, addListener: () => {}, removeEventListener: () => {},
  }) as unknown as MediaQueryList;
  window.CSS = { supports: () => false } as unknown as typeof CSS;
  return { openChatByPhoneNumber: vi.fn() };
});

vi.mock('../global', async (importOriginal) => ({
  ...await importOriginal<object>(),
  getActions: () => actions,
}));

describe('links that open a chat', () => {
  it('never leaves a draft that calls an inline bot by itself', () => {
    expect(formatShareText('@somebot query').text).toBe(' @somebot query');
    expect(formatShareText('https://e.example', '@somebot').text).toBe('https://e.example\n@somebot');
  });

  it('accepts only digits as a phone number', () => {
    processDeepLink('tg://resolve?phone=12345/../x');
    expect(actions.openChatByPhoneNumber).not.toHaveBeenCalled();

    processDeepLink('tg://resolve?phone=%2B12345');
    expect(actions.openChatByPhoneNumber).toHaveBeenCalledWith(expect.objectContaining({ phoneNumber: '12345' }));
  });
});
