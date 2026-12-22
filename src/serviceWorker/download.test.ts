import { describe, expect, it, vi } from 'vitest';

import * as download from './download';

vi.mock('./progressive', () => ({
  MEDIA_SECURITY_HEADERS: [],
  requestPart: () => Promise.resolve({ arrayBuffer: new ArrayBuffer(4), fullSize: 4, mimeType: 'video/mp4' }),
}));

const URL_TO_DOWNLOAD = 'https://bcgram.example/download/document1?filename=a.mp4';

function respond(url: string) {
  return download.respondForDownload({ request: new Request(url) } as FetchEvent);
}

async function sign(url: string) {
  let reply: Promise<unknown> | undefined;
  const signed = new Promise<string>((resolve) => {
    download.handleDownloadMessage({
      data: { type: 'signDownload', url },
      ports: [{ postMessage: resolve }],
      waitUntil: (promise: Promise<unknown>) => {
        reply = promise;
      },
    } as unknown as ExtendableMessageEvent);
  });
  await reply;
  return signed;
}

describe('downloads through the service worker', () => {
  it('refuses an address the app has not signed, as another site would send', async () => {
    expect((await respond(URL_TO_DOWNLOAD)).status).toBe(403);
    expect((await respond(`${URL_TO_DOWNLOAD}&token=00ff`)).status).toBe(403);
  });

  it('serves an address the app signed, with the file name', async () => {
    const response = await respond(await sign(URL_TO_DOWNLOAD));
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Disposition')).toContain('a.mp4');
  });

  it('refuses a signed address that was changed', async () => {
    const signed = await sign(URL_TO_DOWNLOAD);
    expect((await respond(signed.replace('a.mp4', 'a.exe'))).status).toBe(403);
  });
});
