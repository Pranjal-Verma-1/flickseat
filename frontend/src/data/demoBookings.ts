import {
  clearBookingDraft,
  getDefaultSessionStorage,
  loadBookingDraft,
  type StorageLike,
} from './bookingDraft.ts';
import {
  resolveBookingEligibility,
  revalidateBookingContinue,
  type BookingIneligibleReason,
  type EligibleBookingScreening,
} from './bookingValidation.ts';
import type { ScreeningFormat } from './movies.ts';
import type {
  CategorySummaryLine,
  SeatCategory,
} from './seats.ts';
import { MAX_BOOKING_SEATS } from './seats.ts';
import { resolveShowtimeById } from './showtimes.ts';

export const DEMO_BOOKINGS_STORAGE_KEY = 'flickseat:demo-bookings:v1';
export const DEMO_BOOKING_RECORD_VERSION = 1;

export interface DemoBookingSeatSnapshot {
  id: string;
  label: string;
  category: SeatCategory;
  priceInr: number;
  isAccessible: boolean;
}

export interface DemoBookingRecord {
  version: number;
  bookingId: string;
  showtimeId: string;
  movieId: string;
  movieSlug: string;
  movieTitle: string;
  posterUrl: string;
  cinemaId: string;
  cinemaSlug: string;
  cinemaName: string;
  auditorium: string;
  dateKey: string;
  timeLabel: string;
  format: ScreeningFormat;
  language: string;
  selectedSeatIds: string[];
  seats: DemoBookingSeatSnapshot[];
  categoryBreakdown: CategorySummaryLine[];
  ticketSubtotalInr: number;
  demoFeeInr: number;
  totalInr: number;
  createdAt: string;
  status: 'demo-confirmed';
  draftSubmissionToken: string;
}

interface StoredBookingsEnvelope {
  version: number;
  records: unknown[];
}

export type CreateDemoBookingResult =
  | {
      ok: true;
      booking: DemoBookingRecord;
      deduplicated: boolean;
      draftCleared: boolean;
    }
  | {
      ok: false;
      reason:
        | BookingIneligibleReason
        | 'no-seats'
        | 'too-many-seats'
        | 'unavailable-seats'
        | 'missing-acknowledgment'
        | 'storage-unavailable'
        | 'storage-write-failed';
      message: string;
    };

export type ConfirmationRouteLookupResult =
  | {
      found: true;
      booking: DemoBookingRecord;
      canonicalShowtimeId: string;
      isLegacyAlias: boolean;
    }
  | {
      found: false;
      reason: 'not-found' | 'showtime-mismatch' | 'storage-unavailable';
      booking?: DemoBookingRecord;
    };

const VALID_CATEGORIES = new Set<SeatCategory>(['classic', 'premium', 'royal']);
const VALID_FORMATS = new Set<ScreeningFormat>(['70mm', '35mm', 'IMAX', '2D']);

function isNonEmptyString(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
}

function isNonNegativeInt(val: unknown): val is number {
  return typeof val === 'number' && Number.isInteger(val) && val >= 0;
}

function isValidSeatSnapshot(item: unknown): item is DemoBookingSeatSnapshot {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  const s = item as Partial<DemoBookingSeatSnapshot>;
  return (
    isNonEmptyString(s.id) &&
    isNonEmptyString(s.label) &&
    typeof s.category === 'string' &&
    VALID_CATEGORIES.has(s.category) &&
    isNonNegativeInt(s.priceInr) &&
    typeof s.isAccessible === 'boolean'
  );
}

function isValidCategoryLine(item: unknown): item is CategorySummaryLine {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  const line = item as Partial<CategorySummaryLine>;
  return (
    typeof line.category === 'string' &&
    VALID_CATEGORIES.has(line.category) &&
    isNonEmptyString(line.label) &&
    isNonNegativeInt(line.count) &&
    line.count > 0 &&
    isNonNegativeInt(line.unitPriceInr) &&
    isNonNegativeInt(line.subtotalInr)
  );
}

