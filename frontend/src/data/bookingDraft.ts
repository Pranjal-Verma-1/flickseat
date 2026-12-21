import {
  isSeatSelectable,
  MAX_BOOKING_SEATS,
  sortSeatIdsForLayout,
  type AuditoriumLayout,
  type BookingDraft,
} from './seats.ts';

export const BOOKING_DRAFT_VERSION = 2;
const LEGACY_V1_STORAGE_KEY_PREFIX = 'flickseat:booking-draft:v1:';
const STORAGE_KEY_PREFIX = 'flickseat:booking-draft:v2:';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface DraftSeatPriceChange {
  seatId: string;
  seatLabel: string;
  previousPriceInr: number;
  currentPriceInr: number;
}

export interface LoadedBookingDraft {
  seatIds: string[];
  droppedSeatIds: string[];
  droppedSeatLabels: string[];
  seatPrices: Record<string, number>;
  priceChanges: DraftSeatPriceChange[];
  hadCorruptedDraft: boolean;
  hadLegacyDraft: boolean;
  exceededSeatLimit: boolean;
  submissionToken: string | null;
}

let tokenCounter = 0;

export function createSubmissionToken(): string {
  tokenCounter += 1;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `draft-${Date.now().toString(36)}-${tokenCounter.toString(36)}-${Math.floor(
    Math.random() * 1e6,
  ).toString(36)}`;
}

export function getDefaultSessionStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function getBookingDraftStorageKey(canonicalShowtimeId: string): string {
  return `${STORAGE_KEY_PREFIX}${canonicalShowtimeId}`;
}

export function getLegacyBookingDraftStorageKey(canonicalShowtimeId: string): string {
  return `${LEGACY_V1_STORAGE_KEY_PREFIX}${canonicalShowtimeId}`;
}

function emptyDraftResult(
  partial: Partial<LoadedBookingDraft> = {},
): LoadedBookingDraft {
  return {
    seatIds: [],
    droppedSeatIds: [],
    droppedSeatLabels: [],
    seatPrices: {},
    priceChanges: [],
    hadCorruptedDraft: false,
    hadLegacyDraft: false,
    exceededSeatLimit: false,
    submissionToken: null,
    ...partial,
  };
}

function normalizeSeatPricesMap(
  rawPrices: unknown,
  allowedIds: readonly string[],
): Record<string, number> {
  if (!rawPrices || typeof rawPrices !== 'object' || Array.isArray(rawPrices)) {
    return {};
  }
  const map: Record<string, number> = {};
  const record = rawPrices as Record<string, unknown>;
  for (const id of allowedIds) {
    const val = record[id];
    if (typeof val === 'number' && Number.isInteger(val) && val >= 0) {
      map[id] = val;
    }
  }
  return map;
}

function buildPriceMapFromLayout(
  seatIds: readonly string[],
  layout: AuditoriumLayout,
): Record<string, number> {
  const prices: Record<string, number> = {};
  for (const id of seatIds) {
    const seat = layout.seatById[id];
    if (seat) {
      prices[id] = seat.priceInr;
    }
  }
  return prices;
}

