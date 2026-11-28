const KEY_PREFIX = 'routelock:idempotency:confirm';

function generateUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const rnd = () => Math.floor((1 + Math.random()) * 0x10000).toString(16).slice(1);
  return `${rnd()}${rnd()}-${rnd()}-4${rnd().slice(1)}-${rnd()}-${rnd()}${rnd()}${rnd()}`;
}

function storageKey(userId, reservationId) {
  return `${KEY_PREFIX}:${userId}:${reservationId}`;
}

/**
 * Retrieve the persisted idempotency key for a specific (userId, reservationId)
 * confirmation operation, or generate and store a new stable key once.
 */
export function getOrCreateConfirmIdempotencyKey(userId, reservationId) {
  const keyName = storageKey(userId, reservationId);
  try {
    const existing = window.localStorage.getItem(keyName);
    if (existing && existing.trim().length > 0) {
      return { key: existing, reused: true };
    }
    const created = `confirm-${reservationId}-${generateUuid()}`;
    window.localStorage.setItem(keyName, created);
    return { key: created, reused: false };
  } catch {
    return { key: `confirm-${reservationId}-${generateUuid()}`, reused: false };
  }
}

export function peekConfirmIdempotencyKey(userId, reservationId) {
  try {
    return window.localStorage.getItem(storageKey(userId, reservationId));
  } catch {
    return null;
  }
}
