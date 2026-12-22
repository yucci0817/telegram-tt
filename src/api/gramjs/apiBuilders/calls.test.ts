import { describe, expect, it } from 'vitest';
import { Api as GramJs } from '../../../lib/gramjs';

import { buildApiGroupCallParticipant } from './calls';

function participant(endpoint: string, semantics: string) {
  return {
    peer: new GramJs.PeerUser({ userId: 1n }),
    video: { endpoint, sourceGroups: [{ semantics, sources: [1] }] },
  } as unknown as GramJs.GroupCallParticipant;
}

describe('group call participant video', () => {
  it('keeps ordinary values', () => {
    expect(buildApiGroupCallParticipant(participant('abc-123', 'FID')).video?.endpoint).toBe('abc-123');
  });

  it.each([['abc\r\na=x', 'FID'], ['abc', 'FID\na=x'], ['a b', 'SIM']])('drops %j / %j', (endpoint, semantics) => {
    expect(buildApiGroupCallParticipant(participant(endpoint, semantics)).video).toBeUndefined();
  });
});
