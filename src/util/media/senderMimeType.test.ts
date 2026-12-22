import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Api as GramJs } from '../../lib/gramjs';

import { ApiMediaFormat } from '../../api/types';

import localDb from '../../api/gramjs/localDb';
import downloadMedia from '../../api/gramjs/methods/media';

const SCRIPTABLE = [
  'text/html', 'TEXT/HTML', 'text/hTmL; charset=utf-8', 'image/svg+xml', 'Image/SVG+XML;charset=utf-8',
  'application/xhtml+xml', 'text/xml', 'application/xml', 'video/mp4\ntext/html',
];
const PLAYABLE = [
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'audio/ogg', 'audio/ogg; codecs=opus',
  'audio/mpeg',
];
// Saved under their own file name, so only the type of the in-memory copy changes
const DOWNLOAD_ONLY = [
  'application/pdf', 'application/zip', 'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
];
const FALLBACK = 'application/octet-stream';
const BYTES = [1, 2, 3, 4];

async function downloadAs(mimeType: string, data: Uint8Array | File = new Uint8Array(BYTES)) {
  localDb.documents['1'] = new GramJs.Document({ mimeType, size: BYTES.length } as any);
  const client = { downloadMedia: () => Promise.resolve(data) };
  const result = await downloadMedia(
    // `isHtmlAllowed` is what the document view used to pass
    { url: 'document1', mediaFormat: ApiMediaFormat.BlobUrl, isHtmlAllowed: true } as any,
    client as any,
  );
  return result!.dataBlob as Blob;
}

describe('sender-chosen type of downloaded media', () => {
  it.each(SCRIPTABLE)('is never served as %j', async (type) => {
    expect((await downloadAs(type)).type).toBe(FALLBACK);
  });

  it.each(PLAYABLE)('keeps %j', async (type) => {
    const blob = await downloadAs(type);
    expect(blob.type).toBe(type);
    expect(blob.size).toBe(BYTES.length);
  });

  it.each([...DOWNLOAD_ONLY, ''])('serves %j as plain bytes', async (type) => {
    const blob = await downloadAs(type);
    expect(['', FALLBACK]).toContain(blob.type);
    expect(blob.size).toBe(BYTES.length);
  });

  it('applies the type to large downloads kept as typeless files', async () => {
    const file = new File([new Uint8Array(BYTES)], 'tmp');
    expect((await downloadAs('video/mp4', file)).type).toBe('video/mp4');
  });
});

describe('sender-chosen type of cached media', () => {
  let cacheApi: typeof import('../cacheApi');
  let storedType = '';

  beforeAll(async () => {
    vi.stubGlobal('caches', {
      open: () => Promise.resolve({
        match: () => Promise.resolve({
          headers: new Headers({ 'Content-Type': storedType, 'X-Last-Access': String(Date.now()) }),
          blob: () => Promise.resolve(new Blob([new Uint8Array(BYTES)], { type: storedType })),
        }),
      }),
    });
    vi.resetModules();
    cacheApi = await import('../cacheApi');
  });

  async function readCached(type: string) {
    storedType = type;
    return await cacheApi.fetch('tt-media', 'document1', cacheApi.Type.Blob) as Blob;
  }

  it.each(['text/html', 'image/svg+xml', 'application/xhtml+xml', 'text/xml'])('is never %j', async (type) => {
    expect((await readCached(type)).type).toBe(FALLBACK);
  });

  it.each(PLAYABLE)('keeps %j', async (type) => {
    const blob = await readCached(type);
    expect(blob.type).toBe(type);
    expect(blob.size).toBe(BYTES.length);
  });
});
