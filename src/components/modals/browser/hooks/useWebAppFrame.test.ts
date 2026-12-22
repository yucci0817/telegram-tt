import { describe, expect, it, vi } from 'vitest';
import { createElement } from '../../../../lib/teact/teact';
import TeactDOM from '../../../../lib/teact/teact-dom';

import useWebAppFrame from './useWebAppFrame';

// jsdom lacks it, and modules read it while loading
vi.hoisted(() => {
  window.matchMedia = () => ({
    matches: false, addEventListener: () => {}, addListener: () => {}, removeEventListener: () => {},
  }) as unknown as MediaQueryList;
  window.CSS = { supports: () => false } as unknown as typeof CSS;
});

const openUrl = vi.fn();
vi.mock('../../../../global', async (importOriginal) => ({
  ...await importOriginal<object>(),
  getActions: () => ({ openUrl }),
  getGlobal: () => ({ appConfig: { webAppAllowedProtocols: ['https'] } }),
}));

describe('mini app frame', () => {
  it('posts nothing while the frame still holds the blank page of the parent', async () => {
    const frame = document.createElement('iframe');
    document.body.appendChild(frame);
    const postMessage = vi.spyOn(frame.contentWindow!, 'postMessage');

    let api: ReturnType<typeof useWebAppFrame> | undefined;
    function Test() {
      api = useWebAppFrame({ current: frame }, true, false, false, () => {});
      return createElement('div', {});
    }
    TeactDOM.render(createElement(Test, {}), document.createElement('div'));
    await vi.waitFor(() => expect(api).toBeTruthy());

    postMessage.mockClear();
    api!.sendTheme();

    expect(postMessage).not.toHaveBeenCalled();
  });

  it('does not open links for an app that is not in the foreground', async () => {
    const frame = document.createElement('iframe');
    frame.src = 'https://app.example/';
    document.body.appendChild(frame);

    function mount(isInForeground: boolean) {
      function Test() {
        useWebAppFrame({ current: frame }, true, false, false, () => {}, undefined, undefined, isInForeground);
        return createElement('div', {});
      }
      const root = document.createElement('div');
      TeactDOM.render(createElement(Test, {}), root);
      return root;
    }
    function askToOpen() {
      window.dispatchEvent(new MessageEvent('message', {
        source: frame.contentWindow,
        origin: 'https://app.example',
        data: JSON.stringify({ eventType: 'web_app_open_link', eventData: { url: 'https://e.example/' } }),
      }));
    }

    const root = mount(false);
    await new Promise((resolve) => setTimeout(resolve, 50));
    askToOpen();
    expect(openUrl).not.toHaveBeenCalled();

    TeactDOM.render(undefined, root);
    mount(true);
    await new Promise((resolve) => setTimeout(resolve, 50));
    askToOpen();
    expect(openUrl).toHaveBeenCalledTimes(1);
  });
});
