import { describe, expect, it, vi } from 'vitest';

import { Api } from '../tl';

import { doAuthentication } from './Authenticator';

const PROD_FINGERPRINT = BigInt('-3414540481677951611');
const TEST_FINGERPRINT = BigInt('-5595554452916591101');

// Answers step 1 and records whether the client goes on to step 2
async function runStepOne(fingerprint: bigint, isTestServer?: boolean) {
  const send = vi.fn((request: any) => {
    if (request instanceof Api.ReqPqMulti) {
      return Promise.resolve(new Api.ResPQ({
        nonce: request.nonce,
        serverNonce: 1n,
        pq: new Uint8Array([15]),
        serverPublicKeyFingerprints: [fingerprint],
      }));
    }
    return Promise.reject(new Error('STEP_2_REACHED'));
  });

  return doAuthentication({ send } as any, { debug: () => {} }, 2, isTestServer)
    .then(() => 'done', (err: Error) => err.message);
}

describe('server keys', () => {
  it('uses each key only for its own environment', async () => {
    expect(await runStepOne(TEST_FINGERPRINT)).toContain('could not find a valid key');
    expect(await runStepOne(PROD_FINGERPRINT, true)).toContain('could not find a valid key');
    expect(await runStepOne(PROD_FINGERPRINT)).toBe('STEP_2_REACHED');
    expect(await runStepOne(TEST_FINGERPRINT, true)).toBe('STEP_2_REACHED');
  });
});
