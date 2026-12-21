import type { FetchLike, ProblemDetailPayload } from './authClient.ts';
import type { CsrfProvider } from './checkoutClient.ts';
import { getApiBaseUrl } from './env.ts';

export const ADMIN_SHOWTIME_PAGE_SIZE = 20;

export interface AdminShowtimeDto {
  showtimeId: string;
  movieId: string;
  movieSlug: string;
  movieTitle: string;
  durationMinutes: number;
  cinemaId: string;
  cinemaSlug: string;
  cinemaName: string;
  auditoriumCode: string;
  auditoriumName: string;
  format: string;
  language: string;
  startsAt: string;
  endsAt: string;
  screeningDateIst: string;
  screeningTimeIst: string;
  timezone: string;
  basePriceInr: number;
  availabilityStatus: string;
  totalSeats: number;
  availableSeats: number;
  heldSeats: number;
  bookedSeats: number;
  blockedSeats: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminShowtimeListDto {
  showtimes: AdminShowtimeDto[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

export interface CreateAdminShowtimeFormValues {
  movieId: string;
  cinemaId: string;
  auditoriumCode: string;
  format: string;
  language: string;
  dateIst: string;
  timeIst: string;
  basePriceInr: string;
}

export interface CreateAdminShowtimePayload {
  movieId: string;
  cinemaId: string;
  auditoriumCode: string;
  format: string;
  language: string;
  startsAt: string;
  basePriceInr: number;
}

export type AdminShowtimeErrorCode =
  | 'AUTHENTICATION_REQUIRED'
  | 'CSRF_TOKEN_INVALID'
  | 'ACCESS_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'SHOWTIME_SCHEDULE_CONFLICT'
  | 'NETWORK_ERROR'
  | 'SERVER_ERROR'
  | 'INVALID_RESPONSE';

export class AdminShowtimeApiError extends Error {
  readonly code: AdminShowtimeErrorCode;
  readonly status: number;
  readonly fieldErrors: Record<string, string>;

  constructor(
    code: AdminShowtimeErrorCode,
    message: string,
    status: number,
    fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'AdminShowtimeApiError';
    this.code = code;
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export interface AdminShowtimesClientOptions {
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

export function validateAdminShowtime(raw: unknown): AdminShowtimeDto {
  if (!raw || typeof raw !== 'object') {
    throw new AdminShowtimeApiError('INVALID_RESPONSE', 'Unexpected showtime payload.', 502);
  }
  const s = raw as Partial<AdminShowtimeDto>;
  if (
    !isNonEmptyString(s.showtimeId) ||
    !isNonEmptyString(s.movieId) ||
    !isNonEmptyString(s.movieTitle) ||
    !isNonEmptyString(s.cinemaId) ||
    !isNonEmptyString(s.cinemaName) ||
    !isNonEmptyString(s.auditoriumCode) ||
    !isNonEmptyString(s.format) ||
    !isNonEmptyString(s.language) ||
    !isNonEmptyString(s.startsAt) ||
    !isNonEmptyString(s.endsAt) ||
    !isNonNegativeInt(s.basePriceInr)
  ) {
    throw new AdminShowtimeApiError('INVALID_RESPONSE', 'Showtime payload missing required fields.', 502);
  }
  return {
    showtimeId: s.showtimeId,
    movieId: s.movieId,
    movieSlug: typeof s.movieSlug === 'string' ? s.movieSlug : '',
    movieTitle: s.movieTitle,
    durationMinutes: isNonNegativeInt(s.durationMinutes) ? s.durationMinutes : 0,
    cinemaId: s.cinemaId,
    cinemaSlug: typeof s.cinemaSlug === 'string' ? s.cinemaSlug : '',
    cinemaName: s.cinemaName,
    auditoriumCode: s.auditoriumCode,
    auditoriumName: typeof s.auditoriumName === 'string' ? s.auditoriumName : s.auditoriumCode,
    format: s.format,
    language: s.language,
    startsAt: s.startsAt,
    endsAt: s.endsAt,
    screeningDateIst: typeof s.screeningDateIst === 'string' ? s.screeningDateIst : '',
    screeningTimeIst: typeof s.screeningTimeIst === 'string' ? s.screeningTimeIst : '',
    timezone: typeof s.timezone === 'string' ? s.timezone : 'Asia/Kolkata',
    basePriceInr: s.basePriceInr,
    availabilityStatus: typeof s.availabilityStatus === 'string' ? s.availabilityStatus : 'AVAILABLE',
    totalSeats: isNonNegativeInt(s.totalSeats) ? s.totalSeats : 0,
    availableSeats: isNonNegativeInt(s.availableSeats) ? s.availableSeats : 0,
    heldSeats: isNonNegativeInt(s.heldSeats) ? s.heldSeats : 0,
    bookedSeats: isNonNegativeInt(s.bookedSeats) ? s.bookedSeats : 0,
    blockedSeats: isNonNegativeInt(s.blockedSeats) ? s.blockedSeats : 0,
    createdAt: typeof s.createdAt === 'string' ? s.createdAt : '',
    updatedAt: typeof s.updatedAt === 'string' ? s.updatedAt : '',
  };
}

export function validateAdminShowtimeList(raw: unknown): AdminShowtimeListDto {
  if (!raw || typeof raw !== 'object') {
    throw new AdminShowtimeApiError('INVALID_RESPONSE', 'Unexpected showtime list response.', 502);
  }
  const l = raw as Partial<AdminShowtimeListDto>;
  if (!Array.isArray(l.showtimes)) {
    throw new AdminShowtimeApiError('INVALID_RESPONSE', 'Showtime list missing array.', 502);
  }
  return {
    showtimes: l.showtimes.map(validateAdminShowtime),
    page: isNonNegativeInt(l.page) ? l.page : 0,
    size: isNonNegativeInt(l.size) ? l.size : ADMIN_SHOWTIME_PAGE_SIZE,
    totalElements: isNonNegativeInt(l.totalElements) ? l.totalElements : l.showtimes.length,
    totalPages: isNonNegativeInt(l.totalPages) ? l.totalPages : l.showtimes.length > 0 ? 1 : 0,
    hasNext: Boolean(l.hasNext),
    hasPrevious: Boolean(l.hasPrevious),
  };
}

function mapErrorCode(status: number, rawCode?: string): AdminShowtimeErrorCode {
  switch (rawCode) {
    case 'AUTHENTICATION_REQUIRED':
      return 'AUTHENTICATION_REQUIRED';
    case 'CSRF_TOKEN_INVALID':
      return 'CSRF_TOKEN_INVALID';
    case 'ACCESS_DENIED':
      return 'ACCESS_DENIED';
    case 'RESOURCE_NOT_FOUND':
      return 'NOT_FOUND';
    case 'VALIDATION_FAILED':
    case 'INVALID_QUERY_PARAMETER':
    case 'MALFORMED_REQUEST_BODY':
      return 'VALIDATION_FAILED';
    case 'SHOWTIME_SCHEDULE_CONFLICT':
      return 'SHOWTIME_SCHEDULE_CONFLICT';
    default:
      break;
  }
  if (status === 401) return 'AUTHENTICATION_REQUIRED';
  if (status === 403) return 'ACCESS_DENIED';
  if (status === 404) return 'NOT_FOUND';
  if (status === 400) return 'VALIDATION_FAILED';
  return 'SERVER_ERROR';
}

async function parseError(response: Response): Promise<AdminShowtimeApiError> {
  let problem: ProblemDetailPayload | undefined;
  try {
    const text = await response.text();
    if (text.trim().length > 0) problem = JSON.parse(text) as ProblemDetailPayload;
  } catch {
    // non-JSON body
  }
  const code = mapErrorCode(response.status, problem?.errorCode);
  const fieldErrors =
    problem?.errors && typeof problem.errors === 'object' ? { ...problem.errors } : {};
  const fallback: Record<AdminShowtimeErrorCode, string> = {
    AUTHENTICATION_REQUIRED: 'Please sign in as an administrator to continue.',
    CSRF_TOKEN_INVALID: 'Your security token expired. Please retry.',
    ACCESS_DENIED: 'Administrator privileges are required to manage showtimes.',
    NOT_FOUND: 'The requested showtime could not be found.',
    VALIDATION_FAILED: 'Please review the highlighted fields and try again.',
    SHOWTIME_SCHEDULE_CONFLICT:
      'This auditorium already has an overlapping screening during the selected time window.',
    NETWORK_ERROR: 'Unable to reach the FlickSeat server. Check your connection and retry.',
    SERVER_ERROR: 'The server encountered an error while processing this showtime request.',
    INVALID_RESPONSE: 'Received an unexpected response from the server.',
  };
  return new AdminShowtimeApiError(
    code,
    problem?.detail?.trim() || fallback[code],
    response.status,
    fieldErrors,
  );
}

export function createAdminShowtimesClient(options: AdminShowtimesClientOptions = {}) {
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  const fetchFn: FetchLike = options.fetchFn ?? ((input, init) => globalThis.fetch(input, init));

  async function safeFetch(url: string, init: RequestInit, signal?: AbortSignal): Promise<Response> {
    try {
      return await fetchFn(url, { ...init, signal });
    } catch (err) {
      if (signal?.aborted) throw err;
      throw new AdminShowtimeApiError(
        'NETWORK_ERROR',
        'Unable to reach the FlickSeat server. Check your connection and retry.',
        0,
      );
    }
  }

  async function listShowtimes(
    params: {
      page?: number;
      size?: number;
      movieId?: string;
      cinemaId?: string;
      auditoriumCode?: string;
      date?: string;
      timing?: string;
    } = {},
    signal?: AbortSignal,
  ): Promise<AdminShowtimeListDto> {
    const query = new URLSearchParams();
    const page = Number.isInteger(params.page) && (params.page ?? 0) >= 0 ? params.page! : 0;
    const rawSize = Number.isInteger(params.size) ? params.size! : ADMIN_SHOWTIME_PAGE_SIZE;
    const size = Math.min(50, Math.max(1, rawSize));
    query.set('page', String(page));
    query.set('size', String(size));
    if (params.movieId?.trim()) query.set('movieId', params.movieId.trim());
    if (params.cinemaId?.trim()) query.set('cinemaId', params.cinemaId.trim());
    if (params.auditoriumCode?.trim()) query.set('auditoriumCode', params.auditoriumCode.trim());
    if (params.date?.trim()) query.set('date', params.date.trim());
    if (params.timing === 'UPCOMING' || params.timing === 'PAST') {
      query.set('timing', params.timing);
    }

    const response = await safeFetch(
      `${baseUrl}/api/v1/admin/showtimes?${query.toString()}`,
      { method: 'GET', credentials: 'include', headers: { Accept: 'application/json' } },
      signal,
    );
    if (!response.ok) throw await parseError(response);
    return validateAdminShowtimeList((await response.json()) as unknown);
  }

  async function getShowtime(showtimeId: string, signal?: AbortSignal): Promise<AdminShowtimeDto> {
    const response = await safeFetch(
      `${baseUrl}/api/v1/admin/showtimes/${encodeURIComponent(showtimeId)}`,
      { method: 'GET', credentials: 'include', headers: { Accept: 'application/json' } },
      signal,
    );
    if (!response.ok) throw await parseError(response);
    return validateAdminShowtime((await response.json()) as unknown);
  }

  async function createShowtime(
    payload: CreateAdminShowtimePayload,
    csrfProvider: CsrfProvider,
    signal?: AbortSignal,
  ): Promise<AdminShowtimeDto> {
    const csrf = await csrfProvider.ensureCsrfToken(signal);
    const response = await safeFetch(
      `${baseUrl}/api/v1/admin/showtimes`,
      {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          [csrf.headerName]: csrf.token,
        },
        body: JSON.stringify(payload),
      },
      signal,
    );
    if (!response.ok) {
      const err = await parseError(response);
      if (err.code === 'CSRF_TOKEN_INVALID') csrfProvider.clearCsrfToken();
      throw err;
    }
    return validateAdminShowtime((await response.json()) as unknown);
  }

  async function updateShowtimeLanguage(
    showtimeId: string,
    language: string,
    csrfProvider: CsrfProvider,
    signal?: AbortSignal,
  ): Promise<AdminShowtimeDto> {
    const csrf = await csrfProvider.ensureCsrfToken(signal);
    const response = await safeFetch(
      `${baseUrl}/api/v1/admin/showtimes/${encodeURIComponent(showtimeId)}`,
      {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          [csrf.headerName]: csrf.token,
        },
        body: JSON.stringify({ language }),
      },
      signal,
    );
    if (!response.ok) {
      const err = await parseError(response);
      if (err.code === 'CSRF_TOKEN_INVALID') csrfProvider.clearCsrfToken();
      throw err;
    }
    return validateAdminShowtime((await response.json()) as unknown);
  }

  return { listShowtimes, getShowtime, createShowtime, updateShowtimeLanguage };
}

export const adminShowtimesClient = createAdminShowtimesClient({
  baseUrl: getApiBaseUrl(),
});

export function intersectCompatibleFormats(
  movieFormats: readonly string[],
  auditoriumFormats: readonly string[],
): string[] {
  const audiSet = new Set(auditoriumFormats.map((f) => f.trim().toLowerCase()));
  const seen = new Set<string>();
  const compatible: string[] = [];
  for (const fmt of movieFormats) {
    const trimmed = fmt.trim();
    const key = trimmed.toLowerCase();
    if (trimmed && audiSet.has(key) && !seen.has(key)) {
      seen.add(key);
      compatible.push(trimmed);
    }
  }
  return compatible;
}

/**
 * Converts a local IST (`Asia/Kolkata`, UTC+05:30) date + time pair into a UTC ISO-8601 string.
 */
export function istLocalInputToUtcIso(dateIst: string, timeIst: string): string | null {
  const d = dateIst.trim();
  const t = timeIst.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !/^\d{2}:\d{2}$/.test(t)) return null;
  const parsed = new Date(`${d}T${t}:00+05:30`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

export function estimateEndTimeIst(startsAtIso: string, durationMinutes: number): string | null {
  const startMs = Date.parse(startsAtIso);
  if (!Number.isFinite(startMs) || durationMinutes <= 0) return null;
  const end = new Date(startMs + durationMinutes * 60_000);
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(end);
  } catch {
    return end.toISOString();
  }
}

export function validateCreateShowtimeValues(
  values: CreateAdminShowtimeFormValues,
  nowMs: number = Date.now(),
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!values.movieId.trim()) errors.movieId = 'Select a NOW_SHOWING movie.';
  if (!values.cinemaId.trim()) errors.cinemaId = 'Select a cinema.';
  if (!values.auditoriumCode.trim()) errors.auditoriumCode = 'Select an auditorium.';
  if (!values.format.trim()) errors.format = 'Select a compatible screening format.';
  if (!values.language.trim()) errors.language = 'Language is required.';

  const startsAtIso = istLocalInputToUtcIso(values.dateIst, values.timeIst);
  if (!startsAtIso) {
    errors.startsAt = 'Enter a valid IST screening date and time.';
  } else if (Date.parse(startsAtIso) <= nowMs) {
    errors.startsAt = 'Screening start time must be in the future.';
  }

  const price = Number(values.basePriceInr.trim());
  if (!values.basePriceInr.trim() || !Number.isInteger(price) || price < 1 || price > 50_000) {
    errors.basePriceInr = 'Base price must be a whole INR amount between 1 and 50,000.';
  }

  return errors;
}

export function buildCreateShowtimePayload(
  values: CreateAdminShowtimeFormValues,
): CreateAdminShowtimePayload {
  const startsAt = istLocalInputToUtcIso(values.dateIst, values.timeIst);
  if (!startsAt) {
    throw new Error('Cannot build showtime payload without a valid IST date/time.');
  }
  return {
    movieId: values.movieId.trim(),
    cinemaId: values.cinemaId.trim(),
    auditoriumCode: values.auditoriumCode.trim(),
    format: values.format.trim(),
    language: values.language.trim(),
    startsAt,
    basePriceInr: Number(values.basePriceInr.trim()),
  };
}

export function buildLanguagePatchPayload(
  initialLanguage: string,
  nextLanguage: string,
): { language: string } | null {
  const trimmed = nextLanguage.trim();
  if (!trimmed || trimmed === initialLanguage.trim()) return null;
  return { language: trimmed };
}
