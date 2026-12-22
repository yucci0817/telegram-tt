import { describe, expect, it, vi } from 'vitest';
import { createElement } from '../../../../lib/teact/teact';
import TeactDOM from '../../../../lib/teact/teact-dom';

import type { BotAppPermissions } from '../../../../types';
import type { WebApp } from '../../../../types/webapp';

import { buildWebAppAllowAttribute } from '../../../../util/browser/iframe';
import useWebAppMediaAccess from './useWebAppMediaAccess';

// jsdom lacks it, and modules read it while loading
vi.hoisted(() => {
  window.matchMedia = () => ({
    matches: false, addEventListener: () => {}, addListener: () => {}, removeEventListener: () => {},
  }) as unknown as MediaQueryList;
  window.CSS = { supports: () => false } as unknown as typeof CSS;
});

const toggleUserMediaPermission = vi.fn();
vi.mock('../../../../global', async (importOriginal) => ({
  ...await importOriginal<object>(),
  getActions: () => ({ toggleUserMediaPermission }),
}));

const WEB_APP = { url: 'https://app.example/', requestUrl: '', botId: '1', buttonText: '' } as unknown as WebApp;
const tick = () => new Promise((resolve) => setTimeout(resolve, 50));

function mount() {
  const frame = document.createElement('iframe');
  const sendEvent = vi.fn();
  const forceReloadFrame = vi.fn();
  const root = document.createElement('div');
  let api!: ReturnType<typeof useWebAppMediaAccess>;

  function Test({ permissions }: { permissions?: BotAppPermissions }) {
    api = useWebAppMediaAccess({ current: frame }, sendEvent, forceReloadFrame, WEB_APP, '1', permissions, true);
    return createElement('div', {});
  }

  return {
    frame,
    sendEvent,
    forceReloadFrame,
    getApi: () => api,
    async render(permissions?: BotAppPermissions) {
      TeactDOM.render(createElement(Test, { permissions }), root);
      await tick();
    },
  };
}

describe('allow list of a mini app frame', () => {
  it('has no camera and no microphone by default', () => {
    expect(buildWebAppAllowAttribute()).not.toMatch(/camera|microphone/);
    expect(buildWebAppAllowAttribute({ geolocation: true })).not.toMatch(/camera|microphone/);
    expect(buildWebAppAllowAttribute()).toContain('clipboard-write');
    expect(buildWebAppAllowAttribute()).toContain('geolocation');
  });

  it('has only what the user agreed to', () => {
    const attribute = buildWebAppAllowAttribute({ camera: true, microphone: false });
    expect(attribute).toContain('camera;');
    expect(attribute).not.toContain('microphone');
  });
});

describe('camera and microphone request of a mini app', () => {
  it('asks the user, remembers the answer and reloads the frame', async () => {
    const app = mount();
    await app.render();
    expect(app.getApi().allowAttribute).not.toMatch(/camera|microphone/);

    app.getApi().handleMediaAccessEvent({ eventType: 'web_app_request_media_access', eventData: { microphone: true } });
    await tick();
    expect(app.getApi().requestedKinds).toEqual(['microphone']);
    expect(toggleUserMediaPermission).not.toHaveBeenCalled();

    app.getApi().handleAccept();
    expect(toggleUserMediaPermission).toHaveBeenCalledWith({ botId: '1', kind: 'microphone', isAccessGranted: true });

    await app.render({ microphone: true });
    expect(app.frame.getAttribute('allow')).toContain('microphone;');
    expect(app.frame.getAttribute('allow')).not.toContain('camera');
    expect(app.forceReloadFrame).toHaveBeenCalledTimes(1);

    await app.render({ microphone: false });
    expect(app.frame.getAttribute('allow')).not.toContain('microphone');
    expect(app.forceReloadFrame).toHaveBeenCalledTimes(2);
  });

  it('does not ask again after a refusal', async () => {
    const app = mount();
    await app.render({ camera: false });
    app.getApi().handleMediaAccessEvent({ eventType: 'web_app_request_media_access', eventData: { camera: true } });
    await tick();

    expect(app.getApi().requestedKinds).toBeUndefined();
    expect(app.sendEvent).toHaveBeenCalledWith({
      eventType: 'media_access_requested',
      eventData: { camera: 'denied', microphone: 'not_requested', reload_required: false },
    });
    expect(app.forceReloadFrame).not.toHaveBeenCalled();
  });
});