export function isValidDemoBookingRecord(candidate: unknown): candidate is DemoBookingRecord {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return false;
  }

  const r = candidate as Partial<DemoBookingRecord>;
  if (
    r.version !== DEMO_BOOKING_RECORD_VERSION ||
    !isNonEmptyString(r.bookingId) ||
    !isNonEmptyString(r.showtimeId) ||
    !isNonEmptyString(r.movieId) ||
    !isNonEmptyString(r.movieSlug) ||
    !isNonEmptyString(r.movieTitle) ||
    !isNonEmptyString(r.posterUrl) ||
    !isNonEmptyString(r.cinemaId) ||
    !isNonEmptyString(r.cinemaSlug) ||
    !isNonEmptyString(r.cinemaName) ||
    !isNonEmptyString(r.auditorium) ||
    !isNonEmptyString(r.dateKey) ||
    !isNonEmptyString(r.timeLabel) ||
    typeof r.format !== 'string' ||
    !VALID_FORMATS.has(r.format) ||
    !isNonEmptyString(r.language) ||
    r.status !== 'demo-confirmed' ||
    !isNonEmptyString(r.createdAt) ||
    Number.isNaN(Date.parse(r.createdAt)) ||
    !isNonEmptyString(r.draftSubmissionToken)
  ) {
    return false;
  }

  if (
    !Array.isArray(r.selectedSeatIds) ||
    r.selectedSeatIds.length === 0 ||
    r.selectedSeatIds.length > MAX_BOOKING_SEATS ||
    !r.selectedSeatIds.every(isNonEmptyString) ||
    new Set(r.selectedSeatIds).size !== r.selectedSeatIds.length
  ) {
    return false;
  }

  if (
    !Array.isArray(r.seats) ||
    r.seats.length !== r.selectedSeatIds.length ||
    !r.seats.every(isValidSeatSnapshot)
  ) {
    return false;
  }

  const snapshotIds = r.seats.map((s) => s.id);
  if (snapshotIds.some((id, idx) => id !== r.selectedSeatIds![idx])) {
    return false;
  }

  if (
    !Array.isArray(r.categoryBreakdown) ||
    r.categoryBreakdown.length === 0 ||
    !r.categoryBreakdown.every(isValidCategoryLine)
  ) {
    return false;
  }

  if (
    !isNonNegativeInt(r.ticketSubtotalInr) ||
    !isNonNegativeInt(r.demoFeeInr) ||
    !isNonNegativeInt(r.totalInr)
  ) {
    return false;
  }

  const sumSeats = r.seats.reduce((acc, s) => acc + s.priceInr, 0);
  if (sumSeats !== r.ticketSubtotalInr || r.ticketSubtotalInr + r.demoFeeInr !== r.totalInr) {
    return false;
  }

  return true;
}

export interface ListBookingsResult {
  records: DemoBookingRecord[];
  storageAvailable: boolean;
  skippedCorruptedCount: number;
}

function readEnvelopeFromStorage(storage: StorageLike | null): ListBookingsResult {
  if (!storage) {
    return { records: [], storageAvailable: false, skippedCorruptedCount: 0 };
  }

  let raw: string | null = null;
  try {
    raw = storage.getItem(DEMO_BOOKINGS_STORAGE_KEY);
  } catch {
    return { records: [], storageAvailable: false, skippedCorruptedCount: 0 };
  }

  if (!raw) {
    return { records: [], storageAvailable: true, skippedCorruptedCount: 0 };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { records: [], storageAvailable: true, skippedCorruptedCount: 1 };
  }

  if (
    !parsed ||
    typeof parsed !== 'object' ||
    Array.isArray(parsed) ||
    (parsed as Partial<StoredBookingsEnvelope>).version !== DEMO_BOOKING_RECORD_VERSION ||
    !Array.isArray((parsed as Partial<StoredBookingsEnvelope>).records)
  ) {
    return { records: [], storageAvailable: true, skippedCorruptedCount: 1 };
  }

  const rawRecords = (parsed as StoredBookingsEnvelope).records;
  const validRecords: DemoBookingRecord[] = [];
  const seenBookingIds = new Set<string>();
  let skippedCorruptedCount = 0;

  for (const item of rawRecords) {
    if (isValidDemoBookingRecord(item) && !seenBookingIds.has(item.bookingId)) {
      seenBookingIds.add(item.bookingId);
      validRecords.push(item);
    } else {
      skippedCorruptedCount += 1;
    }
  }

  validRecords.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  return {
    records: validRecords,
    storageAvailable: true,
    skippedCorruptedCount,
  };
}

/**
 * Reads all valid simulated booking records sorted newest first.
 */
