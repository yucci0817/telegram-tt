// The parts of the group request messages that need no client state.

export interface BcgramFindGroupMessage {
  type: 'bcgram:findGroup';
  requestId: string;
  title: string;
  since: number; // UNIX seconds: when the parent asked for the group
}

export interface BcgramGroupCandidate {
  id: string;
  title: string;
  isOwner?: boolean;
  creationDate?: number;
  isNotJoined?: boolean;
  isForbidden?: boolean;
  isRestricted?: boolean;
}

const MAX_REQUEST_ID_LENGTH = 200;
// The parent's clock and the server's may differ slightly.
const CREATION_DATE_TOLERANCE_SEC = 60;

export function normalizeRequestId(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_REQUEST_ID_LENGTH
    ? value
    : undefined;
}

export function isBcgramFindGroupMessage(data: unknown): data is BcgramFindGroupMessage {
  if (!data || typeof data !== 'object') return false;

  const { type, requestId, title, since } = data as Record<string, unknown>;

  return type === 'bcgram:findGroup'
    && normalizeRequestId(requestId) !== undefined
    && typeof title === 'string' && title.trim().length > 0
    && Number.isFinite(since);
}

// The oldest group of exactly this title that this account created for the request and can still use.
export function findOwnGroup(
  chats: (BcgramGroupCandidate | undefined)[],
  title: string,
  since: number,
): BcgramGroupCandidate | undefined {
  let found: BcgramGroupCandidate | undefined;
  let foundDate = Infinity;

  chats.forEach((chat) => {
    if (!chat || chat.title !== title || !chat.isOwner) return;
    if (chat.isNotJoined || chat.isForbidden || chat.isRestricted) return;

    const { creationDate } = chat;
    if (creationDate === undefined || creationDate <= since - CREATION_DATE_TOLERANCE_SEC) return;

    if (creationDate < foundDate) {
      found = chat;
      foundDate = creationDate;
    }
  });

  return found;
}
