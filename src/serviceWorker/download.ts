import { DEBUG, DOWNLOAD_KEY_CACHE_NAME } from '../config';
import { bufferFromHex, bufferToHex } from '../util/encoding/buffer';
import { MEDIA_SECURITY_HEADERS, requestPart } from './progressive';

const DOWNLOAD_PART_SIZE = 1024 * 1024;
const TEST_PART_SIZE = 64 * 1024;

const QUEUE_SIZE = 8;

const KEY_REQUEST = '/download-key';

let keyPromise: Promise<CryptoKey> | undefined;

// Download URLs are signed for app pages, so a cross-site navigation cannot start a download.
// The key is persisted, so the browser can retry a failed download after the worker restarts.
function getKey() {
  keyPromise ??= (async () => {
    let raw: ArrayBuffer | undefined;
    try {
      const cache = await self.caches.open(DOWNLOAD_KEY_CACHE_NAME);
      raw = await (await cache.match(KEY_REQUEST))?.arrayBuffer();
      if (!raw) {
        raw = crypto.getRandomValues(new Uint8Array(32)).buffer;
        await cache.put(KEY_REQUEST, new Response(raw));
      }
    } catch {
      // Without storage the key lives only in memory, so downloads still work until the worker restarts
      raw ??= crypto.getRandomValues(new Uint8Array(32)).buffer;
    }

    return crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  })();

  return keyPromise;
}

function getSignedPart(url: URL) {
  const unsigned = new URL(url);
  unsigned.searchParams.delete('token');
  return new TextEncoder().encode(unsigned.href);
}

export function handleDownloadMessage(e: ExtendableMessageEvent) {
  if (e.data?.type !== 'signDownload' || typeof e.data.url !== 'string') return;

  e.waitUntil((async () => {
    try {
      const url = new URL(e.data.url);
      const signature = await crypto.subtle.sign('HMAC', await getKey(), getSignedPart(url));
      url.searchParams.set('token', bufferToHex(new Uint8Array(signature)));
      e.ports[0]?.postMessage(url.href);
    } catch {
      // The page waits for a reply, so report failure instead of leaving it pending
      e.ports[0]?.postMessage(undefined);
    }
  })());
}

async function isSigned(url: URL) {
  const token = url.searchParams.get('token');
  if (!token) return false;

  try {
    const signature = bufferFromHex(token);
    return await crypto.subtle.verify('HMAC', await getKey(), signature, getSignedPart(url));
  } catch {
    return false;
  }
}

class FilePartQueue<T> {
  queue: Promise<T>[];

  constructor() {
    this.queue = [];
  }

  push(task: Promise<T>) {
    this.queue.push(task);
  }

  async pop(): Promise<T> {
    const result = await this.queue.shift()!;
    return result;
  }

  get size() {
    return this.queue.length;
  }
}

export async function respondForDownload(e: FetchEvent) {
  const { url } = e.request;
  if (!await isSigned(new URL(url))) {
    return new Response('', {
      status: 403,
      statusText: 'Download was not requested by the app',
    });
  }

  let partInfo;
  try {
    partInfo = await requestPart(e, { url, start: 0, end: TEST_PART_SIZE });
  } catch (err) {
    if (DEBUG) {
      // eslint-disable-next-line no-console
      console.error('FETCH DOWNLOAD', err);
    }
  }

  if (!partInfo) {
    return new Response('', {
      status: 500,
      statusText: 'Failed to fetch file to download',
    });
  }

  const filenameHeader = buildContentDispositionFilenameHeader(new URL(url).searchParams.get('filename') || undefined);
  const { fullSize, mimeType } = partInfo;

  const headers: [string, string][] = [
    ['Content-Length', String(fullSize)],
    ['Content-Type', mimeType],
    ['Content-Disposition', `attachment${filenameHeader ? `; ${filenameHeader}` : ''}`],
    ...MEDIA_SECURITY_HEADERS,
  ];

  const queue = new FilePartQueue<ArrayBuffer | undefined>();
  const enqueue = (offset: number) => {
    queue.push(requestPart(e, {
      url, start: offset, end: offset + DOWNLOAD_PART_SIZE - 1,
    })
      .then((part) => part?.arrayBuffer));
    return offset + DOWNLOAD_PART_SIZE;
  };
  let lastOffset = 0;
  const stream = new ReadableStream({
    start() {
      for (let i = 0; i < QUEUE_SIZE; i++) {
        if (lastOffset >= fullSize) break;
        lastOffset = enqueue(lastOffset);
      }
    },

    async pull(controller) {
      const buffer = await queue.pop();
      if (!buffer) {
        controller.close();
        return;
      }
      controller.enqueue(new Uint8Array(buffer));

      if (buffer.byteLength < DOWNLOAD_PART_SIZE) {
        controller.close();
        return;
      }

      if (lastOffset < fullSize) {
        lastOffset = enqueue(lastOffset);
      }
    },
  });

  return new Response(stream, {
    status: 200,
    statusText: 'OK',
    headers,
  });
}

function buildContentDispositionFilenameHeader(filename?: string) {
  if (!filename) {
    return undefined;
  }

  const sanitizedFilename = Array.from(filename)
    .filter((char) => {
      const charCode = char.charCodeAt(0);
      return charCode >= 0x20 && charCode !== 0x7F;
    })
    .join('');

  if (!sanitizedFilename) {
    return undefined;
  }

  const encodedFilename = encodeURIComponent(sanitizedFilename)
    .replaceAll('\'', '%27')
    .replaceAll('(', '%28')
    .replaceAll(')', '%29')
    .replaceAll('*', '%2A');

  return `filename*=UTF-8''${encodedFilename}`;
}
