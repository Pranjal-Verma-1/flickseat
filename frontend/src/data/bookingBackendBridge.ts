import {
  clearBookingDraft,
  getDefaultSessionStorage,
  loadBookingDraft,
  type DraftSeatPriceChange,
  type StorageLike,
} from './bookingDraft.ts';
import type { DemoCinema } from './cinemas.ts';
import {
  DEMO_BOOKING_RECORD_VERSION,
  DEMO_BOOKINGS_STORAGE_KEY,
  getDemoBookingById,
  listDemoBookings,
  type CreateDemoBookingResult,
  type DemoBookingRecord,
} from './demoBookings.ts';
import type { MovieListing } from './movies.ts';
import {
  calculateBookingTotals,
  getCategoryLabel,
  getSortedSelectedSeats,
  isSeatSelectable,
  MAX_BOOKING_SEATS,
  type AuditoriumLayout,
  type BookingTotals,
  type CategoryPricing,
  type Seat,
  type SeatCategory,
  type SeatInventoryStatus,
  type SeatRow,
  type SelectedSeat,
} from './seats.ts';
import type { DemoShowtime } from './showtimes.ts';
import type {
  ShowtimeSeatMap,
} from '../types/discovery.ts';

export type BackendIneligibleReason =
  | 'not-found'
  | 'legacy-alias'
  | 'missing-inventory'
  | 'unreleased'
  | 'elapsed'
  | 'sold-out'
  | 'no-available-seats'
  | 'unsupported-format';

export interface EligibleBackendSeatScreening {
  eligible: true;
  seatMap: ShowtimeSeatMap;
  showtime: DemoShowtime;
  movie: MovieListing;
  cinema: DemoCinema;
  layout: AuditoriumLayout;
}

export interface IneligibleBackendSeatScreening {
  eligible: false;
  reason: BackendIneligibleReason;
  showId: string | undefined;
  detailMessage?: string;
  showtime?: DemoShowtime;
  movie?: MovieListing;
  cinema?: DemoCinema;
}

export type BackendSeatMapEligibilityResult =
  | EligibleBackendSeatScreening
  | IneligibleBackendSeatScreening;

export type SeatSelectionReconcileResult =
  | {
      status: 'ok';
      eligibility: EligibleBackendSeatScreening;
      layout: AuditoriumLayout;
      selectedSeats: SelectedSeat[];
      totals: BookingTotals;
      priceChanges: DraftSeatPriceChange[];
    }
  | {
      status: 'price-changed';
      eligibility: EligibleBackendSeatScreening;
      layout: AuditoriumLayout;
      selectedSeats: SelectedSeat[];
      totals: BookingTotals;
      priceChanges: DraftSeatPriceChange[];
      message: string;
    }
  | {
      status: 'seats-unavailable';
      eligibility: EligibleBackendSeatScreening;
      layout: AuditoriumLayout;
      remainingSeatIds: string[];
      remainingSeats: SelectedSeat[];
      totals: BookingTotals;
      removedSeatIds: string[];
      removedSeatLabels: string[];
      priceChanges: DraftSeatPriceChange[];
      message: string;
    }
  | {
      status: 'empty';
      eligibility: EligibleBackendSeatScreening;
      layout: AuditoriumLayout;
      message: string;
    }
  | {
      status: 'too-many-seats';
      eligibility: EligibleBackendSeatScreening;
      layout: AuditoriumLayout;
      message: string;
    }
  | {
      status: 'ineligible';
      eligibility: IneligibleBackendSeatScreening;
      message: string;
    };

export type BackendReviewDraftValidationResult =
  | {
      valid: true;
      eligibility: EligibleBackendSeatScreening;
      layout: AuditoriumLayout;
      selectedSeats: SelectedSeat[];
      totals: BookingTotals;
      submissionToken: string;
      priceChanges: DraftSeatPriceChange[];
      hadLegacyDraft: boolean;
    }
  | {
      valid: false;
      reason:
        | BackendIneligibleReason
        | 'empty-draft'
        | 'corrupted-draft'
        | 'legacy-draft-discarded'
        | 'seats-unavailable'
        | 'too-many-seats';
      message: string;
      eligibility: BackendSeatMapEligibilityResult;
      droppedSeatIds?: string[];
      droppedSeatLabels?: string[];
      remainingSeatIds?: string[];
      remainingSeats?: SelectedSeat[];
      totals?: BookingTotals;
    };

