import type { CsrfTokenPayload, FetchLike, ProblemDetailPayload } from './authClient.ts';
import { getApiBaseUrl } from './env.ts';

export type HoldStatus = 'ACTIVE' | 'RELEASED' | 'EXPIRED' | 'CONFIRMED';
export type BackendBookingStatus = 'CONFIRMED';
export type CheckoutMode = 'DEMO';
export type SeatCategoryUpper = 'CLASSIC' | 'PREMIUM' | 'ROYAL';

export interface HoldSeatItemDto {
  seatId: string;
  seatCode: string;
  category: SeatCategoryUpper;
  priceInr: number;
}

export interface SeatHoldDto {
  holdId: string;
  showtimeId: string;
  status: HoldStatus;
  createdAt: string;
  expiresAt: string;
  releasedAt: string | null;
  serverTime?: string | null;
  remainingSeconds: number;
  seatCount: number;
  ticketSubtotalInr: number;
  seats: HoldSeatItemDto[];
  movieSlug: string;
  movieTitle: string;
  cinemaSlug: string;
  cinemaName: string;
  auditoriumName: string;
  screeningDateIst: string;
  screeningTimeIst: string;
  showtimeStartsAt: string;
  format: string;
  language: string;
  bookingId: string | null;
}

export interface PersistentBookingSeatItemDto {
  seatId: string;
  seatCode: string;
  category: SeatCategoryUpper;
  priceInr: number;
}

export interface PersistentBookingDto {
  bookingId: string;
  holdId: string;
  showtimeId: string;
  status: BackendBookingStatus;
  checkoutMode: CheckoutMode;
  paymentCaptured: boolean;
  demoNotice: string;
  confirmedAt: string;
  seatCount: number;
  ticketSubtotalInr: number;
  seats: PersistentBookingSeatItemDto[];
  movieId: string;
  movieSlug: string;
  movieTitle: string;
  cinemaId: string;
  cinemaSlug: string;
  cinemaName: string;
  auditoriumCode: string;
  auditoriumName: string;
  screeningDateIst: string;
  screeningTimeIst: string;
  showtimeStartsAt: string;
  format: string;
  language: string;
}

