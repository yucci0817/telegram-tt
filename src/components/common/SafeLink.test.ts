import { describe, expect, it, vi } from 'vitest';
import { createElement } from '../../lib/teact/teact';
import TeactDOM from '../../lib/teact/teact-dom';

import SafeLink from './SafeLink';

// jsdom lacks it, and modules read it while loading
vi.hoisted(() => {
  window.matchMedia = () => ({
    matches: false, addEventListener: () => {}, addListener: () => {}, removeEventListener: () => {},
  }) as unknown as MediaQueryList;
  window.CSS = { supports: () => false } as unknown as typeof CSS;
});

const openUrl = vi.fn();
vi.mock('../../global', async (importOriginal) => ({
  ...await importOriginal<object>(),
  getActions: () => ({ openUrl }),
}));

describe('SafeLink', () => {
  it('does not let a middle click open the address by itself', async () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    TeactDOM.render(createElement(SafeLink, { url: 'https://e.example/a', text: 'link' }), root);
    await vi.waitFor(() => expect(root.querySelector('a')).toBeTruthy());

    const click = new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 });
    root.querySelector('a')!.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
    expect(openUrl).toHaveBeenCalledWith(expect.objectContaining({ ignoreDeepLinks: true }));
  });
});
