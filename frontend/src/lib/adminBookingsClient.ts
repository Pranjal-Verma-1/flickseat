import type { FetchLike, ProblemDetailPayload } from './authClient.ts';
import { getApiBaseUrl } from './env.ts';

export const ADMIN_BOOKING_PAGE_SIZE = 20;
export const ADMIN_BOOKING_MAX_PAGE_SIZE = 50;

export const SUPPORTED_ADMIN_BOOKING_STATUSES = ['CONFIRMED'] as const;
export type AdminBookingStatus = (typeof SUPPORTED_ADMIN_BOOKING_STATUSES)[number];

export interface AdminBookingSummaryDto {
  bookingId: string;
  createdAt: string;
  confirmedAt: string;
  status: string;
  checkoutMode: string;
  paymentCollected: boolean;
  movieId: string;
  movieSlug: string;
  movieTitle: string;
  cinemaId: string;
  cinemaSlug: string;
  cinemaName: string;
  showtimeId: string;
  showtimeStartsAt: string;
  screeningDateIst: string;
  screeningTimeIst: string;
  seatCount: number;
  ticketSubtotalInr: number;
  totalAmountInr: number;
  currency: string;
}

export interface AdminBookingListDto {
  bookings: AdminBookingSummaryDto[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

export interface AdminBookingSeatItemDto {
  seatId: string;
  seatCode: string;
  category: string;
  priceInr: number;
}

export interface AdminBookingDetailDto {
  bookingId: string;
  createdAt: string;
  confirmedAt: string;
  status: string;
  checkoutMode: string;
  paymentCollected: boolean;
  demoNotice: string;
  movieId: string;
  movieSlug: string;
  movieTitle: string;
  cinemaId: string;
  cinemaSlug: string;
  cinemaName: string;
  auditoriumCode: string;
  auditoriumName: string;
  showtimeId: string;
  showtimeStartsAt: string;
  screeningDateIst: string;
  screeningTimeIst: string;
  timezone: string;
  format: string;
  language: string;
  seatCount: number;
  ticketSubtotalInr: number;
  totalAmountInr: number;
  currency: string;
  seats: AdminBookingSeatItemDto[];
}

export interface AdminBookingListParams {
  page?: number;
  size?: number;
  bookingId?: string;
  movieId?: string;
  cinemaId?: string;
  showtimeId?: string;
  status?: string;
  fromDate?: string;
  toDate?: string;
}

export type AdminBookingErrorCode =
  | 'AUTHENTICATION_REQUIRED'
  | 'ACCESS_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'NETWORK_ERROR'
  | 'SERVER_ERROR'
  | 'INVALID_RESPONSE';

export class AdminBookingApiError extends Error {
  readonly code: AdminBookingErrorCode;
  readonly status: number;

  constructor(code: AdminBookingErrorCode, message: string, status: number) {
    super(message);
    this.name = 'AdminBookingApiError';
    this.code = code;
    this.status = status;
  }
}

export interface AdminBookingsClientOptions {
  baseUrl?: string;
  fetchFn?: FetchLike;
}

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

/**
 * Validates and projects an admin booking summary into an allowlisted DTO
 * so unexpected fields or internal IDs are never retained.
 */
export function validateAdminBookingSummary(raw: unknown): AdminBookingSummaryDto {
  if (!raw || typeof raw !== 'object') {
    throw new AdminBookingApiError('INVALID_RESPONSE', 'Unexpected booking payload.', 502);
  }
  const b = raw as Partial<AdminBookingSummaryDto>;
  if (
    !isNonEmptyString(b.bookingId) ||
    !isNonEmptyString(b.createdAt) ||
    !isNonEmptyString(b.confirmedAt) ||
    !isNonEmptyString(b.status) ||
    !isNonEmptyString(b.checkoutMode) ||
    typeof b.paymentCollected !== 'boolean' ||
    !isNonEmptyString(b.movieId) ||
    !isNonEmptyString(b.movieTitle) ||
    !isNonEmptyString(b.cinemaId) ||
    !isNonEmptyString(b.cinemaName) ||
    !isNonEmptyString(b.showtimeId) ||
    !isNonEmptyString(b.showtimeStartsAt) ||
    !isNonNegativeInt(b.seatCount) ||
    !isNonNegativeInt(b.ticketSubtotalInr) ||
    !isNonNegativeInt(b.totalAmountInr) ||
    !isNonEmptyString(b.currency)
  ) {
    throw new AdminBookingApiError(
      'INVALID_RESPONSE',
      'Booking summary payload is missing required fields.',
      502,
    );
  }

  return {
    bookingId: b.bookingId,
    createdAt: b.createdAt,
    confirmedAt: b.confirmedAt,
    status: b.status,
    checkoutMode: b.checkoutMode,
    paymentCollected: b.paymentCollected,
    movieId: b.movieId,
    movieSlug: typeof b.movieSlug === 'string' ? b.movieSlug : '',
    movieTitle: b.movieTitle,
    cinemaId: b.cinemaId,
    cinemaSlug: typeof b.cinemaSlug === 'string' ? b.cinemaSlug : '',
    cinemaName: b.cinemaName,
    showtimeId: b.showtimeId,
    showtimeStartsAt: b.showtimeStartsAt,
    screeningDateIst: typeof b.screeningDateIst === 'string' ? b.screeningDateIst : '',
    screeningTimeIst: typeof b.screeningTimeIst === 'string' ? b.screeningTimeIst : '',
    seatCount: b.seatCount,
    ticketSubtotalInr: b.ticketSubtotalInr,
    totalAmountInr: b.totalAmountInr,
    currency: b.currency,
  };
}

export function validateAdminBookingList(raw: unknown): AdminBookingListDto {
  if (!raw || typeof raw !== 'object') {
    throw new AdminBookingApiError('INVALID_RESPONSE', 'Unexpected booking list response.', 502);
  }
  const l = raw as Partial<AdminBookingListDto>;
  if (!Array.isArray(l.bookings)) {
    throw new AdminBookingApiError('INVALID_RESPONSE', 'Booking list response missing array.', 502);
  }
  return {
    bookings: l.bookings.map(validateAdminBookingSummary),
    page: isNonNegativeInt(l.page) ? l.page : 0,
    size: isNonNegativeInt(l.size) ? l.size : ADMIN_BOOKING_PAGE_SIZE,
    totalElements: isNonNegativeInt(l.totalElements) ? l.totalElements : l.bookings.length,
    totalPages: isNonNegativeInt(l.totalPages) ? l.totalPages : l.bookings.length > 0 ? 1 : 0,
    hasNext: Boolean(l.hasNext),
    hasPrevious: Boolean(l.hasPrevious),
  };
}

function validateSeatItem(raw: unknown): AdminBookingSeatItemDto {
  if (!raw || typeof raw !== 'object') {
    throw new AdminBookingApiError('INVALID_RESPONSE', 'Unexpected booking seat payload.', 502);
  }
  const s = raw as Partial<AdminBookingSeatItemDto>;
  if (
    !isNonEmptyString(s.seatId) ||
    !isNonEmptyString(s.seatCode) ||
    !isNonEmptyString(s.category) ||
    !isNonNegativeInt(s.priceInr)
  ) {
    throw new AdminBookingApiError(
      'INVALID_RESPONSE',
      'Booking seat item is missing required fields.',
      502,
    );
  }
  return {
    seatId: s.seatId,
    seatCode: s.seatCode,
    category: s.category,
    priceInr: s.priceInr,
  };
}

/**
 * Validates and projects an admin booking detail response into an allowlisted DTO.
 */
export function validateAdminBookingDetail(raw: unknown): AdminBookingDetailDto {
  const summary = validateAdminBookingSummary(raw);
  const d = raw as Partial<AdminBookingDetailDto>;
  if (
    !isNonEmptyString(d.auditoriumCode) ||
    !isNonEmptyString(d.format) ||
    !isNonEmptyString(d.language) ||
    !Array.isArray(d.seats)
  ) {
    throw new AdminBookingApiError(
      'INVALID_RESPONSE',
      'Booking detail payload is missing required fields.',
      502,
    );
  }

  return {
    ...summary,
    demoNotice:
      typeof d.demoNotice === 'string' && d.demoNotice.trim().length > 0
        ? d.demoNotice
        : 'Demo checkout. No payment collected.',
    auditoriumCode: d.auditoriumCode,
    auditoriumName:
      typeof d.auditoriumName === 'string' && d.auditoriumName.trim().length > 0
        ? d.auditoriumName
        : d.auditoriumCode,
    timezone:
      typeof d.timezone === 'string' && d.timezone.trim().length > 0 ? d.timezone : 'Asia/Kolkata',
    format: d.format,
    language: d.language,
    seats: d.seats.map(validateSeatItem),
  };
}

export function buildAdminBookingQuery(params: AdminBookingListParams = {}): string {
  const query = new URLSearchParams();
  const page = Number.isInteger(params.page) && (params.page ?? 0) >= 0 ? params.page! : 0;
  const rawSize = Number.isInteger(params.size) ? params.size! : ADMIN_BOOKING_PAGE_SIZE;
  const size = Math.min(ADMIN_BOOKING_MAX_PAGE_SIZE, Math.max(1, rawSize));

  query.set('page', String(page));
  query.set('size', String(size));

  if (params.bookingId?.trim()) query.set('bookingId', params.bookingId.trim());
  if (params.movieId?.trim()) query.set('movieId', params.movieId.trim());
  if (params.cinemaId?.trim()) query.set('cinemaId', params.cinemaId.trim());
  if (params.showtimeId?.trim()) query.set('showtimeId', params.showtimeId.trim());
  if (params.status?.trim()) query.set('status', params.status.trim());
  if (params.fromDate?.trim()) query.set('fromDate', params.fromDate.trim());
  if (params.toDate?.trim()) query.set('toDate', params.toDate.trim());

  return query.toString();
}

function mapErrorCode(status: number, rawCode?: string): AdminBookingErrorCode {
  switch (rawCode) {
    case 'AUTHENTICATION_REQUIRED':
      return 'AUTHENTICATION_REQUIRED';
    case 'ACCESS_DENIED':
      return 'ACCESS_DENIED';
    case 'RESOURCE_NOT_FOUND':
      return 'NOT_FOUND';
    case 'VALIDATION_FAILED':
    case 'INVALID_QUERY_PARAMETER':
      return 'VALIDATION_FAILED';
    default:
      break;
  }
  if (status === 401) return 'AUTHENTICATION_REQUIRED';
  if (status === 403) return 'ACCESS_DENIED';
  if (status === 404) return 'NOT_FOUND';
  if (status === 400) return 'VALIDATION_FAILED';
  return 'SERVER_ERROR';
}

async function parseError(response: Response): Promise<AdminBookingApiError> {
  let problem: ProblemDetailPayload | undefined;
  try {
    const text = await response.text();
    if (text.trim().length > 0) problem = JSON.parse(text) as ProblemDetailPayload;
  } catch {
    // ignore non-JSON body
  }
  const code = mapErrorCode(response.status, problem?.errorCode);
  const fallback: Record<AdminBookingErrorCode, string> = {
    AUTHENTICATION_REQUIRED: 'Please sign in as an administrator to view bookings.',
    ACCESS_DENIED: 'Administrator privileges are required to view bookings.',
    NOT_FOUND: 'The requested booking record could not be found.',
    VALIDATION_FAILED: 'One or more booking filters are invalid. Please review and try again.',
    NETWORK_ERROR: 'Unable to reach the FlickSeat server. Check your connection and retry.',
    SERVER_ERROR: 'Unable to load booking records right now.',
    INVALID_RESPONSE: 'Received an unexpected response from the server.',
  };
  return new AdminBookingApiError(
    code,
    problem?.detail?.trim() || fallback[code],
    response.status,
  );
}

/**
 * Read-only client for `/api/v1/admin/bookings`.
 * No mutation methods or CSRF tokens are included.
 */
export function createAdminBookingsClient(options: AdminBookingsClientOptions = {}) {
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  const fetchFn: FetchLike = options.fetchFn ?? ((input, init) => globalThis.fetch(input, init));

  async function safeFetch(url: string, signal?: AbortSignal): Promise<Response> {
    try {
      return await fetchFn(url, {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
        signal,
      });
    } catch (err) {
      if (signal?.aborted) throw err;
      throw new AdminBookingApiError(
        'NETWORK_ERROR',
        'Unable to reach the FlickSeat server. Check your connection and retry.',
        0,
      );
    }
  }

  async function listBookings(
    params: AdminBookingListParams = {},
    signal?: AbortSignal,
  ): Promise<AdminBookingListDto> {
    const qs = buildAdminBookingQuery(params);
    const response = await safeFetch(`${baseUrl}/api/v1/admin/bookings?${qs}`, signal);
    if (!response.ok) throw await parseError(response);
    return validateAdminBookingList((await response.json()) as unknown);
  }

  async function getBooking(
    bookingId: string,
    signal?: AbortSignal,
  ): Promise<AdminBookingDetailDto> {
    const response = await safeFetch(
      `${baseUrl}/api/v1/admin/bookings/${encodeURIComponent(bookingId)}`,
      signal,
    );
    if (!response.ok) throw await parseError(response);
    return validateAdminBookingDetail((await response.json()) as unknown);
  }

  return { listBookings, getBooking };
}

export const adminBookingsClient = createAdminBookingsClient({
  baseUrl: getApiBaseUrl(),
});

export function formatAdminBookingDateTimeIst(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return `${new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date)} IST`;
  } catch {
    return iso;
  }
}

export function formatAdminScreeningIst(
  screeningDateIst: string,
  screeningTimeIst: string,
  showtimeStartsAt: string,
): string {
  if (screeningDateIst.trim() && screeningTimeIst.trim()) {
    const shortTime = screeningTimeIst.trim().slice(0, 5);
    return `${screeningDateIst.trim()} · ${shortTime} IST`;
  }
  return formatAdminBookingDateTimeIst(showtimeStartsAt);
}

export function formatPaymentCollectedLabel(paymentCollected: boolean): string {
  return paymentCollected ? 'Yes' : 'No (DEMO checkout)';
}