export function listDemoBookings(
  storage: StorageLike | null = getDefaultSessionStorage(),
): ListBookingsResult {
  return readEnvelopeFromStorage(storage);
}

export function getDemoBookingById(
  bookingId: string | undefined,
  storage: StorageLike | null = getDefaultSessionStorage(),
): { booking: DemoBookingRecord | null; storageAvailable: boolean } {
  if (!bookingId || !bookingId.trim()) {
    return { booking: null, storageAvailable: Boolean(storage) };
  }
  const { records, storageAvailable } = readEnvelopeFromStorage(storage);
  const found = records.find((r) => r.bookingId === bookingId.trim()) ?? null;
  return { booking: found, storageAvailable };
}

export function findLatestBookingForShowtime(
  canonicalShowtimeId: string | undefined,
  storage: StorageLike | null = getDefaultSessionStorage(),
): DemoBookingRecord | null {
  if (!canonicalShowtimeId) return null;
  const { records } = readEnvelopeFromStorage(storage);
  return records.find((r) => r.showtimeId === canonicalShowtimeId) ?? null;
}

export function resolveConfirmationRouteBooking(
  showId: string | undefined,
  bookingId: string | undefined,
  storage: StorageLike | null = getDefaultSessionStorage(),
  referenceNow: Date = new Date(),
): ConfirmationRouteLookupResult {
  if (!bookingId || !showId) {
    return { found: false, reason: storage ? 'not-found' : 'storage-unavailable' };
  }

  const { booking, storageAvailable } = getDemoBookingById(bookingId, storage);
  if (!storageAvailable) {
    return { found: false, reason: 'storage-unavailable' };
  }

  if (!booking) {
    return { found: false, reason: 'not-found' };
  }

  const resolvedShow = resolveShowtimeById(showId, referenceNow);
  if (resolvedShow) {
    if (resolvedShow.isLegacyAlias) {
      // Legacy alias only matches if the booking belongs to that movie's resolved or exact showtime
      if (booking.showtimeId === resolvedShow.showtime.id) {
        return {
          found: true,
          booking,
          canonicalShowtimeId: resolvedShow.showtime.id,
          isLegacyAlias: true,
        };
      }
      return { found: false, reason: 'showtime-mismatch', booking };
    }

    if (booking.showtimeId !== resolvedShow.showtime.id) {
      return { found: false, reason: 'showtime-mismatch', booking };
    }

    return {
      found: true,
      booking,
      canonicalShowtimeId: resolvedShow.showtime.id,
      isLegacyAlias: false,
    };
  }

  // Fallback exact canonical match (in case the booking is viewed after its showtime elapsed or rolled over)
  if (booking.showtimeId === showId.trim()) {
    return {
      found: true,
      booking,
      canonicalShowtimeId: booking.showtimeId,
      isLegacyAlias: false,
    };
  }

  return { found: false, reason: 'showtime-mismatch', booking };
}

let bookingSequence = 0;