export function loadBookingDraft(
  canonicalShowtimeId: string,
  layout: AuditoriumLayout,
  storage: StorageLike | null = getDefaultSessionStorage(),
): LoadedBookingDraft {
  if (!storage) {
    return emptyDraftResult();
  }

  const key = getBookingDraftStorageKey(canonicalShowtimeId);
  const legacyKey = getLegacyBookingDraftStorageKey(canonicalShowtimeId);
  let raw: string | null = null;
  let loadedFromLegacyKey = false;

  try {
    raw = storage.getItem(key);
    if (!raw) {
      const legacyRaw = storage.getItem(legacyKey);
      if (legacyRaw) {
        raw = legacyRaw;
        loadedFromLegacyKey = true;
      }
    }
  } catch {
    return emptyDraftResult();
  }

  if (!raw) {
    return emptyDraftResult();
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    safeRemoveItem(storage, key);
    if (loadedFromLegacyKey) safeRemoveItem(storage, legacyKey);
    return emptyDraftResult({ hadCorruptedDraft: true });
  }

  const draftCandidate = parsed as Partial<BookingDraft>;
  const isSupportedVersion =
    draftCandidate?.version === BOOKING_DRAFT_VERSION || draftCandidate?.version === 1;

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    Array.isArray(parsed) ||
    !isSupportedVersion ||
    draftCandidate.showtimeId !== canonicalShowtimeId ||
    !Array.isArray(draftCandidate.selectedSeatIds)
  ) {
    safeRemoveItem(storage, key);
    if (loadedFromLegacyKey) safeRemoveItem(storage, legacyKey);
    return emptyDraftResult({ hadCorruptedDraft: true });
  }

  const hadLegacyDraft = draftCandidate.version === 1 || loadedFromLegacyKey;
  const candidateIds = draftCandidate.selectedSeatIds as unknown[];
  const seen = new Set<string>();
  const validIds: string[] = [];
  const droppedSeatIds: string[] = [];
  const droppedSeatLabels: string[] = [];
  let exceededSeatLimit = false;

  for (const rawId of candidateIds) {
    if (typeof rawId !== 'string') continue;
    const id = rawId.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const seat = layout.seatById[id];
    if (seat && isSeatSelectable(seat)) {
      if (validIds.length < MAX_BOOKING_SEATS) {
        validIds.push(id);
      } else {
        exceededSeatLimit = true;
        droppedSeatIds.push(id);
        droppedSeatLabels.push(seat.label);
      }
    } else {
      droppedSeatIds.push(id);
      droppedSeatLabels.push(seat ? seat.label : id);
    }
  }

  const sortedValid = sortSeatIdsForLayout(validIds, layout);
  const storedPrices = normalizeSeatPricesMap(draftCandidate.seatPrices, sortedValid);
  const priceChanges: DraftSeatPriceChange[] = [];

  for (const id of sortedValid) {
    const seat = layout.seatById[id];
    const previousPriceInr = storedPrices[id];
    if (seat && previousPriceInr !== undefined && previousPriceInr !== seat.priceInr) {
      priceChanges.push({
        seatId: id,
        seatLabel: seat.label,
        previousPriceInr,
        currentPriceInr: seat.priceInr,
      });
    }
  }

  const currentPricesFromServer = buildPriceMapFromLayout(sortedValid, layout);
  // Retain stored baseline prices whenever a price drift was detected so refresh cannot mask it
  const effectiveSeatPrices =
    priceChanges.length > 0
      ? { ...currentPricesFromServer, ...storedPrices }
      : currentPricesFromServer;

  const existingToken =
    typeof draftCandidate.submissionToken === 'string' &&
    draftCandidate.submissionToken.trim().length > 0
      ? draftCandidate.submissionToken.trim()
      : null;

  if (loadedFromLegacyKey) {
    safeRemoveItem(storage, legacyKey);
  }

  // Re-sync cleaned v2 draft when migrating from v1, dropping stale seats, or backfilling token
  if (
    sortedValid.length > 0 &&
    (droppedSeatIds.length > 0 || !existingToken || hadLegacyDraft)
  ) {
    const tokenToSave = existingToken ?? createSubmissionToken();
    saveBookingDraftWithToken(
      canonicalShowtimeId,
      sortedValid,
      effectiveSeatPrices,
      layout,
      tokenToSave,
      storage,
    );
    return {
      seatIds: sortedValid,
      droppedSeatIds,
      droppedSeatLabels,
      seatPrices: effectiveSeatPrices,
      priceChanges,
      hadCorruptedDraft: false,
      hadLegacyDraft,
      exceededSeatLimit,
      submissionToken: tokenToSave,
    };
  }

  if (droppedSeatIds.length > 0 && sortedValid.length === 0) {
    safeRemoveItem(storage, key);
  }

  return {
    seatIds: sortedValid,
    droppedSeatIds,
    droppedSeatLabels,
    seatPrices: effectiveSeatPrices,
    priceChanges,
    hadCorruptedDraft: false,
    hadLegacyDraft,
    exceededSeatLimit,
    submissionToken: sortedValid.length > 0 ? existingToken : null,
  };
}

