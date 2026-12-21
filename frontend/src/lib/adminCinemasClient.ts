import type { FetchLike, ProblemDetailPayload } from './authClient.ts';
import type { CsrfProvider } from './checkoutClient.ts';
import { getApiBaseUrl } from './env.ts';

export const ADMIN_CINEMA_PAGE_SIZE = 20;
export const ADMIN_CINEMA_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const ADMIN_AUDITORIUM_CODE_REGEX = /^[A-Z0-9][A-Z0-9_-]{0,63}$/;
export const ADMIN_AUDITORIUM_FORMATS = ['70mm', '35mm', 'IMAX', '2D'] as const;

export interface AdminCinemaDto {
  cinemaId: string;
  slug: string;
  name: string;
  area: string;
  location: string;
  address: string;
  shortDescription: string;
  description: string;
  screenSummary: string | null;
  auditoriumInfo: string | null;
  illustrationPath: string;
  illustrationAlt: string | null;
  timezone: string;
  shortCode: string;
  amenities: string[];
  auditoriumCount: number;
  totalSeatCapacity: number;
  upcomingScreenings: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCinemaListDto {
  cinemas: AdminCinemaDto[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

export interface AdminAuditoriumDto {
  cinemaId: string;
  auditoriumId: string;
  code: string;
  name: string;
  totalRows: number;
  seatsPerRow: number;
  aisleAfterSeat: number | null;
  supportedFormats: string[];
  physicalSeatCount: number;
  totalScreenings: number;
  upcomingScreenings: number;
  confirmedBookingCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAuditoriumListDto {
  cinemaId: string;
  auditoriums: AdminAuditoriumDto[];
}

export interface AdminCinemaFormValues {
  slug: string;
  name: string;
  area: string;
  location: string;
  address: string;
  shortDescription: string;
  description: string;
  screenSummary: string;
  auditoriumInfo: string;
  illustrationPath: string;
  illustrationAlt: string;
  timezone: string;
  shortCode: string;
  amenitiesText: string;
}

export interface CreateAdminCinemaPayload {
  slug: string;
  name: string;
  area: string;
  location: string;
  address: string;
  shortDescription: string;
  description: string;
  screenSummary?: string;
  auditoriumInfo?: string;
  illustrationPath: string;
  illustrationAlt?: string;
  timezone?: string;
  shortCode?: string;
  amenities: string[];
}

export type UpdateAdminCinemaPayload = Partial<Omit<CreateAdminCinemaPayload, 'slug'>>;

export interface CreateAdminAuditoriumFormValues {
  code: string;
  name: string;
  totalRows: string;
  seatsPerRow: string;
  aisleAfterSeat: string;
  supportedFormats: string[];
}

export interface CreateAdminAuditoriumPayload {
  code: string;
  name: string;
  totalRows: number;
  seatsPerRow: number;
  aisleAfterSeat: number | null;
  supportedFormats: string[];
}

export interface UpdateAdminAuditoriumPayload {
  name?: string;
  supportedFormats?: string[];
}

export type AdminCinemaErrorCode =
  | 'AUTHENTICATION_REQUIRED'
  | 'CSRF_TOKEN_INVALID'
  | 'ACCESS_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'DUPLICATE_CINEMA_SLUG'
  | 'DUPLICATE_CINEMA_SHORT_CODE'
  | 'DUPLICATE_AUDITORIUM_CODE'
  | 'AUDITORIUM_FORMAT_IN_USE'
  | 'NETWORK_ERROR'
  | 'SERVER_ERROR'
  | 'INVALID_RESPONSE';

export class AdminCinemaApiError extends Error {
  readonly code: AdminCinemaErrorCode;
  readonly status: number;
  readonly fieldErrors: Record<string, string>;

  constructor(
    code: AdminCinemaErrorCode,
    message: string,
    status: number,
    fieldErrors: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'AdminCinemaApiError';
    this.code = code;
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export interface AdminCinemasClientOptions {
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

export function validateAdminCinema(raw: unknown): AdminCinemaDto {
  if (!raw || typeof raw !== 'object') {
    throw new AdminCinemaApiError('INVALID_RESPONSE', 'Unexpected cinema payload from server.', 502);
  }
  const c = raw as Partial<AdminCinemaDto>;
  if (
    !isNonEmptyString(c.cinemaId) ||
    !isNonEmptyString(c.slug) ||
    !isNonEmptyString(c.name) ||
    !isNonEmptyString(c.area) ||
    !isNonEmptyString(c.location) ||
    !isNonEmptyString(c.address) ||
    !isNonEmptyString(c.shortDescription) ||
    !isNonEmptyString(c.description) ||
    !isNonEmptyString(c.illustrationPath) ||
    !Array.isArray(c.amenities)
  ) {
    throw new AdminCinemaApiError('INVALID_RESPONSE', 'Cinema response is missing required fields.', 502);
  }
  return {
    cinemaId: c.cinemaId,
    slug: c.slug,
    name: c.name,
    area: c.area,
    location: c.location,
    address: c.address,
    shortDescription: c.shortDescription,
    description: c.description,
    screenSummary: typeof c.screenSummary === 'string' ? c.screenSummary : null,
    auditoriumInfo: typeof c.auditoriumInfo === 'string' ? c.auditoriumInfo : null,
    illustrationPath: c.illustrationPath,
    illustrationAlt: typeof c.illustrationAlt === 'string' ? c.illustrationAlt : null,
    timezone: typeof c.timezone === 'string' && c.timezone.trim() ? c.timezone : 'Asia/Kolkata',
    shortCode: typeof c.shortCode === 'string' ? c.shortCode : '',
    amenities: c.amenities.filter((x): x is string => typeof x === 'string'),
    auditoriumCount: isNonNegativeInt(c.auditoriumCount) ? c.auditoriumCount : 0,
    totalSeatCapacity: isNonNegativeInt(c.totalSeatCapacity) ? c.totalSeatCapacity : 0,
    upcomingScreenings: isNonNegativeInt(c.upcomingScreenings) ? c.upcomingScreenings : 0,
    createdAt: typeof c.createdAt === 'string' ? c.createdAt : '',
    updatedAt: typeof c.updatedAt === 'string' ? c.updatedAt : '',
  };
}

export function validateAdminCinemaList(raw: unknown): AdminCinemaListDto {
  if (!raw || typeof raw !== 'object') {
    throw new AdminCinemaApiError('INVALID_RESPONSE', 'Unexpected cinema list response.', 502);
  }
  const l = raw as Partial<AdminCinemaListDto>;
  if (!Array.isArray(l.cinemas)) {
    throw new AdminCinemaApiError('INVALID_RESPONSE', 'Cinema list response missing cinemas array.', 502);
  }
  return {
    cinemas: l.cinemas.map(validateAdminCinema),
    page: isNonNegativeInt(l.page) ? l.page : 0,
    size: isNonNegativeInt(l.size) ? l.size : ADMIN_CINEMA_PAGE_SIZE,
    totalElements: isNonNegativeInt(l.totalElements) ? l.totalElements : l.cinemas.length,
    totalPages: isNonNegativeInt(l.totalPages) ? l.totalPages : l.cinemas.length > 0 ? 1 : 0,
    hasNext: Boolean(l.hasNext),
    hasPrevious: Boolean(l.hasPrevious),
  };
}

export function validateAdminAuditorium(raw: unknown): AdminAuditoriumDto {
  if (!raw || typeof raw !== 'object') {
    throw new AdminCinemaApiError('INVALID_RESPONSE', 'Unexpected auditorium payload from server.', 502);
  }
  const a = raw as Partial<AdminAuditoriumDto>;
  if (
    !isNonEmptyString(a.cinemaId) ||
    !isNonEmptyString(a.code) ||
    !isNonEmptyString(a.name) ||
    !isNonNegativeInt(a.totalRows) ||
    a.totalRows <= 0 ||
    !isNonNegativeInt(a.seatsPerRow) ||
    a.seatsPerRow <= 0 ||
    !Array.isArray(a.supportedFormats)
  ) {
    throw new AdminCinemaApiError(
      'INVALID_RESPONSE',
      'Auditorium response is missing required fields.',
      502,
    );
  }
  return {
    cinemaId: a.cinemaId,
    auditoriumId: isNonEmptyString(a.auditoriumId) ? a.auditoriumId : a.code,
    code: a.code,
    name: a.name,
    totalRows: a.totalRows,
    seatsPerRow: a.seatsPerRow,
    aisleAfterSeat: typeof a.aisleAfterSeat === 'number' ? a.aisleAfterSeat : null,
    supportedFormats: a.supportedFormats.filter((x): x is string => typeof x === 'string'),
    physicalSeatCount: isNonNegativeInt(a.physicalSeatCount) ? a.physicalSeatCount : 0,
    totalScreenings: isNonNegativeInt(a.totalScreenings) ? a.totalScreenings : 0,
    upcomingScreenings: isNonNegativeInt(a.upcomingScreenings) ? a.upcomingScreenings : 0,
    confirmedBookingCount: isNonNegativeInt(a.confirmedBookingCount) ? a.confirmedBookingCount : 0,
    createdAt: typeof a.createdAt === 'string' ? a.createdAt : '',
    updatedAt: typeof a.updatedAt === 'string' ? a.updatedAt : '',
  };
}

export function validateAdminAuditoriumList(raw: unknown): AdminAuditoriumListDto {
  if (!raw || typeof raw !== 'object') {
    throw new AdminCinemaApiError('INVALID_RESPONSE', 'Unexpected auditorium list response.', 502);
  }
  const l = raw as Partial<AdminAuditoriumListDto>;
  if (!isNonEmptyString(l.cinemaId) || !Array.isArray(l.auditoriums)) {
    throw new AdminCinemaApiError(
      'INVALID_RESPONSE',
      'Auditorium list response is missing required fields.',
      502,
    );
  }
  return {
    cinemaId: l.cinemaId,
    auditoriums: l.auditoriums.map(validateAdminAuditorium),
  };
}

function mapErrorCode(status: number, rawCode?: string): AdminCinemaErrorCode {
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
    case 'DUPLICATE_CINEMA_SLUG':
      return 'DUPLICATE_CINEMA_SLUG';
    case 'DUPLICATE_CINEMA_SHORT_CODE':
      return 'DUPLICATE_CINEMA_SHORT_CODE';
    case 'DUPLICATE_AUDITORIUM_CODE':
      return 'DUPLICATE_AUDITORIUM_CODE';
    case 'AUDITORIUM_FORMAT_IN_USE':
      return 'AUDITORIUM_FORMAT_IN_USE';
    default:
      break;
  }
  if (status === 401) return 'AUTHENTICATION_REQUIRED';
  if (status === 403) return 'ACCESS_DENIED';
  if (status === 404) return 'NOT_FOUND';
  if (status === 400) return 'VALIDATION_FAILED';
  return 'SERVER_ERROR';
}

async function parseError(response: Response): Promise<AdminCinemaApiError> {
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
  const fallback: Record<AdminCinemaErrorCode, string> = {
    AUTHENTICATION_REQUIRED: 'Please sign in as an administrator to continue.',
    CSRF_TOKEN_INVALID: 'Your security token expired. Please retry your change.',
    ACCESS_DENIED: 'Administrator privileges are required to manage cinemas.',
    NOT_FOUND: 'The requested cinema or auditorium could not be found.',
    VALIDATION_FAILED: 'Please review the highlighted fields and try again.',
    DUPLICATE_CINEMA_SLUG: 'A cinema with this slug already exists.',
    DUPLICATE_CINEMA_SHORT_CODE: 'A cinema with this short code already exists.',
    DUPLICATE_AUDITORIUM_CODE: 'An auditorium with this code already exists in this cinema.',
    AUDITORIUM_FORMAT_IN_USE:
      'Cannot remove a format while upcoming screenings in this auditorium still use it.',
    NETWORK_ERROR: 'Unable to reach the FlickSeat server. Check your connection and retry.',
    SERVER_ERROR: 'The server encountered an error while processing this request.',
    INVALID_RESPONSE: 'Received an unexpected response from the server.',
  };
  return new AdminCinemaApiError(
    code,
    problem?.detail?.trim() || fallback[code],
    response.status,
    fieldErrors,
  );
}

export function createAdminCinemasClient(options: AdminCinemasClientOptions = {}) {
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  const fetchFn: FetchLike = options.fetchFn ?? ((input, init) => globalThis.fetch(input, init));

  async function safeFetch(url: string, init: RequestInit, signal?: AbortSignal): Promise<Response> {
    try {
      return await fetchFn(url, { ...init, signal });
    } catch (err) {
      if (signal?.aborted) throw err;
      throw new AdminCinemaApiError(
        'NETWORK_ERROR',
        'Unable to reach the FlickSeat server. Check your connection and retry.',
        0,
      );
    }
  }

  async function listCinemas(
    params: { page?: number; size?: number; q?: string } = {},
    signal?: AbortSignal,
  ): Promise<AdminCinemaListDto> {
    const query = new URLSearchParams();
    const page = Number.isInteger(params.page) && (params.page ?? 0) >= 0 ? params.page! : 0;
    const rawSize = Number.isInteger(params.size) ? params.size! : ADMIN_CINEMA_PAGE_SIZE;
    const size = Math.min(50, Math.max(1, rawSize));
    query.set('page', String(page));
    query.set('size', String(size));
    if (params.q && params.q.trim().length > 0) query.set('q', params.q.trim());

    const response = await safeFetch(
      `${baseUrl}/api/v1/admin/cinemas?${query.toString()}`,
      { method: 'GET', credentials: 'include', headers: { Accept: 'application/json' } },
      signal,
    );
    if (!response.ok) throw await parseError(response);
    return validateAdminCinemaList((await response.json()) as unknown);
  }

  async function getCinema(cinemaId: string, signal?: AbortSignal): Promise<AdminCinemaDto> {
    const response = await safeFetch(
      `${baseUrl}/api/v1/admin/cinemas/${encodeURIComponent(cinemaId)}`,
      { method: 'GET', credentials: 'include', headers: { Accept: 'application/json' } },
      signal,
    );
    if (!response.ok) throw await parseError(response);
    return validateAdminCinema((await response.json()) as unknown);
  }

  async function createCinema(
    payload: CreateAdminCinemaPayload,
    csrfProvider: CsrfProvider,
    signal?: AbortSignal,
  ): Promise<AdminCinemaDto> {
    const csrf = await csrfProvider.ensureCsrfToken(signal);
    const response = await safeFetch(
      `${baseUrl}/api/v1/admin/cinemas`,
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
      const error = await parseError(response);
      if (error.code === 'CSRF_TOKEN_INVALID') csrfProvider.clearCsrfToken();
      throw error;
    }
    return validateAdminCinema((await response.json()) as unknown);
  }

  async function updateCinema(
    cinemaId: string,
    payload: UpdateAdminCinemaPayload,
    csrfProvider: CsrfProvider,
    signal?: AbortSignal,
  ): Promise<AdminCinemaDto> {
    const csrf = await csrfProvider.ensureCsrfToken(signal);
    const response = await safeFetch(
      `${baseUrl}/api/v1/admin/cinemas/${encodeURIComponent(cinemaId)}`,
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
      const error = await parseError(response);
      if (error.code === 'CSRF_TOKEN_INVALID') csrfProvider.clearCsrfToken();
      throw error;
    }
    return validateAdminCinema((await response.json()) as unknown);
  }

  async function listAuditoriums(
    cinemaId: string,
    signal?: AbortSignal,
  ): Promise<AdminAuditoriumListDto> {
    const response = await safeFetch(
      `${baseUrl}/api/v1/admin/cinemas/${encodeURIComponent(cinemaId)}/auditoriums`,
      { method: 'GET', credentials: 'include', headers: { Accept: 'application/json' } },
      signal,
    );
    if (!response.ok) throw await parseError(response);
    return validateAdminAuditoriumList((await response.json()) as unknown);
  }

  async function getAuditorium(
    cinemaId: string,
    auditoriumCode: string,
    signal?: AbortSignal,
  ): Promise<AdminAuditoriumDto> {
    const response = await safeFetch(
      `${baseUrl}/api/v1/admin/cinemas/${encodeURIComponent(cinemaId)}/auditoriums/${encodeURIComponent(auditoriumCode)}`,
      { method: 'GET', credentials: 'include', headers: { Accept: 'application/json' } },
      signal,
    );
    if (!response.ok) throw await parseError(response);
    return validateAdminAuditorium((await response.json()) as unknown);
  }

  async function createAuditorium(
    cinemaId: string,
    payload: CreateAdminAuditoriumPayload,
    csrfProvider: CsrfProvider,
    signal?: AbortSignal,
  ): Promise<AdminAuditoriumDto> {
    const csrf = await csrfProvider.ensureCsrfToken(signal);
    const response = await safeFetch(
      `${baseUrl}/api/v1/admin/cinemas/${encodeURIComponent(cinemaId)}/auditoriums`,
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
      const error = await parseError(response);
      if (error.code === 'CSRF_TOKEN_INVALID') csrfProvider.clearCsrfToken();
      throw error;
    }
    return validateAdminAuditorium((await response.json()) as unknown);
  }

  async function updateAuditorium(
    cinemaId: string,
    auditoriumCode: string,
    payload: UpdateAdminAuditoriumPayload,
    csrfProvider: CsrfProvider,
    signal?: AbortSignal,
  ): Promise<AdminAuditoriumDto> {
    const csrf = await csrfProvider.ensureCsrfToken(signal);
    const response = await safeFetch(
      `${baseUrl}/api/v1/admin/cinemas/${encodeURIComponent(cinemaId)}/auditoriums/${encodeURIComponent(auditoriumCode)}`,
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
      const error = await parseError(response);
      if (error.code === 'CSRF_TOKEN_INVALID') csrfProvider.clearCsrfToken();
      throw error;
    }
    return validateAdminAuditorium((await response.json()) as unknown);
  }

  return {
    listCinemas,
    getCinema,
    createCinema,
    updateCinema,
    listAuditoriums,
    getAuditorium,
    createAuditorium,
    updateAuditorium,
  };
}

export const adminCinemasClient = createAdminCinemasClient({
  baseUrl: getApiBaseUrl(),
});

export function slugifyCinemaName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

export function parseAmenitiesInput(raw: string): string[] {
  return raw
    .split(/[,|\n]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function emptyCinemaFormValues(): AdminCinemaFormValues {
  return {
    slug: '',
    name: '',
    area: '',
    location: '',
    address: '',
    shortDescription: '',
    description: '',
    screenSummary: '',
    auditoriumInfo: '',
    illustrationPath: '/cinemas/grand-lumiere.svg',
    illustrationAlt: '',
    timezone: 'Asia/Kolkata',
    shortCode: '',
    amenitiesText: '',
  };
}

export function cinemaDtoToFormValues(c: AdminCinemaDto): AdminCinemaFormValues {
  return {
    slug: c.slug,
    name: c.name,
    area: c.area,
    location: c.location,
    address: c.address,
    shortDescription: c.shortDescription,
    description: c.description,
    screenSummary: c.screenSummary ?? '',
    auditoriumInfo: c.auditoriumInfo ?? '',
    illustrationPath: c.illustrationPath,
    illustrationAlt: c.illustrationAlt ?? '',
    timezone: c.timezone || 'Asia/Kolkata',
    shortCode: c.shortCode ?? '',
    amenitiesText: c.amenities.join(', '),
  };
}

export function validateCinemaFormValues(
  values: AdminCinemaFormValues,
  mode: 'create' | 'edit',
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (mode === 'create') {
    const slug = values.slug.trim();
    if (!slug) errors.slug = 'Slug is required.';
    else if (slug.length > 120 || !ADMIN_CINEMA_SLUG_REGEX.test(slug)) {
      errors.slug = 'Use lowercase letters, digits, and single hyphens.';
    }
  }
  if (!values.name.trim()) errors.name = 'Cinema name is required.';
  if (!values.area.trim()) errors.area = 'Area is required.';
  if (!values.location.trim()) errors.location = 'Location is required.';
  if (!values.address.trim()) errors.address = 'Address is required.';
  if (!values.shortDescription.trim()) errors.shortDescription = 'Short description is required.';
  if (!values.description.trim()) errors.description = 'Description is required.';

  const img = values.illustrationPath.trim();
  if (!img) {
    errors.illustrationPath = 'Illustration path or URL is required.';
  } else if (img.startsWith('/')) {
    if (img.startsWith('//') || img.includes('..')) {
      errors.illustrationPath = "Relative path must start with a single '/' and cannot contain '..'.";
    }
  } else if (!/^https?:\/\/\S+$/i.test(img)) {
    errors.illustrationPath = "Illustration must be a relative '/...' path or an http(s) URL.";
  }

  const tz = values.timezone.trim();
  if (tz) {
    try {
      new Intl.DateTimeFormat('en-IN', { timeZone: tz });
    } catch {
      errors.timezone = `Unsupported IANA timezone '${tz}'.`;
    }
  }

  if (values.shortCode.trim().length > 32) {
    errors.shortCode = 'Short code must be at most 32 characters.';
  }
  if (parseAmenitiesInput(values.amenitiesText).join('|').length > 500) {
    errors.amenities = 'Combined amenities list must be at most 500 characters.';
  }
  return errors;
}

export function buildCreateCinemaPayload(values: AdminCinemaFormValues): CreateAdminCinemaPayload {
  const payload: CreateAdminCinemaPayload = {
    slug: values.slug.trim().toLowerCase(),
    name: values.name.trim(),
    area: values.area.trim(),
    location: values.location.trim(),
    address: values.address.trim(),
    shortDescription: values.shortDescription.trim(),
    description: values.description.trim(),
    illustrationPath: values.illustrationPath.trim(),
    amenities: parseAmenitiesInput(values.amenitiesText),
  };
  if (values.screenSummary.trim()) payload.screenSummary = values.screenSummary.trim();
  if (values.auditoriumInfo.trim()) payload.auditoriumInfo = values.auditoriumInfo.trim();
  if (values.illustrationAlt.trim()) payload.illustrationAlt = values.illustrationAlt.trim();
  if (values.timezone.trim()) payload.timezone = values.timezone.trim();
  if (values.shortCode.trim()) payload.shortCode = values.shortCode.trim().toLowerCase();
  return payload;
}

export function buildUpdateCinemaPayload(
  initial: AdminCinemaFormValues,
  current: AdminCinemaFormValues,
): UpdateAdminCinemaPayload {
  const patch: UpdateAdminCinemaPayload = {};
  if (current.name.trim() !== initial.name.trim()) patch.name = current.name.trim();
  if (current.area.trim() !== initial.area.trim()) patch.area = current.area.trim();
  if (current.location.trim() !== initial.location.trim()) patch.location = current.location.trim();
  if (current.address.trim() !== initial.address.trim()) patch.address = current.address.trim();
  if (current.shortDescription.trim() !== initial.shortDescription.trim()) {
    patch.shortDescription = current.shortDescription.trim();
  }
  if (current.description.trim() !== initial.description.trim()) {
    patch.description = current.description.trim();
  }
  if (current.screenSummary.trim() !== initial.screenSummary.trim()) {
    patch.screenSummary = current.screenSummary.trim();
  }
  if (current.auditoriumInfo.trim() !== initial.auditoriumInfo.trim()) {
    patch.auditoriumInfo = current.auditoriumInfo.trim();
  }
  if (current.illustrationPath.trim() !== initial.illustrationPath.trim()) {
    patch.illustrationPath = current.illustrationPath.trim();
  }
  if (current.illustrationAlt.trim() !== initial.illustrationAlt.trim()) {
    patch.illustrationAlt = current.illustrationAlt.trim();
  }
  if (current.timezone.trim() !== initial.timezone.trim()) {
    patch.timezone = current.timezone.trim();
  }
  if (current.shortCode.trim().toLowerCase() !== initial.shortCode.trim().toLowerCase()) {
    patch.shortCode = current.shortCode.trim().toLowerCase();
  }
  if (
    parseAmenitiesInput(current.amenitiesText).join('|') !==
    parseAmenitiesInput(initial.amenitiesText).join('|')
  ) {
    patch.amenities = parseAmenitiesInput(current.amenitiesText);
  }
  return patch;
}

export function validateCreateAuditoriumValues(
  values: CreateAdminAuditoriumFormValues,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const code = values.code.trim().toUpperCase();
  if (!code) errors.code = 'Auditorium code is required.';
  else if (!ADMIN_AUDITORIUM_CODE_REGEX.test(code)) {
    errors.code = "Start with A-Z/0-9 and use uppercase letters, digits, '_' or '-'.";
  }

  if (!values.name.trim()) errors.name = 'Auditorium name is required.';
  else if (values.name.trim().length > 120) errors.name = 'Name must be at most 120 characters.';

  const rows = Number(values.totalRows.trim());
  if (!values.totalRows.trim() || !Number.isInteger(rows) || rows < 1 || rows > 26) {
    errors.totalRows = 'Total rows must be a whole number between 1 and 26.';
  }

  const cols = Number(values.seatsPerRow.trim());
  if (!values.seatsPerRow.trim() || !Number.isInteger(cols) || cols < 1 || cols > 40) {
    errors.seatsPerRow = 'Seats per row must be a whole number between 1 and 40.';
  }

  if (values.aisleAfterSeat.trim()) {
    const aisle = Number(values.aisleAfterSeat.trim());
    if (!Number.isInteger(aisle) || aisle < 0) {
      errors.aisleAfterSeat = 'Aisle position must be a non-negative whole number.';
    } else if (Number.isInteger(cols) && cols > 0 && aisle >= cols) {
      errors.aisleAfterSeat = `Aisle position must be less than seats per row (${cols}).`;
    }
  }

  if (values.supportedFormats.length === 0) {
    errors.supportedFormats = 'Select at least one screening format.';
  }

  return errors;
}

export function buildCreateAuditoriumPayload(
  values: CreateAdminAuditoriumFormValues,
): CreateAdminAuditoriumPayload {
  return {
    code: values.code.trim().toUpperCase(),
    name: values.name.trim(),
    totalRows: Number(values.totalRows.trim()),
    seatsPerRow: Number(values.seatsPerRow.trim()),
    aisleAfterSeat: values.aisleAfterSeat.trim() ? Number(values.aisleAfterSeat.trim()) : null,
    supportedFormats: [...values.supportedFormats],
  };
}
