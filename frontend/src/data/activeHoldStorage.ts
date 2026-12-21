import type { StorageLike } from './bookingDraft.ts';

const ACTIVE_HOLD_KEY_PREFIX = 'flickseat:active-hold:v1:';
const PENDING_HOLD_KEY_PREFIX = 'flickseat:pending-hold-key:v1:';

export interface ActiveHoldPointer {
  version: 1;
  showtimeId: string;
  holdId: string;
  holdIdempotencyKey: string;
  confirmIdempotencyKey: string;
  seatIds: string[];
  updatedAt: string;
}

interface PendingHoldKeyRecord {
  version: 1;
  showtimeId: string;
  seatSignature: string;
  idempotencyKey: string;
}

let keyCounter = 0;

export function generateIdempotencyKey(prefix = 'fs'): string {
  keyCounter += 1;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${keyCounter.toString(36)}-${Math.floor(
    Math.random() * 1e6,
  ).toString(36)}`;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function getActiveHoldStorageKey(showtimeId: string): string {
  return `${ACTIVE_HOLD_KEY_PREFIX}${showtimeId}`;
}

export function getPendingHoldKeyStorageKey(showtimeId: string): string {
  return `${PENDING_HOLD_KEY_PREFIX}${showtimeId}`;
}

export function buildSeatSignature(seatIds: readonly string[]): string {
  return [...new Set(seatIds.map((id) => id.trim()).filter(Boolean))].sort().join(',');
}

/**
 * Returns a stable idempotency key for a specific `(showtimeId, sortedSeatIds)` hold attempt,
 * ensuring retries after network errors reuse the same key without creating duplicate holds.
 */
export function getOrCreateHoldIdempotencyKey(
  showtimeId: string,
  seatIds: readonly string[],
  storage: StorageLike | null = getDefaultStorage(),
): string {
  const signature = buildSeatSignature(seatIds);
  if (!storage) {
    return generateIdempotencyKey('hold');
  }
  const key = getPendingHoldKeyStorageKey(showtimeId);
  try {
    const raw = storage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PendingHoldKeyRecord>;
      if (
        parsed?.version === 1 &&
        parsed.showtimeId === showtimeId &&
        parsed.seatSignature === signature &&
        typeof parsed.idempotencyKey === 'string' &&
        parsed.idempotencyKey.trim().length > 0
      ) {
        return parsed.idempotencyKey;
      }
    }
  } catch {
    // Ignore malformed pending key and replace safely
  }

  const nextKey = generateIdempotencyKey('hold');
  const record: PendingHoldKeyRecord = {
    version: 1,
    showtimeId,
    seatSignature: signature,
    idempotencyKey: nextKey,
  };
  try {
    storage.setItem(key, JSON.stringify(record));
  } catch {
    // Non-fatal fallback
  }
  return nextKey;
}

export function clearPendingHoldIdempotencyKey(
  showtimeId: string,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(getPendingHoldKeyStorageKey(showtimeId));
  } catch {
    // Ignore storage removal errors
  }
}

export function saveActiveHoldPointer(
  pointer: Omit<ActiveHoldPointer, 'version' | 'updatedAt'>,
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  const payload: ActiveHoldPointer = {
    version: 1,
    showtimeId: pointer.showtimeId,
    holdId: pointer.holdId,
    holdIdempotencyKey: pointer.holdIdempotencyKey,
    confirmIdempotencyKey: pointer.confirmIdempotencyKey,
    seatIds: [...new Set(pointer.seatIds.map((id) => id.trim()).filter(Boolean))].sort(),
    updatedAt: new Date().toISOString(),
  };
  try {
    storage.setItem(getActiveHoldStorageKey(pointer.showtimeId), JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/**
 * Loads only recovery identifiers (holdId & idempotency keys) from sessionStorage.
 * Authoritative status, expiration, seats, and prices are ALWAYS fetched from the backend.
 */
export function loadActiveHoldPointer(
  showtimeId: string,
  storage: StorageLike | null = getDefaultStorage(),
): ActiveHoldPointer | null {
  if (!storage || !showtimeId.trim()) return null;
  const key = getActiveHoldStorageKey(showtimeId);
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveHoldPointer>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      parsed.version !== 1 ||
      parsed.showtimeId !== showtimeId ||
      typeof parsed.holdId !== 'string' ||
      parsed.holdId.trim().length === 0 ||
      typeof parsed.holdIdempotencyKey !== 'string' ||
      typeof parsed.confirmIdempotencyKey !== 'string' ||
      !Array.isArray(parsed.seatIds)
    ) {
      storage.removeItem(key);
      return null;
    }
    return {
      version: 1,
      showtimeId: parsed.showtimeId,
      holdId: parsed.holdId.trim(),
      holdIdempotencyKey: parsed.holdIdempotencyKey.trim(),
      confirmIdempotencyKey: parsed.confirmIdempotencyKey.trim(),
      seatIds: parsed.seatIds.filter((s): s is string => typeof s === 'string' && s.trim().length > 0),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch {
    try {
      storage.removeItem(key);
    } catch {
      // ignore
    }
    return null;
  }
}

export function clearActiveHoldPointer(
  showtimeId: string,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(getActiveHoldStorageKey(showtimeId));
  } catch {
    // ignore
  }
}
