import { describe, expect, it } from 'vitest';

import {
  type BcgramGroupCandidate, findOwnGroup, isBcgramFindGroupMessage, normalizeRequestId,
} from './bcgramGroupRequest';

const since = 1_000_000;
const group: BcgramGroupCandidate = {
  id: '-1001', title: 'Team A', isOwner: true, creationDate: since,
};

describe('BCGram group request id', () => {
  it('accepts a non-empty string of at most 200 characters', () => {
    expect(normalizeRequestId('r1')).toBe('r1');
    expect(normalizeRequestId('a'.repeat(200))).toBe('a'.repeat(200));
  });

  // eslint-disable-next-line no-null/no-null
  it.each([undefined, null, '', 1, {}, 'a'.repeat(201)])('treats %s as absent', (value) => {
    expect(normalizeRequestId(value)).toBeUndefined();
  });
});

describe('BCGram findGroup message', () => {
  const message = {
    type: 'bcgram:findGroup', requestId: 'r1', title: 'Team A', since,
  };

  it('accepts a complete message', () => {
    expect(isBcgramFindGroupMessage(message)).toBe(true);
  });

  it.each([
    { type: 'bcgram:ensureGroup' },
    { requestId: undefined },
    { requestId: '' },
    { title: '   ' },
    { title: 1 },
    { since: '1000000' },
    { since: NaN },
    { since: Infinity },
  ])('rejects %o', (override) => {
    expect(isBcgramFindGroupMessage({ ...message, ...override })).toBe(false);
  });

  it('rejects values that are not objects', () => {
    expect(isBcgramFindGroupMessage(undefined)).toBe(false);
    expect(isBcgramFindGroupMessage('bcgram:findGroup')).toBe(false);
  });
});

describe('BCGram created group lookup', () => {
  it('finds the group this account created', () => {
    expect(findOwnGroup([undefined, group], 'Team A', since)).toBe(group);
  });

  it.each([
    { title: 'Team A ' },
    { isOwner: undefined },
    { creationDate: undefined },
    { creationDate: since - 60 },
    { isNotJoined: true },
    { isForbidden: true },
    { isRestricted: true },
  ])('ignores a chat with %o', (override) => {
    expect(findOwnGroup([{ ...group, ...override }], 'Team A', since)).toBeUndefined();
  });

  it('allows for a creation date less than 60 seconds before the request', () => {
    const early = { ...group, creationDate: since - 59 };

    expect(findOwnGroup([early], 'Team A', since)).toBe(early);
  });

  it('takes the oldest of several matches', () => {
    const newer = { ...group, id: '-1002', creationDate: since + 10 };

    expect(findOwnGroup([newer, group], 'Team A', since)).toBe(group);
  });
});