const CATEGORY_DESCRIPTIONS: Record<SeatCategory, string> = {
  royal: 'Elevated rear gallery with generous legroom',
  premium: 'Acoustic sweet-spot center rows',
  classic: 'Closest to the big screen',
};

export function isLegacySampleAlias(showId: string | undefined): boolean {
  if (!showId) return false;
  return /^show-\d+$/i.test(showId.trim());
}

export function adaptSeatMapToScreeningMeta(seatMap: ShowtimeSeatMap): {
  showtime: DemoShowtime;
  movie: MovieListing;
  cinema: DemoCinema;
} {
  const showtime: DemoShowtime = {
    id: seatMap.showtimeId,
    movieId: seatMap.movieId,
    cinemaId: seatMap.cinemaId,
    dateKey: seatMap.dateKey,
    timeLabel: seatMap.timeLabel,
    time24: seatMap.time24,
    format: seatMap.format,
    language: seatMap.language,
    startingPriceInr: seatMap.startingAvailablePriceInr ?? seatMap.basePriceInr,
    availability: seatMap.availability,
    auditorium: seatMap.auditoriumName,
    isDemo: true,
  };

  const movie: MovieListing = {
    id: seatMap.movieId,
    slug: seatMap.movieSlug,
    title: seatMap.movieTitle,
    synopsis: '',
    expandedSynopsis: '',
    genre: '',
    durationMinutes: seatMap.movieDurationMinutes,
    language: seatMap.movieLanguage,
    ageRating: seatMap.movieAgeRating,
    posterUrl: seatMap.moviePosterUrl,
    posterAlt: `${seatMap.movieTitle} poster`,
    tagline: '',
    director: '',
    cast: [],
    releaseWindow: seatMap.movieReleaseStatus === 'now-showing' ? 'Now Showing' : 'Coming Soon',
    formats: [seatMap.format],
    sampleShowId: seatMap.showtimeId,
    releaseLabel: seatMap.movieReleaseStatus === 'now-showing' ? 'Now Showing' : 'Coming Soon',
    releaseStatus: seatMap.movieReleaseStatus,
    isDemo: true,
  };

  const cinema: DemoCinema = {
    id: seatMap.cinemaId,
    shortCode: seatMap.cinemaShortCode,
    slug: seatMap.cinemaSlug,
    name: seatMap.cinemaName,
    area: seatMap.cinemaArea,
    location: seatMap.cinemaArea,
    address: seatMap.cinemaArea,
    shortDescription: '',
    description: '',
    screenSummary: seatMap.auditoriumName,
    supportedFormats: [seatMap.format],
    auditoriumInfo: seatMap.auditoriumName,
    amenities: [],
    illustrationUrl: `/cinemas/${seatMap.cinemaSlug}.svg`,
    illustrationAlt: `${seatMap.cinemaName} illustration`,
    isDemo: true,
  };

  return { showtime, movie, cinema };
}

/**
 * Adapts the authoritative Phase 5.4A backend seat map payload directly into
 * UI-ready rows, categories, and per-seat prices without generating geometry,
 * simulated availability, or duplicate surcharges on the client.
 */