function saveBookingDraftWithToken(
  canonicalShowtimeId: string,
  sortedValidIds: string[],
  seatPrices: Record<string, number>,
  layout: AuditoriumLayout,
  submissionToken: string,
  storage: StorageLike,
): boolean {
  const key = getBookingDraftStorageKey(canonicalShowtimeId);
  const cleanIds = sortSeatIdsForLayout(sortedValidIds, layout).slice(0, MAX_BOOKING_SEATS);

  if (cleanIds.length === 0) {
    safeRemoveItem(storage, key);
    return true;
  }

  const normalizedPrices: Record<string, number> = {};
  for (const id of cleanIds) {
    const fallback = layout.seatById[id]?.priceInr;
    const price = seatPrices[id] ?? fallback;
    if (typeof price === 'number' && Number.isInteger(price) && price >= 0) {
      normalizedPrices[id] = price;
    }
  }

  const payload: BookingDraft = {
    version: BOOKING_DRAFT_VERSION,
    showtimeId: canonicalShowtimeId,
    selectedSeatIds: cleanIds,
    seatPrices: normalizedPrices,
    updatedAt: new Date().toISOString(),
    submissionToken,
  };

  try {
    storage.setItem(key, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function saveBookingDraft(
  canonicalShowtimeId: string,
  selectedSeatIds: string[],
  layout: AuditoriumLayout,
  storage: StorageLike | null = getDefaultSessionStorage(),
): boolean {
  if (!storage) return false;

  const key = getBookingDraftStorageKey(canonicalShowtimeId);
  const validIds = sortSeatIdsForLayout(
    selectedSeatIds.filter((id) => {
      const seat = layout.seatById[id];
      return Boolean(seat && isSeatSelectable(seat));
    }),
    layout,
  ).slice(0, MAX_BOOKING_SEATS);

  if (validIds.length === 0) {
    safeRemoveItem(storage, key);
    return true;
  }

  // Preserve submissionToken if the exact sorted selection has not changed
  let nextToken = createSubmissionToken();
  try {
    const existingRaw = storage.getItem(key);
    if (existingRaw) {
      const existingParsed = JSON.parse(existingRaw) as Partial<BookingDraft>;
      if (
        (existingParsed?.version === BOOKING_DRAFT_VERSION || existingParsed?.version === 1) &&
        existingParsed.showtimeId === canonicalShowtimeId &&
        Array.isArray(existingParsed.selectedSeatIds) &&
        typeof existingParsed.submissionToken === 'string' &&
        existingParsed.submissionToken.trim().length > 0 &&
        existingParsed.selectedSeatIds.join(',') === validIds.join(',')
      ) {
        nextToken = existingParsed.submissionToken.trim();
      }
    }
  } catch {
    // Use fresh token if prior JSON cannot be read
  }

  const currentPrices = buildPriceMapFromLayout(validIds, layout);
  return saveBookingDraftWithToken(
    canonicalShowtimeId,
    validIds,
    currentPrices,
    layout,
    nextToken,
    storage,
  );
}

export function clearBookingDraft(
  canonicalShowtimeId: string,
  storage: StorageLike | null = getDefaultSessionStorage(),
): void {
  if (!storage) return;
  safeRemoveItem(storage, getBookingDraftStorageKey(canonicalShowtimeId));
  safeRemoveItem(storage, getLegacyBookingDraftStorageKey(canonicalShowtimeId));
}

function safeRemoveItem(storage: StorageLike, key: string): void {
  try {
    storage.removeItem(key);
  } catch {
    // Ignore storage removal errors
  }
}