export interface PersistentBookingListDto {
  bookings: PersistentBookingDto[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

export interface ConflictingSeatDetail {
  seatId: string;
  seatCode: string;
  reason: string;
}

export interface ExistingActiveHoldSummary {
  holdId: string;
  showtimeId: string;
  expiresAt: string;
}

export type CheckoutErrorCode =
  | 'AUTHENTICATION_REQUIRED'
  | 'CSRF_TOKEN_INVALID'
  | 'ACCESS_DENIED'
  | 'NOT_FOUND'
  | 'SEAT_UNAVAILABLE'
  | 'ACTIVE_HOLD_EXISTS'
  | 'HOLD_EXPIRED'
  | 'HOLD_ALREADY_CONFIRMED'
  | 'HOLD_NOT_ACTIVE'
  | 'HOLD_STATE_INCONSISTENT'
  | 'SCREENING_NOT_BOOKABLE'
  | 'IDEMPOTENCY_KEY_REUSED'
  | 'INVALID_IDEMPOTENCY_KEY'
  | 'INVALID_SEAT_SELECTION'
  | 'RESERVATION_CONTENTION'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'SERVER_ERROR'
  | 'INVALID_RESPONSE';

interface ExtendedProblemDetail extends ProblemDetailPayload {
  conflictingSeats?: ConflictingSeatDetail[];
  existingHold?: ExistingActiveHoldSummary;
  bookingId?: string;
}

export class CheckoutApiError extends Error {
  readonly code: CheckoutErrorCode;
  readonly status: number;
  readonly conflictingSeats?: ConflictingSeatDetail[];
  readonly existingHold?: ExistingActiveHoldSummary;
  readonly bookingId?: string;

  constructor(
    code: CheckoutErrorCode,
    message: string,
    status: number,
    extras?: {
      conflictingSeats?: ConflictingSeatDetail[];
      existingHold?: ExistingActiveHoldSummary;
      bookingId?: string;
    },
  ) {
    super(message);
    this.name = 'CheckoutApiError';
    this.code = code;
    this.status = status;
    this.conflictingSeats = extras?.conflictingSeats;
    this.existingHold = extras?.existingHold;
    this.bookingId = extras?.bookingId;
  }
}

export interface CsrfProvider {
  ensureCsrfToken: (signal?: AbortSignal) => Promise<CsrfTokenPayload>;
  clearCsrfToken: () => void;
}

export interface CheckoutClientOptions {
  baseUrl?: string;
  fetchFn?: FetchLike;
  timeoutMs?: number;
}

const VALID_HOLD_STATUSES = new Set<HoldStatus>(['ACTIVE', 'RELEASED', 'EXPIRED', 'CONFIRMED']);
const VALID_CATEGORIES = new Set<SeatCategoryUpper>(['CLASSIC', 'PREMIUM', 'ROYAL']);

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function isNonNegativeInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0;
}

function normalizeBaseUrl(baseUrl?: string): string {
  if (baseUrl === undefined) return 'http://localhost:8080';
  const candidate = baseUrl.trim();
  if (candidate === '' || candidate === '/' || candidate === 'same-origin') return '';
  return candidate.replace(/\/+$/, '');
}

function validateSeatItems(raw: unknown): raw is HoldSeatItemDto[] {
  if (!Array.isArray(raw) || raw.length === 0) return false;
  return raw.every((item) => {
    if (!item || typeof item !== 'object') return false;
    const s = item as Partial<HoldSeatItemDto>;
    return (
      isNonEmptyString(s.seatId) &&
      isNonEmptyString(s.seatCode) &&
      typeof s.category === 'string' &&
      VALID_CATEGORIES.has(s.category as SeatCategoryUpper) &&
      isNonNegativeInt(s.priceInr)
    );
  });
}

function validateSeatHold(raw: unknown): SeatHoldDto {
  if (!raw || typeof raw !== 'object') {
    throw new CheckoutApiError('INVALID_RESPONSE', 'Unexpected hold payload returned by server.', 502);
  }
  const h = raw as Partial<SeatHoldDto>;
  if (
    !isNonEmptyString(h.holdId) ||
    !isNonEmptyString(h.showtimeId) ||
    typeof h.status !== 'string' ||
    !VALID_HOLD_STATUSES.has(h.status as HoldStatus) ||
    !isNonEmptyString(h.expiresAt) ||
    !isNonEmptyString(h.createdAt) ||
    !isNonNegativeInt(h.seatCount) ||
    !isNonNegativeInt(h.ticketSubtotalInr) ||
    !validateSeatItems(h.seats)
  ) {
    throw new CheckoutApiError('INVALID_RESPONSE', 'Seat hold response is missing required fields.', 502);
  }
  return {
    ...(h as SeatHoldDto),
    bookingId: typeof h.bookingId === 'string' && h.bookingId.trim().length > 0 ? h.bookingId : null,
    releasedAt: typeof h.releasedAt === 'string' ? h.releasedAt : null,
    serverTime: typeof h.serverTime === 'string' ? h.serverTime : null,
  };
}

function validateBooking(raw: unknown): PersistentBookingDto {
  if (!raw || typeof raw !== 'object') {
    throw new CheckoutApiError('INVALID_RESPONSE', 'Unexpected booking payload returned by server.', 502);
  }
  const b = raw as Partial<PersistentBookingDto>;
  if (
    !isNonEmptyString(b.bookingId) ||
    !isNonEmptyString(b.holdId) ||
    !isNonEmptyString(b.showtimeId) ||
    b.status !== 'CONFIRMED' ||
    !isNonEmptyString(b.confirmedAt) ||
    !isNonNegativeInt(b.seatCount) ||
    !isNonNegativeInt(b.ticketSubtotalInr) ||
    !validateSeatItems(b.seats)
  ) {
    throw new CheckoutApiError('INVALID_RESPONSE', 'Booking confirmation response is missing required fields.', 502);
  }
  return {
    ...(b as PersistentBookingDto),
    checkoutMode: 'DEMO',
    paymentCaptured: false,
    demoNotice:
      typeof b.demoNotice === 'string' && b.demoNotice.trim().length > 0
        ? b.demoNotice
        : 'Demo booking confirmation only — no real payment was captured.',
  };
}

function mapProblemErrorCode(status: number, rawCode?: string): CheckoutErrorCode {
  switch (rawCode) {
    case 'AUTHENTICATION_REQUIRED':
      return 'AUTHENTICATION_REQUIRED';
    case 'CSRF_TOKEN_INVALID':
      return 'CSRF_TOKEN_INVALID';
    case 'ACCESS_DENIED':
      return 'ACCESS_DENIED';
    case 'RESOURCE_NOT_FOUND':
      return 'NOT_FOUND';
    case 'SEAT_UNAVAILABLE':
      return 'SEAT_UNAVAILABLE';
    case 'ACTIVE_HOLD_EXISTS':
      return 'ACTIVE_HOLD_EXISTS';
    case 'HOLD_EXPIRED':
      return 'HOLD_EXPIRED';
    case 'HOLD_ALREADY_CONFIRMED':
      return 'HOLD_ALREADY_CONFIRMED';
    case 'HOLD_NOT_ACTIVE':
      return 'HOLD_NOT_ACTIVE';
    case 'HOLD_STATE_INCONSISTENT':
      return 'HOLD_STATE_INCONSISTENT';
    case 'SCREENING_NOT_BOOKABLE':
      return 'SCREENING_NOT_BOOKABLE';
    case 'IDEMPOTENCY_KEY_REUSED':
      return 'IDEMPOTENCY_KEY_REUSED';
    case 'INVALID_IDEMPOTENCY_KEY':
      return 'INVALID_IDEMPOTENCY_KEY';
    case 'INVALID_SEAT_SELECTION':
      return 'INVALID_SEAT_SELECTION';
    case 'RESERVATION_CONTENTION':
      return 'RESERVATION_CONTENTION';
    default:
      break;
  }
  if (status === 401) return 'AUTHENTICATION_REQUIRED';
  if (status === 403) return 'ACCESS_DENIED';
  if (status === 404) return 'NOT_FOUND';
  if (status >= 500) return 'SERVER_ERROR';
  return 'SERVER_ERROR';
}

async function parseCheckoutError(response: Response): Promise<CheckoutApiError> {
  let problem: ExtendedProblemDetail | undefined;
  try {
    const text = await response.text();
    if (text.trim().length > 0) {
      problem = JSON.parse(text) as ExtendedProblemDetail;
    }
  } catch {
    // Non-JSON response
  }

  const code = mapProblemErrorCode(response.status, problem?.errorCode);
  const fallbackMessage: Record<CheckoutErrorCode, string> = {
    AUTHENTICATION_REQUIRED: 'Please sign in to continue with your booking.',
    CSRF_TOKEN_INVALID: 'Your security token expired. Please retry.',
    ACCESS_DENIED: 'A customer account is required for seat holds and bookings.',
    NOT_FOUND: 'The requested hold or booking could not be found.',
    SEAT_UNAVAILABLE: 'One or more selected seats are no longer available.',
    ACTIVE_HOLD_EXISTS: 'You already have an active seat hold for this screening.',
    HOLD_EXPIRED: 'Your seat hold has expired. Please select your seats again.',
    HOLD_ALREADY_CONFIRMED: 'This seat hold has already been confirmed.',
    HOLD_NOT_ACTIVE: 'This seat hold is no longer active.',
    HOLD_STATE_INCONSISTENT: 'Hold pricing or seat status could not be verified.',
    SCREENING_NOT_BOOKABLE: 'This screening is no longer open for booking.',
    IDEMPOTENCY_KEY_REUSED: 'This request key was already used for a different action.',
    INVALID_IDEMPOTENCY_KEY: 'Missing or invalid request idempotency key.',
    INVALID_SEAT_SELECTION: 'Please select between 1 and 6 valid seats.',
    RESERVATION_CONTENTION: 'Reservation service is busy. Please try again.',
    NETWORK_ERROR: 'Unable to reach the FlickSeat server. Check your connection and retry.',
    TIMEOUT: 'The request timed out before the server responded.',
    SERVER_ERROR: 'The server encountered an unexpected error. Please try again.',
    INVALID_RESPONSE: 'Received an unexpected response from the server.',
  };

  return new CheckoutApiError(
    code,
    problem?.detail?.trim() || fallbackMessage[code],
    response.status,
    {
      conflictingSeats: Array.isArray(problem?.conflictingSeats) ? problem.conflictingSeats : undefined,
      existingHold:
        problem?.existingHold && typeof problem.existingHold === 'object'
          ? problem.existingHold
          : undefined,
      bookingId: typeof problem?.bookingId === 'string' ? problem.bookingId : undefined,
    },
  );
}

export function createCheckoutClient(options: CheckoutClientOptions = {}) {
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  const fetchFn: FetchLike = options.fetchFn ?? ((input, init) => globalThis.fetch(input, init));
  const defaultTimeoutMs = options.timeoutMs ?? 12_000;

  async function requestWithTimeout(
    url: string,
    init: RequestInit,
    externalSignal?: AbortSignal,
  ): Promise<Response> {
    const controller = new AbortController();
    let timedOut = false;

    const timer = globalThis.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, defaultTimeoutMs);

    const onExternalAbort = () => controller.abort();
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      return await fetchFn(url, { ...init, signal: controller.signal });
    } catch (err) {
      if (externalSignal?.aborted) {
        throw err;
      }
      if (timedOut) {
        throw new CheckoutApiError(
          'TIMEOUT',
          'The server took too long to respond. Checking your hold status before retrying.',
          0,
        );
      }
      throw new CheckoutApiError(
        'NETWORK_ERROR',
        'Unable to reach the FlickSeat server. Check your connection and retry.',
        0,
      );
    } finally {
      globalThis.clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    }
  }

  async function createSeatHold(
    showtimeId: string,
    seatIds: string[],
    idempotencyKey: string,
    csrfProvider: CsrfProvider,
    signal?: AbortSignal,
  ): Promise<{ hold: SeatHoldDto; created: boolean }> {
    const csrf = await csrfProvider.ensureCsrfToken(signal);
    const response = await requestWithTimeout(
      `${baseUrl}/api/v1/showtimes/${encodeURIComponent(showtimeId)}/holds`,
      {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'Idempotency-Key': idempotencyKey,
          [csrf.headerName]: csrf.token,
        },
        body: JSON.stringify({ seatIds }),
      },
      signal,
    );

    if (!response.ok) {
      const error = await parseCheckoutError(response);
      if (error.code === 'CSRF_TOKEN_INVALID') {
        csrfProvider.clearCsrfToken();
      }
      throw error;
    }

    const body = (await response.json()) as unknown;
    return { hold: validateSeatHold(body), created: response.status === 201 };
  }

  async function getSeatHold(holdId: string, signal?: AbortSignal): Promise<SeatHoldDto> {
    const response = await requestWithTimeout(
      `${baseUrl}/api/v1/holds/${encodeURIComponent(holdId)}`,
      {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      },
      signal,
    );

    if (!response.ok) {
      throw await parseCheckoutError(response);
    }

    return validateSeatHold((await response.json()) as unknown);
  }

  async function releaseSeatHold(
    holdId: string,
    csrfProvider: CsrfProvider,
    signal?: AbortSignal,
  ): Promise<SeatHoldDto> {
    const csrf = await csrfProvider.ensureCsrfToken(signal);
    const response = await requestWithTimeout(
      `${baseUrl}/api/v1/holds/${encodeURIComponent(holdId)}`,
      {
        method: 'DELETE',
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          [csrf.headerName]: csrf.token,
        },
      },
      signal,
    );

    if (!response.ok) {
      const error = await parseCheckoutError(response);
      if (error.code === 'CSRF_TOKEN_INVALID') {
        csrfProvider.clearCsrfToken();
      }
      throw error;
    }

    return validateSeatHold((await response.json()) as unknown);
  }

  async function confirmSeatHold(
    holdId: string,
    idempotencyKey: string,
    csrfProvider: CsrfProvider,
    options?: { acknowledgment?: boolean },
    signal?: AbortSignal,
  ): Promise<{ booking: PersistentBookingDto; created: boolean }> {
    const csrf = await csrfProvider.ensureCsrfToken(signal);
    const response = await requestWithTimeout(
      `${baseUrl}/api/v1/holds/${encodeURIComponent(holdId)}/confirm`,
      {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'Idempotency-Key': idempotencyKey,
          [csrf.headerName]: csrf.token,
        },
        body: JSON.stringify(
          options?.acknowledgment !== undefined ? { acknowledgment: options.acknowledgment } : {},
        ),
      },
      signal,
    );

    if (!response.ok) {
      const error = await parseCheckoutError(response);
      if (error.code === 'CSRF_TOKEN_INVALID') {
        csrfProvider.clearCsrfToken();
      }
      throw error;
    }

    const body = (await response.json()) as unknown;
    return { booking: validateBooking(body), created: response.status === 201 };
  }

  async function getBooking(
    bookingId: string,
    signal?: AbortSignal,
  ): Promise<PersistentBookingDto> {
    const response = await requestWithTimeout(
      `${baseUrl}/api/v1/bookings/${encodeURIComponent(bookingId)}`,
      {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      },
      signal,
    );

    if (!response.ok) {
      throw await parseCheckoutError(response);
    }

    return validateBooking((await response.json()) as unknown);
  }

  async function listBookings(
    params: { page?: number; size?: number; holdId?: string } = {},
    signal?: AbortSignal,
  ): Promise<PersistentBookingListDto> {
    const page = Number.isInteger(params.page) && (params.page ?? 0) >= 0 ? params.page! : 0;
    const rawSize = Number.isInteger(params.size) ? params.size! : 10;
    const size = Math.min(50, Math.max(1, rawSize));

    const query = new URLSearchParams();
    query.set('page', String(page));
    query.set('size', String(size));
    if (params.holdId && params.holdId.trim().length > 0) {
      query.set('holdId', params.holdId.trim());
    }

    const response = await requestWithTimeout(
      `${baseUrl}/api/v1/bookings?${query.toString()}`,
      {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      },
      signal,
    );

    if (!response.ok) {
      throw await parseCheckoutError(response);
    }

    const raw = (await response.json()) as Partial<PersistentBookingListDto>;
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.bookings)) {
      throw new CheckoutApiError('INVALID_RESPONSE', 'Unexpected booking list response.', 502);
    }
    return {
      bookings: raw.bookings.map(validateBooking),
      page: isNonNegativeInt(raw.page) ? raw.page : page,
      size: isNonNegativeInt(raw.size) ? raw.size : size,
      totalElements: isNonNegativeInt(raw.totalElements) ? raw.totalElements : raw.bookings.length,
      totalPages: isNonNegativeInt(raw.totalPages) ? raw.totalPages : raw.bookings.length > 0 ? 1 : 0,
      hasNext: Boolean(raw.hasNext),
      hasPrevious: Boolean(raw.hasPrevious),
    };
  }

  async function listBookingsByHold(
    holdId: string,
    signal?: AbortSignal,
  ): Promise<PersistentBookingListDto> {
    return listBookings({ holdId, page: 0, size: 5 }, signal);
  }

  /**
   * Safely recovers booking state after a confirmation network timeout or dropped response
   * by checking hold status first and falling back to owner-scoped booking lookup by holdId.
   */
  async function recoverBookingAfterTimeout(
    holdId: string,
    signal?: AbortSignal,
  ): Promise<
    | { outcome: 'confirmed'; bookingId: string; booking?: PersistentBookingDto }
    | { outcome: 'active'; hold: SeatHoldDto }
    | { outcome: 'expired'; hold: SeatHoldDto }
    | { outcome: 'released'; hold: SeatHoldDto }
    | { outcome: 'unreachable' }
  > {
    try {
      const hold = await getSeatHold(holdId, signal);
      if (hold.status === 'CONFIRMED') {
        if (hold.bookingId) {
          try {
            const booking = await getBooking(hold.bookingId, signal);
            return { outcome: 'confirmed', bookingId: booking.bookingId, booking };
          } catch {
            return { outcome: 'confirmed', bookingId: hold.bookingId };
          }
        }
        const list = await listBookingsByHold(holdId, signal);
        if (list.bookings.length > 0) {
          return {
            outcome: 'confirmed',
            bookingId: list.bookings[0].bookingId,
            booking: list.bookings[0],
          };
        }
      }
      if (hold.status === 'EXPIRED') return { outcome: 'expired', hold };
      if (hold.status === 'RELEASED') return { outcome: 'released', hold };
      return { outcome: 'active', hold };
    } catch {
      return { outcome: 'unreachable' };
    }
  }

  return {
    createSeatHold,
    getSeatHold,
    releaseSeatHold,
    confirmSeatHold,
    getBooking,
    listBookings,
    listBookingsByHold,
    recoverBookingAfterTimeout,
  };
}

export const checkoutClient = createCheckoutClient({
  baseUrl: getApiBaseUrl(),
});

export function isPersistentBookingId(bookingId: string | undefined | null): boolean {
  return Boolean(bookingId && bookingId.trim().startsWith('bkg-'));
}