export function buildAuditoriumLayoutFromSeatMap(seatMap: ShowtimeSeatMap): AuditoriumLayout {
  const rowMap = new Map<string, SeatRow>();
  const rows: SeatRow[] = [];
  const seatById: Record<string, Seat> = {};

  for (const record of seatMap.seats) {
    const isUnavailable =
      !record.selectable ||
      record.status === 'blocked' ||
      record.status === 'held' ||
      record.status === 'booked';

    const availability = isUnavailable
      ? 'unavailable'
      : record.accessible
        ? 'accessible'
        : 'available';

    const inventoryStatus: SeatInventoryStatus =
      record.status === 'held'
        ? 'held'
        : record.status === 'booked'
          ? 'booked'
          : record.status === 'blocked' || !record.selectable
            ? 'blocked'
            : 'available';

    const seat: Seat = {
      id: record.id,
      label: record.seatCode,
      rowLabel: record.rowLabel,
      rowIndex: record.rowIndex,
      seatNumber: record.seatNumber,
      aisleAfter: record.aisleAfter,
      category: record.category,
      // Use persisted per-seat backend price directly (never add surcharge on frontend)
      priceInr: record.priceInr,
      availability,
      inventoryStatus,
    };

    seatById[seat.id] = seat;

    const rowKey = `${record.rowIndex}:${record.rowLabel}`;
    let row = rowMap.get(rowKey);
    if (!row) {
      row = {
        rowLabel: record.rowLabel,
        rowIndex: record.rowIndex,
        category: record.category,
        priceInr: record.priceInr,
        seats: [],
      };
      rowMap.set(rowKey, row);
      rows.push(row);
    }
    row.seats.push(seat);
  }

  const order: SeatCategory[] = ['royal', 'premium', 'classic'];
  const categories: CategoryPricing[] = order
    .map((categoryKey) => {
      const summary = seatMap.categoryPricing.find((c) => c.category === categoryKey);
      if (summary) {
        return {
          category: summary.category,
          label: summary.label,
          priceInr: summary.priceInr,
          description: CATEGORY_DESCRIPTIONS[summary.category],
        };
      }
      const firstRow = rows.find((r) => r.category === categoryKey);
      if (!firstRow) return null;
      return {
        category: categoryKey,
        label: getCategoryLabel(categoryKey),
        priceInr: firstRow.priceInr,
        description: CATEGORY_DESCRIPTIONS[categoryKey],
      };
    })
    .filter((item): item is CategoryPricing => item !== null);

  const accessibleSeats = seatMap.seats.filter((s) => s.accessible && s.selectable).length;

  return {
    showtimeId: seatMap.showtimeId,
    cinemaId: seatMap.cinemaId,
    auditoriumName: seatMap.auditoriumName,
    rowsPerScreen: seatMap.totalRows,
    seatsPerRow: seatMap.seatsPerRow,
    totalSeats: seatMap.totalSeats,
    availableSeats: seatMap.availableSeats,
    accessibleSeats,
    heldSeats: seatMap.heldSeats,
    bookedSeats: seatMap.bookedSeats,
    blockedSeats: seatMap.blockedSeats,
    categories,
    rows,
    seatById,
  };
}

/**
 * Evaluates screening eligibility strictly using authoritative backend seat-map flags.
 */
export function resolveSeatMapBookingEligibility(
  seatMap: ShowtimeSeatMap,
): BackendSeatMapEligibilityResult {
  const { showtime, movie, cinema } = adaptSeatMapToScreeningMeta(seatMap);

  if (seatMap.movieReleaseStatus !== 'now-showing') {
    return {
      eligible: false,
      reason: 'unreleased',
      showId: seatMap.showtimeId,
      showtime,
      movie,
      cinema,
    };
  }

  if (seatMap.elapsed) {
    return {
      eligible: false,
      reason: 'elapsed',
      showId: seatMap.showtimeId,
      showtime,
      movie,
      cinema,
    };
  }

  if (seatMap.availability === 'sold-out') {
    return {
      eligible: false,
      reason: 'sold-out',
      showId: seatMap.showtimeId,
      showtime,
      movie,
      cinema,
    };
  }

  if (seatMap.availableSeats === 0 || !seatMap.bookable || !seatMap.seats.some((s) => s.selectable)) {
    return {
      eligible: false,
      reason: 'no-available-seats',
      showId: seatMap.showtimeId,
      showtime,
      movie,
      cinema,
    };
  }

  const layout = buildAuditoriumLayoutFromSeatMap(seatMap);
  return {
    eligible: true,
    seatMap,
    showtime,
    movie,
    cinema,
    layout,
  };
}

export const INELIGIBLE_MESSAGES: Record<BackendIneligibleReason, string> = {
  'not-found': 'This screening could not be found in the live schedule.',
  'legacy-alias': 'Legacy sample booking URLs are retired. Choose a screening from the live schedule.',
  'missing-inventory':
    'Authoritative seat inventory is not yet ready for this screening. Retry shortly or choose another screening.',
  unreleased: 'Advance bookings are not open for Coming Soon titles.',
  elapsed: 'This showtime has already started in Asia/Kolkata. Please choose an upcoming screening.',
  'sold-out': 'All seats for this screening are sold out.',
  'no-available-seats': 'Zero selectable seats remain open in live auditorium inventory for this screening.',
  'unsupported-format': 'This screening format is not supported at the selected venue.',
};

