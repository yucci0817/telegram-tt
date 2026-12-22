import { beforeAll, describe, expect, it, vi } from 'vitest';

describe('cache keys', () => {
  const urls: string[] = [];
  let cacheApi: typeof import('./cacheApi');

  beforeAll(async () => {
    vi.stubGlobal('caches', {
      open: () => Promise.resolve({
        keys: () => Promise.resolve([]),
        put: (request: Request) => {
          urls.push(request.url);
          return Promise.resolve();
        },
      }),
    });
    vi.resetModules();
    cacheApi = await import('./cacheApi');
  });

  it('keeps different keys apart, including ones with `../`', async () => {
    const keys = [
      'photo123', 'webDocument:https://e.example/../../photo123', 'avatar1', 'x/../avatar1', 'a:b', 'a_b',
    ];
    for (const key of keys) {
      await cacheApi.save('tt-media', key, 'data');
    }

    expect(urls).toHaveLength(keys.length);
    expect(new Set(urls).size).toBe(keys.length);
  });
});
