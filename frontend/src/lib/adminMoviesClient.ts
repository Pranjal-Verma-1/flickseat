import type { CsrfProvider } from './checkoutClient.ts';
import type { FetchLike, ProblemDetailPayload } from './authClient.ts';
import { getApiBaseUrl } from './env.ts';

export type AdminMovieReleaseStatus = 'NOW_SHOWING' | 'COMING_SOON';

export const ADMIN_MOVIE_FORMATS = ['70mm', '35mm', 'IMAX', '2D'] as const;
export const ADMIN_MOVIE_PAGE_SIZE = 20;
export const ADMIN_MOVIE_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface AdminMovieDto {
  movieId: string;
  slug: string;
  title: string;
  tagline: string | null;
  synopsis: string;
  expandedSynopsis: string | null;
  genre: string;
  durationMinutes: number;
  language: string;
  ageRating: string;
  director: string | null;
  releaseWindow: string | null;
  releaseLabel: string | null;
  releaseStatus: AdminMovieReleaseStatus;
  posterPath: string;
  posterAlt: string | null;
  supportedFormats: string[];
  castMembers: string[];
  createdAt: string;
  updatedAt: string;
  totalScreenings: number;
  upcomingScreenings: number;
  confirmedBookingCount: number;
  activeHoldCount: number;
}

