import {
  getDefaultSessionStorage,
  loadBookingDraft,
  type StorageLike,
} from './bookingDraft.ts';
import { getCinemaById, type DemoCinema } from './cinemas.ts';
import { COMING_SOON_MOVIES, NOW_SHOWING_MOVIES, type MovieListing } from './movies.ts';
import {
  buildAuditoriumLayout,
  calculateBookingTotals,
  getSortedSelectedSeats,
  isSeatSelectable,
  MAX_BOOKING_SEATS,
  type AuditoriumLayout,
  type BookingTotals,
  type SelectedSeat,
} from './seats.ts';
import {
  isShowtimeElapsed,
  resolveShowtimeById,
  type DemoShowtime,
} from './showtimes.ts';

export type BookingIneligibleReason =
  | 'not-found'
  | 'unreleased'
  | 'elapsed'
  | 'sold-out'
  | 'unsupported-format';

export interface EligibleBookingScreening {
  eligible: true;
  showtime: DemoShowtime;
  movie: MovieListing;
  cinema: DemoCinema;
  isLegacyAlias: boolean;
}

export interface IneligibleBookingScreening {
  eligible: false;
  reason: BookingIneligibleReason;
  showId: string | undefined;
  showtime?: DemoShowtime;
  movie?: MovieListing;
  cinema?: DemoCinema;
  isLegacyAlias?: boolean;
}

export type BookingEligibilityResult =
  | EligibleBookingScreening
  | IneligibleBookingScreening;

export type ContinueValidationResult =
  | {
      valid: true;
      eligibility: EligibleBookingScreening;
      layout: AuditoriumLayout;
      selectedSeats: SelectedSeat[];
      totals: BookingTotals;
    }
  | {
      valid: false;
      reason: BookingIneligibleReason | 'no-seats' | 'too-many-seats' | 'unavailable-seats';
      message: string;
    };

export function resolveBookingEligibility(
  showId: string | undefined,
  referenceNow: Date = new Date(),
): BookingEligibilityResult {
  if (!showId || !showId.trim()) {
    return { eligible: false, reason: 'not-found', showId };
  }

  const trimmedId = showId.trim();
  const resolved = resolveShowtimeById(trimmedId, referenceNow);

  if (!resolved) {
    // Check if the caller tried an ID prefixed with a Coming Soon movie slug
    const comingSoonMatch = COMING_SOON_MOVIES.find(
      (movie) =>
        trimmedId.startsWith(`fs-${movie.slug}-`) ||
        trimmedId === movie.slug ||
        trimmedId === movie.id,
    );
    if (comingSoonMatch) {
      return {
        eligible: false,
        reason: 'unreleased',
        showId: trimmedId,
        movie: comingSoonMatch,
      };
    }

    return { eligible: false, reason: 'not-found', showId: trimmedId };
  }

  const { showtime, movie, cinema, isLegacyAlias } = resolved;

  if (movie.releaseStatus !== 'now-showing' || !NOW_SHOWING_MOVIES.some((m) => m.id === movie.id)) {
    return {
      eligible: false,
      reason: 'unreleased',
      showId: trimmedId,
      showtime,
      movie,
      cinema,
      isLegacyAlias,
    };
  }

  const canonicalCinema = getCinemaById(showtime.cinemaId);
  if (!canonicalCinema) {
    return {
      eligible: false,
      reason: 'not-found',
      showId: trimmedId,
    };
  }

  const formatSupported =
    movie.formats.includes(showtime.format) &&
    canonicalCinema.supportedFormats.includes(showtime.format);

  if (!formatSupported) {
    return {
      eligible: false,
      reason: 'unsupported-format',
      showId: trimmedId,
      showtime,
      movie,
      cinema: canonicalCinema,
      isLegacyAlias,
    };
  }

  if (isShowtimeElapsed(showtime, referenceNow)) {
    return {
      eligible: false,
      reason: 'elapsed',
      showId: trimmedId,
      showtime,
      movie,
      cinema: canonicalCinema,
      isLegacyAlias,
    };
  }

  if (showtime.availability === 'sold-out') {
    return {
      eligible: false,
      reason: 'sold-out',
      showId: trimmedId,
      showtime,
      movie,
      cinema: canonicalCinema,
      isLegacyAlias,
    };
  }

  return {
    eligible: true,
    showtime,
    movie,
    cinema: canonicalCinema,
    isLegacyAlias,
  };
}