/**
 * Reconciles locally selected seat IDs (and the user's known drafted price baseline)
 * against a fresh authoritative ShowtimeSeatMap response from PostgreSQL.
 */
export function reconcileSeatSelectionWithMap(
  selectedSeatIds: string[],
  knownSeatPrices: Record<string, number>,
  freshSeatMap: ShowtimeSeatMap,
): SeatSelectionReconcileResult {
  const eligibility = resolveSeatMapBookingEligibility(freshSeatMap);
  if (!eligibility.eligible) {
    return {
      status: 'ineligible',
      eligibility,
      message: INELIGIBLE_MESSAGES[eligibility.reason],
    };
  }

  const { layout } = eligibility;
  const uniqueRequestedIds = Array.from(new Set(selectedSeatIds));

  if (uniqueRequestedIds.length === 0) {
    return {
      status: 'empty',
      eligibility,
      layout,
      message: 'Select at least one available seat before continuing.',
    };
  }

  if (uniqueRequestedIds.length > MAX_BOOKING_SEATS) {
    return {
      status: 'too-many-seats',
      eligibility,
      layout,
      message: `A maximum of ${MAX_BOOKING_SEATS} seats can be selected per booking.`,
    };
  }

  const validIds: string[] = [];
  const removedSeatIds: string[] = [];
  const removedSeatLabels: string[] = [];

  for (const id of uniqueRequestedIds) {
    const seat = layout.seatById[id];
    if (seat && isSeatSelectable(seat)) {
      validIds.push(id);
    } else {
      removedSeatIds.push(id);
      removedSeatLabels.push(seat ? seat.label : id);
    }
  }

  const remainingSeats = getSortedSelectedSeats(validIds, layout);
  const remainingSeatIds = remainingSeats.map((s) => s.id);
  const totals = calculateBookingTotals(remainingSeats);

  const priceChanges: DraftSeatPriceChange[] = [];
  for (const seat of remainingSeats) {
    const previousPriceInr = knownSeatPrices[seat.id];
    if (previousPriceInr !== undefined && previousPriceInr !== seat.priceInr) {
      priceChanges.push({
        seatId: seat.id,
        seatLabel: seat.label,
        previousPriceInr,
        currentPriceInr: seat.priceInr,
      });
    }
  }

  if (removedSeatIds.length > 0) {
    const labelText = removedSeatLabels.join(', ');
    return {
      status: 'seats-unavailable',
      eligibility,
      layout,
      remainingSeatIds,
      remainingSeats,
      totals,
      removedSeatIds,
      removedSeatLabels,
      priceChanges,
      message:
        remainingSeats.length > 0
          ? `Seat(s) ${labelText} became unavailable and were removed. Your remaining selection and updated database totals require review before proceeding.`
          : `Seat(s) ${labelText} became unavailable. Please select available seats from the live chart.`,
    };
  }

  if (priceChanges.length > 0) {
    const summaryList = priceChanges
      .map((p) => `${p.seatLabel} (₹${p.previousPriceInr} → ₹${p.currentPriceInr})`)
      .join(', ');
    return {
      status: 'price-changed',
      eligibility,
      layout,
      selectedSeats: remainingSeats,
      totals,
      priceChanges,
      message: `Database pricing updated for ${summaryList}. Acknowledge the revised ticket subtotal of ₹${totals.ticketSubtotalInr} before proceeding.`,
    };
  }

  return {
    status: 'ok',
    eligibility,
    layout,
    selectedSeats: remainingSeats,
    totals,
    priceChanges: [],
  };
}