export interface AdminMovieListDto {
  movies: AdminMovieDto[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

export interface AdminMovieFormValues {
  slug: string;
  title: string;
  tagline: string;
  synopsis: string;
  expandedSynopsis: string;
  genre: string;
  durationMinutes: string;
  language: string;
  ageRating: string;
  director: string;
  releaseWindow: string;
  releaseLabel: string;
  releaseStatus: AdminMovieReleaseStatus;
  posterPath: string;
  posterAlt: string;
  supportedFormats: string[];
  castMembersText: string;
}

export interface CreateAdminMoviePayload {
  slug: string;
  title: string;
  tagline?: string;
  synopsis: string;
  expandedSynopsis?: string;
  genre: string;
  durationMinutes: number;
  language: string;
  ageRating: string;
  director?: string;
  releaseWindow?: string;
  releaseLabel?: string;
  releaseStatus: AdminMovieReleaseStatus;
  posterPath: string;
  posterAlt?: string;
  supportedFormats: string[];
  castMembers: string[];
}

export type UpdateAdminMoviePayload = Partial<Omit<CreateAdminMoviePayload, 'slug'>>;

export type AdminMovieErrorCode =
  | 'AUTHENTICATION_REQUIRED'
  | 'CSRF_TOKEN_INVALID'
  | 'ACCESS_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'DUPLICATE_MOVIE_SLUG'
  | 'MOVIE_STATUS_CONFLICT'
  | 'NETWORK_ERROR'
  | 'SERVER_ERROR'
  | 'INVALID_RESPONSE';

export class AdminMovieApiError extends Error {
  readonly code: AdminMovieErrorCode;
  readonly status: number;
  readonly fieldErrors: Record<string, string>;

  constructor(
    code: AdminMovieErrorCode,
    message: string,
    status: number,
    fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'AdminMovieApiError';
    this.code = code;
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export interface AdminMoviesClientOptions {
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

export function validateAdminMovie(raw: unknown): AdminMovieDto {
  if (!raw || typeof raw !== 'object') {
    throw new AdminMovieApiError('INVALID_RESPONSE', 'Unexpected movie payload from server.', 502);
  }
  const m = raw as Partial<AdminMovieDto>;
  if (
    !isNonEmptyString(m.movieId) ||
    !isNonEmptyString(m.slug) ||
    !isNonEmptyString(m.title) ||
    !isNonEmptyString(m.synopsis) ||
    !isNonEmptyString(m.genre) ||
    !isNonNegativeInt(m.durationMinutes) ||
    m.durationMinutes <= 0 ||
    !isNonEmptyString(m.language) ||
    !isNonEmptyString(m.ageRating) ||
    (m.releaseStatus !== 'NOW_SHOWING' && m.releaseStatus !== 'COMING_SOON') ||
    !isNonEmptyString(m.posterPath) ||
    !Array.isArray(m.supportedFormats) ||
    !Array.isArray(m.castMembers)
  ) {
    throw new AdminMovieApiError(
      'INVALID_RESPONSE',
      'Movie response is missing required catalog fields.',
      502,
    );
  }

  return {
    movieId: m.movieId,
    slug: m.slug,
    title: m.title,
    tagline: typeof m.tagline === 'string' ? m.tagline : null,
    synopsis: m.synopsis,
    expandedSynopsis: typeof m.expandedSynopsis === 'string' ? m.expandedSynopsis : null,
    genre: m.genre,
    durationMinutes: m.durationMinutes,
    language: m.language,
    ageRating: m.ageRating,
    director: typeof m.director === 'string' ? m.director : null,
    releaseWindow: typeof m.releaseWindow === 'string' ? m.releaseWindow : null,
    releaseLabel: typeof m.releaseLabel === 'string' ? m.releaseLabel : null,
    releaseStatus: m.releaseStatus,
    posterPath: m.posterPath,
    posterAlt: typeof m.posterAlt === 'string' ? m.posterAlt : null,
    supportedFormats: m.supportedFormats.filter((x): x is string => typeof x === 'string'),
    castMembers: m.castMembers.filter((x): x is string => typeof x === 'string'),
    createdAt: typeof m.createdAt === 'string' ? m.createdAt : '',
    updatedAt: typeof m.updatedAt === 'string' ? m.updatedAt : '',
    totalScreenings: isNonNegativeInt(m.totalScreenings) ? m.totalScreenings : 0,
    upcomingScreenings: isNonNegativeInt(m.upcomingScreenings) ? m.upcomingScreenings : 0,
    confirmedBookingCount: isNonNegativeInt(m.confirmedBookingCount) ? m.confirmedBookingCount : 0,
    activeHoldCount: isNonNegativeInt(m.activeHoldCount) ? m.activeHoldCount : 0,
  };
}

export function validateAdminMovieList(raw: unknown): AdminMovieListDto {
  if (!raw || typeof raw !== 'object') {
    throw new AdminMovieApiError('INVALID_RESPONSE', 'Unexpected movie list response.', 502);
  }
  const l = raw as Partial<AdminMovieListDto>;
  if (!Array.isArray(l.movies)) {
    throw new AdminMovieApiError('INVALID_RESPONSE', 'Movie list response is missing movies array.', 502);
  }
  return {
    movies: l.movies.map(validateAdminMovie),
    page: isNonNegativeInt(l.page) ? l.page : 0,
    size: isNonNegativeInt(l.size) ? l.size : ADMIN_MOVIE_PAGE_SIZE,
    totalElements: isNonNegativeInt(l.totalElements) ? l.totalElements : l.movies.length,
    totalPages: isNonNegativeInt(l.totalPages) ? l.totalPages : l.movies.length > 0 ? 1 : 0,
    hasNext: Boolean(l.hasNext),
    hasPrevious: Boolean(l.hasPrevious),
  };
}

function mapErrorCode(status: number, rawCode?: string): AdminMovieErrorCode {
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
    case 'DUPLICATE_MOVIE_SLUG':
      return 'DUPLICATE_MOVIE_SLUG';
    case 'MOVIE_STATUS_CONFLICT':
      return 'MOVIE_STATUS_CONFLICT';
    default:
      break;
  }
  if (status === 401) return 'AUTHENTICATION_REQUIRED';
  if (status === 403) return 'ACCESS_DENIED';
  if (status === 404) return 'NOT_FOUND';
  if (status === 400) return 'VALIDATION_FAILED';
  return 'SERVER_ERROR';
}

async function parseAdminMovieError(response: Response): Promise<AdminMovieApiError> {
  let problem: ProblemDetailPayload | undefined;
  try {
    const text = await response.text();
    if (text.trim().length > 0) {
      problem = JSON.parse(text) as ProblemDetailPayload;
    }
  } catch {
    // non-JSON error body
  }

  const code = mapErrorCode(response.status, problem?.errorCode);
  const fieldErrors =
    problem?.errors && typeof problem.errors === 'object' ? { ...problem.errors } : {};

  const fallback: Record<AdminMovieErrorCode, string> = {
    AUTHENTICATION_REQUIRED: 'Please sign in as an administrator to continue.',
    CSRF_TOKEN_INVALID: 'Your security token expired. Please retry your change.',
    ACCESS_DENIED: 'Administrator privileges are required to manage movies.',
    NOT_FOUND: 'The requested movie could not be found.',
    VALIDATION_FAILED: 'Please fix the highlighted fields and try again.',
    DUPLICATE_MOVIE_SLUG: 'A movie with this slug already exists. Choose a unique slug.',
    MOVIE_STATUS_CONFLICT:
      'Cannot move this movie to COMING_SOON while it has active bookings, holds, or upcoming screenings.',
    NETWORK_ERROR: 'Unable to reach the FlickSeat server. Check your connection and retry.',
    SERVER_ERROR: 'The server encountered an error while processing this movie request.',
    INVALID_RESPONSE: 'Received an unexpected response from the server.',
  };

  return new AdminMovieApiError(
    code,
    problem?.detail?.trim() || fallback[code],
    response.status,
    fieldErrors,
  );
}

export function createAdminMoviesClient(options: AdminMoviesClientOptions = {}) {
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  const fetchFn: FetchLike = options.fetchFn ?? ((input, init) => globalThis.fetch(input, init));

  async function safeFetch(url: string, init: RequestInit, signal?: AbortSignal): Promise<Response> {
    try {
      return await fetchFn(url, { ...init, signal });
    } catch (err) {
      if (signal?.aborted) throw err;
      throw new AdminMovieApiError(
        'NETWORK_ERROR',
        'Unable to reach the FlickSeat server. Check your connection and retry.',
        0,
      );
    }
  }

  async function listMovies(
    params: { page?: number; size?: number; status?: string; q?: string } = {},
    signal?: AbortSignal,
  ): Promise<AdminMovieListDto> {
    const query = new URLSearchParams();
    const page = Number.isInteger(params.page) && (params.page ?? 0) >= 0 ? params.page! : 0;
    const rawSize = Number.isInteger(params.size) ? params.size! : ADMIN_MOVIE_PAGE_SIZE;
    const size = Math.min(50, Math.max(1, rawSize));

    query.set('page', String(page));
    query.set('size', String(size));
    if (params.status === 'NOW_SHOWING' || params.status === 'COMING_SOON') {
      query.set('status', params.status);
    }
    if (params.q && params.q.trim().length > 0) {
      query.set('q', params.q.trim());
    }

    const response = await safeFetch(
      `${baseUrl}/api/v1/admin/movies?${query.toString()}`,
      {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      },
      signal,
    );
    if (!response.ok) throw await parseAdminMovieError(response);
    return validateAdminMovieList((await response.json()) as unknown);
  }

  async function getMovie(movieId: string, signal?: AbortSignal): Promise<AdminMovieDto> {
    const response = await safeFetch(
      `${baseUrl}/api/v1/admin/movies/${encodeURIComponent(movieId)}`,
      {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      },
      signal,
    );
    if (!response.ok) throw await parseAdminMovieError(response);
    return validateAdminMovie((await response.json()) as unknown);
  }

  async function createMovie(
    payload: CreateAdminMoviePayload,
    csrfProvider: CsrfProvider,
    signal?: AbortSignal,
  ): Promise<AdminMovieDto> {
    const csrf = await csrfProvider.ensureCsrfToken(signal);
    const response = await safeFetch(
      `${baseUrl}/api/v1/admin/movies`,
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
      const error = await parseAdminMovieError(response);
      if (error.code === 'CSRF_TOKEN_INVALID') {
        csrfProvider.clearCsrfToken();
      }
      throw error;
    }
    return validateAdminMovie((await response.json()) as unknown);
  }

  async function updateMovie(
    movieId: string,
    payload: UpdateAdminMoviePayload,
    csrfProvider: CsrfProvider,
    signal?: AbortSignal,
  ): Promise<AdminMovieDto> {
    const csrf = await csrfProvider.ensureCsrfToken(signal);
    const response = await safeFetch(
      `${baseUrl}/api/v1/admin/movies/${encodeURIComponent(movieId)}`,
      {
        method: 'PATCH',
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
      const error = await parseAdminMovieError(response);
      if (error.code === 'CSRF_TOKEN_INVALID') {
        csrfProvider.clearCsrfToken();
      }
      throw error;
    }
    return validateAdminMovie((await response.json()) as unknown);
  }

  return { listMovies, getMovie, createMovie, updateMovie };
}

export const adminMoviesClient = createAdminMoviesClient({
  baseUrl: getApiBaseUrl(),
});

export function slugifyMovieTitle(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

export function parseCastMembersInput(raw: string): string[] {
  return raw
    .split(/[,|\n]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function formatCastMembersInput(cast: readonly string[]): string {
  return cast.join(', ');
}

export function emptyMovieFormValues(): AdminMovieFormValues {
  return {
    slug: '',
    title: '',
    tagline: '',
    synopsis: '',
    expandedSynopsis: '',
    genre: '',
    durationMinutes: '120',
    language: 'English',
    ageRating: 'UA',
    director: '',
    releaseWindow: '',
    releaseLabel: 'Coming Soon',
    releaseStatus: 'COMING_SOON',
    posterPath: '',
    posterAlt: '',
    supportedFormats: ['2D'],
    castMembersText: '',
  };
}

export function movieDtoToFormValues(movie: AdminMovieDto): AdminMovieFormValues {
  return {
    slug: movie.slug,
    title: movie.title,
    tagline: movie.tagline ?? '',
    synopsis: movie.synopsis,
    expandedSynopsis: movie.expandedSynopsis ?? '',
    genre: movie.genre,
    durationMinutes: String(movie.durationMinutes),
    language: movie.language,
    ageRating: movie.ageRating,
    director: movie.director ?? '',
    releaseWindow: movie.releaseWindow ?? '',
    releaseLabel: movie.releaseLabel ?? '',
    releaseStatus: movie.releaseStatus,
    posterPath: movie.posterPath,
    posterAlt: movie.posterAlt ?? '',
    supportedFormats: [...movie.supportedFormats],
    castMembersText: formatCastMembersInput(movie.castMembers),
  };
}

export function validateMovieFormValues(
  values: AdminMovieFormValues,
  mode: 'create' | 'edit',
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (mode === 'create') {
    const slug = values.slug.trim();
    if (!slug) {
      errors.slug = 'Slug is required.';
    } else if (slug.length > 120 || !ADMIN_MOVIE_SLUG_REGEX.test(slug)) {
      errors.slug = 'Use lowercase letters, digits, and single hyphens (e.g., the-last-reel).';
    }
  }

  if (!values.title.trim()) errors.title = 'Title is required.';
  else if (values.title.trim().length > 200) errors.title = 'Title must be at most 200 characters.';

  if (values.tagline.trim().length > 240) errors.tagline = 'Tagline must be at most 240 characters.';

  if (!values.synopsis.trim()) errors.synopsis = 'Synopsis is required.';
  if (!values.genre.trim()) errors.genre = 'Genre is required.';
  if (!values.language.trim()) errors.language = 'Language is required.';
  if (!values.ageRating.trim()) errors.ageRating = 'Age rating is required.';

  const parsedDuration = Number(values.durationMinutes.trim());
  if (!values.durationMinutes.trim() || !Number.isInteger(parsedDuration) || parsedDuration < 1 || parsedDuration > 600) {
    errors.durationMinutes = 'Duration must be a whole number between 1 and 600 minutes.';
  }

  const poster = values.posterPath.trim();
  if (!poster) {
    errors.posterPath = 'Poster path or HTTPS URL is required.';
  } else if (poster.startsWith('/')) {
    if (poster.startsWith('//') || poster.includes('..')) {
      errors.posterPath = "Relative path must start with a single '/' and cannot contain '..'.";
    }
  } else if (!/^https?:\/\/\S+$/i.test(poster)) {
    errors.posterPath = "Poster must be a relative '/...' path or an http(s) URL.";
  }

  if (values.supportedFormats.length === 0) {
    errors.supportedFormats = 'Select at least one screening format.';
  }

  const castJoined = parseCastMembersInput(values.castMembersText).join('|');
  if (castJoined.length > 500) {
    errors.castMembers = 'Combined cast list must be at most 500 characters.';
  }

  return errors;
}

export function buildCreateMoviePayload(values: AdminMovieFormValues): CreateAdminMoviePayload {
  const payload: CreateAdminMoviePayload = {
    slug: values.slug.trim().toLowerCase(),
    title: values.title.trim(),
    synopsis: values.synopsis.trim(),
    genre: values.genre.trim(),
    durationMinutes: Number(values.durationMinutes.trim()),
    language: values.language.trim(),
    ageRating: values.ageRating.trim(),
    releaseStatus: values.releaseStatus,
    posterPath: values.posterPath.trim(),
    supportedFormats: [...values.supportedFormats],
    castMembers: parseCastMembersInput(values.castMembersText),
  };

  if (values.tagline.trim()) payload.tagline = values.tagline.trim();
  if (values.expandedSynopsis.trim()) payload.expandedSynopsis = values.expandedSynopsis.trim();
  if (values.director.trim()) payload.director = values.director.trim();
  if (values.releaseWindow.trim()) payload.releaseWindow = values.releaseWindow.trim();
  if (values.releaseLabel.trim()) payload.releaseLabel = values.releaseLabel.trim();
  if (values.posterAlt.trim()) payload.posterAlt = values.posterAlt.trim();
  return payload;
}

export function buildUpdateMoviePayload(
  initial: AdminMovieFormValues,
  current: AdminMovieFormValues,
): UpdateAdminMoviePayload {
  const patch: UpdateAdminMoviePayload = {};
  if (current.title.trim() !== initial.title.trim()) patch.title = current.title.trim();
  if (current.tagline.trim() !== initial.tagline.trim()) patch.tagline = current.tagline.trim();
  if (current.synopsis.trim() !== initial.synopsis.trim()) patch.synopsis = current.synopsis.trim();
  if (current.expandedSynopsis.trim() !== initial.expandedSynopsis.trim()) {
    patch.expandedSynopsis = current.expandedSynopsis.trim();
  }
  if (current.genre.trim() !== initial.genre.trim()) patch.genre = current.genre.trim();
  if (current.durationMinutes.trim() !== initial.durationMinutes.trim()) {
    patch.durationMinutes = Number(current.durationMinutes.trim());
  }
  if (current.language.trim() !== initial.language.trim()) patch.language = current.language.trim();
  if (current.ageRating.trim() !== initial.ageRating.trim()) patch.ageRating = current.ageRating.trim();
  if (current.director.trim() !== initial.director.trim()) patch.director = current.director.trim();
  if (current.releaseWindow.trim() !== initial.releaseWindow.trim()) {
    patch.releaseWindow = current.releaseWindow.trim();
  }
  if (current.releaseLabel.trim() !== initial.releaseLabel.trim()) {
    patch.releaseLabel = current.releaseLabel.trim();
  }
  if (current.releaseStatus !== initial.releaseStatus) patch.releaseStatus = current.releaseStatus;
  if (current.posterPath.trim() !== initial.posterPath.trim()) {
    patch.posterPath = current.posterPath.trim();
  }
  if (current.posterAlt.trim() !== initial.posterAlt.trim()) {
    patch.posterAlt = current.posterAlt.trim();
  }

  const initFormats = [...initial.supportedFormats].sort().join(',');
  const currFormats = [...current.supportedFormats].sort().join(',');
  if (initFormats !== currFormats) {
    patch.supportedFormats = [...current.supportedFormats];
  }

  const initCast = parseCastMembersInput(initial.castMembersText).join('|');
  const currCast = parseCastMembersInput(current.castMembersText).join('|');
  if (initCast !== currCast) {
    patch.castMembers = parseCastMembersInput(current.castMembersText);
  }

  return patch;
}

export function hasMovieFormChanges(
  initial: AdminMovieFormValues,
  current: AdminMovieFormValues,
): boolean {
  return Object.keys(buildUpdateMoviePayload(initial, current)).length > 0;
}

export function canMoveMovieToComingSoon(movie: Pick<
  AdminMovieDto,
  'releaseStatus' | 'confirmedBookingCount' | 'activeHoldCount' | 'upcomingScreenings'
>): { allowed: boolean; reason: string | null } {
  if (movie.releaseStatus !== 'NOW_SHOWING') {
    return { allowed: true, reason: null };
  }
  if (
    movie.confirmedBookingCount > 0 ||
    movie.activeHoldCount > 0 ||
    movie.upcomingScreenings > 0
  ) {
    return {
      allowed: false,
      reason: `Cannot move to COMING_SOON while this movie has ${movie.confirmedBookingCount} confirmed booking(s), ${movie.activeHoldCount} active hold(s), and ${movie.upcomingScreenings} upcoming screening(s).`,
    };
  }
  return { allowed: true, reason: null };
}