export function revalidateBookingContinue(
  showId: string | undefined,
  selectedSeatIds: string[],
  referenceNow: Date = new Date(),
): ContinueValidationResult {
  const eligibility = resolveBookingEligibility(showId, referenceNow);
  if (!eligibility.eligible) {
    const messages: Record<BookingIneligibleReason, string> = {
      'not-found': 'This screening could not be found in the current demo schedule.',
      unreleased: 'Advance bookings are not open for Coming Soon titles.',
      elapsed: 'This showtime has already started. Please pick an upcoming screening.',
      'sold-out': 'All seats for this screening are marked unavailable.',
      'unsupported-format': 'This screening format is not supported at the selected venue.',
    };
    return {
      valid: false,
      reason: eligibility.reason,
      message: messages[eligibility.reason],
    };
  }

  if (selectedSeatIds.length === 0) {
    return {
      valid: false,
      reason: 'no-seats',
      message: 'Select at least one seat before continuing.',
    };
  }

  const uniqueRequestedIds = Array.from(new Set(selectedSeatIds));
  if (uniqueRequestedIds.length > MAX_BOOKING_SEATS) {
    return {
      valid: false,
      reason: 'too-many-seats',
      message: `A maximum of ${MAX_BOOKING_SEATS} seats can be selected per booking.`,
    };
  }

  const layout = buildAuditoriumLayout(eligibility.showtime, eligibility.cinema);
  for (const id of uniqueRequestedIds) {
    const seat = layout.seatById[id];
    if (!seat || !isSeatSelectable(seat)) {
      return {
        valid: false,
        reason: 'unavailable-seats',
        message: 'One or more selected seats are no longer available for this screening.',
      };
    }
  }

  const selectedSeats = getSortedSelectedSeats(uniqueRequestedIds, layout);
  if (selectedSeats.length === 0) {
    return {
      valid: false,
      reason: 'no-seats',
      message: 'Select at least one valid seat before continuing.',
    };
  }

  const totals = calculateBookingTotals(selectedSeats);

  return {
    valid: true,
    eligibility,
    layout,
    selectedSeats,
    totals,
  };
}

export type ReviewDraftValidationResult =
  | {
      valid: true;
      eligibility: EligibleBookingScreening;
      layout: AuditoriumLayout;
      selectedSeats: SelectedSeat[];
      totals: BookingTotals;
      submissionToken: string;
      droppedSeatIds: string[];
      exceededSeatLimit: boolean;
    }
  | {
      valid: false;
      reason: BookingIneligibleReason | 'empty-draft' | 'corrupted-draft' | 'too-many-seats';
      message: string;
      eligibility: BookingEligibilityResult;
      droppedSeatIds?: string[];
    };

export function validateBookingDraftForReview(
  showId: string | undefined,
  storage: StorageLike | null = getDefaultSessionStorage(),
  referenceNow: Date = new Date(),
): ReviewDraftValidationResult {
  const eligibility = resolveBookingEligibility(showId, referenceNow);
  if (!eligibility.eligible) {
    const messages: Record<BookingIneligibleReason, string> = {
      'not-found': 'This screening could not be found in the current demo schedule.',
      unreleased: 'Advance bookings are not open for Coming Soon titles.',
      elapsed: 'This showtime has already started. Please pick an upcoming screening.',
      'sold-out': 'All seats for this screening are marked unavailable.',
      'unsupported-format': 'This screening format is not supported at the selected venue.',
    };
    return {
      valid: false,
      reason: eligibility.reason,
      message: messages[eligibility.reason],
      eligibility,
    };
  }

  const layout = buildAuditoriumLayout(eligibility.showtime, eligibility.cinema);
  const loaded = loadBookingDraft(eligibility.showtime.id, layout, storage);

  if (loaded.hadCorruptedDraft) {
    return {
      valid: false,
      reason: 'corrupted-draft',
      message: 'Your saved seat draft could not be verified and was cleared. Please select your seats again.',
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
    };
  }

  if (loaded.seatIds.length === 0) {
    return {
      valid: false,
      reason: 'empty-draft',
      message:
        loaded.droppedSeatIds.length > 0
          ? 'Your previously drafted seats are unavailable for this screening. Select available seats to continue.'
          : 'No seats are currently selected for this screening.',
      eligibility,
      droppedSeatIds: loaded.droppedSeatIds,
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
    droppedSeatIds: loaded.droppedSeatIds,
    exceededSeatLimit: loaded.exceededSeatLimit,
  };
}