export function validateSeatMapDraftForReview(
  seatMap: ShowtimeSeatMap,
  storage: StorageLike | null = getDefaultSessionStorage(),
): BackendReviewDraftValidationResult {
  const eligibility = resolveSeatMapBookingEligibility(seatMap);
  if (!eligibility.eligible) {
    return {
      valid: false,
      reason: eligibility.reason,
      message: INELIGIBLE_MESSAGES[eligibility.reason],
      eligibility,
    };
  }

  const { layout } = eligibility;
  const loaded = loadBookingDraft(eligibility.showtime.id, layout, storage);

  if (loaded.hadCorruptedDraft) {
    return {
      valid: false,
      reason: 'corrupted-draft',
      message:
        'Your saved seat draft could not be verified and was cleared. Select your seats from the live seat map.',
      eligibility,
    };
  }

  if (loaded.exceededSeatLimit) {
    return {
      valid: false,
      reason: 'too-many-seats',
      message: `Saved draft exceeded the ${MAX_BOOKING_SEATS}-seat limit. Please review your seat selection.`,
      eligibility,
      droppedSeatIds: loaded.droppedSeatIds,
      droppedSeatLabels: loaded.droppedSeatLabels,
    };
  }

  if (loaded.hadLegacyDraft && loaded.droppedSeatIds.length > 0) {
    clearBookingDraft(eligibility.showtime.id, storage);
    return {
      valid: false,
      reason: 'legacy-draft-discarded',
      message: `Older simulated seat draft (${loaded.droppedSeatLabels.join(', ')}) was cleared because Booking now uses live database seat identifiers. Please pick your seats on the chart.`,
      eligibility,
      droppedSeatIds: loaded.droppedSeatIds,
      droppedSeatLabels: loaded.droppedSeatLabels,
    };
  }

  if (loaded.droppedSeatIds.length > 0) {
    const remainingSeats = getSortedSelectedSeats(loaded.seatIds, layout);
    const totals = calculateBookingTotals(remainingSeats);
    const labelList = loaded.droppedSeatLabels.join(', ');
    return {
      valid: false,
      reason: remainingSeats.length > 0 ? 'seats-unavailable' : 'empty-draft',
      message:
        remainingSeats.length > 0
          ? `Selected seat(s) ${labelList} became unavailable in live database inventory and were removed. Please confirm your updated seat selection on the seat map before completing review.`
          : `Selected seat(s) ${labelList} became unavailable in live database inventory. Select available seats to continue.`,
      eligibility,
      droppedSeatIds: loaded.droppedSeatIds,
      droppedSeatLabels: loaded.droppedSeatLabels,
      remainingSeatIds: loaded.seatIds,
      remainingSeats,
      totals,
    };
  }

  if (loaded.seatIds.length === 0) {
    return {
      valid: false,
      reason: 'empty-draft',
      message: 'No seats are currently selected for this screening.',
      eligibility,
    };
  }

  const selectedSeats = getSortedSelectedSeats(loaded.seatIds, layout);
  if (selectedSeats.length === 0) {
    return {
      valid: false,
      reason: 'empty-draft',
      message: 'No valid selectable seats were found in your draft.',
      eligibility,
    };
  }

  const totals = calculateBookingTotals(selectedSeats);
  return {
    valid: true,
    eligibility,
    layout,
    selectedSeats,
    totals,
    submissionToken: loaded.submissionToken ?? `review-${eligibility.showtime.id}`,
    priceChanges: loaded.priceChanges,
    hadLegacyDraft: loaded.hadLegacyDraft,
  };
}

let bridgeBookingSequence = 0;