function generateBookingReference(
  eligibility: EligibleBookingScreening,
  existingIds: Set<string>,
  now: Date,
): string {
  const datePart = eligibility.showtime.dateKey.replaceAll('-', '').slice(2); // YYMMDD
  for (let attempt = 0; attempt < 25; attempt += 1) {
    bookingSequence += 1;
    const entropy = ((now.getTime() + bookingSequence * 7919) >>> 0)
      .toString(36)
      .toUpperCase()
      .slice(-4)
      .padStart(4, '0');
    const candidate = `FS-${datePart}-${entropy}`;
    if (!existingIds.has(candidate)) {
      return candidate;
    }
  }
  return `FS-${datePart}-${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

export interface CreateDemoBookingInput {
  showId: string | undefined;
  selectedSeatIds: string[];
  acknowledged: boolean;
  submissionToken?: string | null;
  storage?: StorageLike | null;
  referenceNow?: Date;
}

/**
 * Validates screening & seats from trusted local data, persists an idempotent
 * demo booking record in sessionStorage, and clears the screening draft only
 * after persistence is verified.
 */
export function createDemoBooking(
  input: CreateDemoBookingInput,
): CreateDemoBookingResult {
  const {
    showId,
    selectedSeatIds,
    acknowledged,
    submissionToken,
    storage = getDefaultSessionStorage(),
    referenceNow = new Date(),
  } = input;

  if (!acknowledged) {
    return {
      ok: false,
      reason: 'missing-acknowledgment',
      message: 'Please acknowledge the simulated booking disclosure before confirming.',
    };
  }

  const check = revalidateBookingContinue(showId, selectedSeatIds, referenceNow);
  if (!check.valid) {
    return {
      ok: false,
      reason: check.reason,
      message: check.message,
    };
  }

  if (!storage) {
    return {
      ok: false,
      reason: 'storage-unavailable',
      message: 'Session storage is unavailable in this browser context. Your booking draft could not be saved.',
    };
  }

  const canonicalShowId = check.eligibility.showtime.id;
  const loadedDraft = loadBookingDraft(canonicalShowId, check.layout, storage);
  const effectiveToken =
    submissionToken?.trim() ||
    loadedDraft.submissionToken ||
    `manual-${canonicalShowId}-${check.selectedSeats.map((s) => s.id).join('-')}`;

  const { records, storageAvailable } = readEnvelopeFromStorage(storage);
  if (!storageAvailable) {
    return {
      ok: false,
      reason: 'storage-unavailable',
      message: 'Session storage could not be accessed.',
    };
  }

  // Explicit idempotency guard: avoid creating duplicates for the same draft submission
  const existingForToken = records.find(
    (rec) =>
      rec.showtimeId === canonicalShowId &&
      rec.draftSubmissionToken === effectiveToken,
  );

  if (existingForToken) {
    clearBookingDraft(canonicalShowId, storage);
    return {
      ok: true,
      booking: existingForToken,
      deduplicated: true,
      draftCleared: true,
    };
  }

  // Confirm eligibility once more cleanly
  const recheck = resolveBookingEligibility(canonicalShowId, referenceNow);
  if (!recheck.eligible) {
    return {
      ok: false,
      reason: recheck.reason,
      message: 'This screening is no longer open for demo confirmation.',
    };
  }

  const existingIds = new Set(records.map((r) => r.bookingId));
  const bookingId = generateBookingReference(check.eligibility, existingIds, referenceNow);

  const newRecord: DemoBookingRecord = {
    version: DEMO_BOOKING_RECORD_VERSION,
    bookingId,
    showtimeId: canonicalShowId,
    movieId: check.eligibility.movie.id,
    movieSlug: check.eligibility.movie.slug,
    movieTitle: check.eligibility.movie.title,
    posterUrl: check.eligibility.movie.posterUrl,
    cinemaId: check.eligibility.cinema.id,
    cinemaSlug: check.eligibility.cinema.slug,
    cinemaName: check.eligibility.cinema.name,
    auditorium: check.layout.auditoriumName,
    dateKey: check.eligibility.showtime.dateKey,
    timeLabel: check.eligibility.showtime.timeLabel,
    format: check.eligibility.showtime.format,
    language: check.eligibility.showtime.language,
    selectedSeatIds: check.selectedSeats.map((s) => s.id),
    seats: check.selectedSeats.map((s) => ({
      id: s.id,
      label: s.label,
      category: s.category,
      priceInr: s.priceInr,
      isAccessible: s.isAccessible,
    })),
    categoryBreakdown: check.totals.categoryBreakdown,
    ticketSubtotalInr: check.totals.ticketSubtotalInr,
    demoFeeInr: check.totals.demoFeeInr,
    totalInr: check.totals.totalInr,
    createdAt: referenceNow.toISOString(),
    status: 'demo-confirmed',
    draftSubmissionToken: effectiveToken,
  };

  const nextEnvelope: StoredBookingsEnvelope = {
    version: DEMO_BOOKING_RECORD_VERSION,
    records: [newRecord, ...records],
  };

  try {
    storage.setItem(DEMO_BOOKINGS_STORAGE_KEY, JSON.stringify(nextEnvelope));
    const verified = getDemoBookingById(bookingId, storage);
    if (!verified.booking) {
      return {
        ok: false,
        reason: 'storage-write-failed',
        message: 'We could not verify saving your demo booking. Your selected seats remain preserved.',
      };
    }
  } catch {
    return {
      ok: false,
      reason: 'storage-write-failed',
      message: 'Unable to save your demo booking in session storage. Your draft seats remain untouched.',
    };
  }

  // Clear draft ONLY after confirmed persistence
  clearBookingDraft(canonicalShowId, storage);

  return {
    ok: true,
    booking: newRecord,
    deduplicated: false,
    draftCleared: true,
  };
}