function generateBridgeBookingId(dateKey: string, existingIds: Set<string>, now: Date): string {
  const datePart = dateKey.replaceAll('-', '').slice(2);
  for (let attempt = 0; attempt < 25; attempt += 1) {
    bridgeBookingSequence += 1;
    const entropy = ((now.getTime() + bridgeBookingSequence * 7919) >>> 0)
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

export interface CreateSeatMapDemoBookingInput {
  seatMap: ShowtimeSeatMap;
  selectedSeatIds: string[];
  knownSeatPrices?: Record<string, number>;
  acknowledged: boolean;
  priceChangeAcknowledged?: boolean;
  submissionToken?: string | null;
  storage?: StorageLike | null;
  referenceNow?: Date;
}

export function createDemoBookingFromSeatMap(
  input: CreateSeatMapDemoBookingInput,
): CreateDemoBookingResult | {
  ok: false;
  reason: 'seats-unavailable' | 'price-changed' | 'no-available-seats';
  message: string;
  reconcile: SeatSelectionReconcileResult;
} {
  const {
    seatMap,
    selectedSeatIds,
    knownSeatPrices = {},
    acknowledged,
    priceChangeAcknowledged = false,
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

  const reconciled = reconcileSeatSelectionWithMap(selectedSeatIds, knownSeatPrices, seatMap);
  if (reconciled.status === 'ineligible') {
    const mappedReason =
      reconciled.eligibility.reason === 'no-available-seats'
        ? 'no-available-seats'
        : reconciled.eligibility.reason === 'legacy-alias' ||
            reconciled.eligibility.reason === 'missing-inventory'
          ? 'not-found'
          : reconciled.eligibility.reason;
    if (mappedReason === 'no-available-seats') {
      return {
        ok: false,
        reason: 'no-available-seats',
        message: reconciled.message,
        reconcile: reconciled,
      };
    }
    return {
      ok: false,
      reason: mappedReason,
      message: reconciled.message,
    };
  }

  if (reconciled.status === 'empty') {
    return { ok: false, reason: 'no-seats', message: reconciled.message };
  }

  if (reconciled.status === 'too-many-seats') {
    return { ok: false, reason: 'too-many-seats', message: reconciled.message };
  }

  if (reconciled.status === 'seats-unavailable') {
    return {
      ok: false,
      reason: 'seats-unavailable',
      message: reconciled.message,
      reconcile: reconciled,
    };
  }

  if (reconciled.status === 'price-changed' && !priceChangeAcknowledged) {
    return {
      ok: false,
      reason: 'price-changed',
      message: reconciled.message,
      reconcile: reconciled,
    };
  }

  if (!storage) {
    return {
      ok: false,
      reason: 'storage-unavailable',
      message: 'Session storage is unavailable in this browser context. Your booking draft could not be saved.',
    };
  }

  const canonicalShowId = reconciled.eligibility.showtime.id;
  const loadedDraft = loadBookingDraft(canonicalShowId, reconciled.layout, storage);
  const effectiveToken =
    submissionToken?.trim() ||
    loadedDraft.submissionToken ||
    `manual-${canonicalShowId}-${reconciled.selectedSeats.map((s) => s.id).join('-')}`;

  const { records, storageAvailable } = listDemoBookings(storage);
  if (!storageAvailable) {
    return {
      ok: false,
      reason: 'storage-unavailable',
      message: 'Session storage could not be accessed.',
    };
  }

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

  const existingIds = new Set(records.map((r) => r.bookingId));
  const bookingId = generateBridgeBookingId(
    reconciled.eligibility.showtime.dateKey,
    existingIds,
    referenceNow,
  );

  const newRecord: DemoBookingRecord = {
    version: DEMO_BOOKING_RECORD_VERSION,
    bookingId,
    showtimeId: canonicalShowId,
    movieId: reconciled.eligibility.movie.id,
    movieSlug: reconciled.eligibility.movie.slug,
    movieTitle: reconciled.eligibility.movie.title,
    posterUrl: reconciled.eligibility.movie.posterUrl,
    cinemaId: reconciled.eligibility.cinema.id,
    cinemaSlug: reconciled.eligibility.cinema.slug,
    cinemaName: reconciled.eligibility.cinema.name,
    auditorium: reconciled.layout.auditoriumName,
    dateKey: reconciled.eligibility.showtime.dateKey,
    timeLabel: reconciled.eligibility.showtime.timeLabel,
    format: reconciled.eligibility.showtime.format,
    language: reconciled.eligibility.showtime.language,
    selectedSeatIds: reconciled.selectedSeats.map((s) => s.id),
    seats: reconciled.selectedSeats.map((s) => ({
      id: s.id,
      label: s.label,
      category: s.category,
      priceInr: s.priceInr,
      isAccessible: s.isAccessible,
    })),
    categoryBreakdown: reconciled.totals.categoryBreakdown,
    ticketSubtotalInr: reconciled.totals.ticketSubtotalInr,
    demoFeeInr: reconciled.totals.demoFeeInr,
    totalInr: reconciled.totals.totalInr,
    createdAt: referenceNow.toISOString(),
    status: 'demo-confirmed',
    draftSubmissionToken: effectiveToken,
  };

  const nextEnvelope = {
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

  clearBookingDraft(canonicalShowId, storage);
  return {
    ok: true,
    booking: newRecord,
    deduplicated: false,
    draftCleared: true,
  };
}
