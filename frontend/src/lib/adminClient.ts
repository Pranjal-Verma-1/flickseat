import type { AuthStatus } from '../contexts/AuthContext.tsx';
import type { AuthUser, FetchLike, ProblemDetailPayload } from './authClient.ts';
import { getApiBaseUrl } from './env.ts';

export interface AdminOverviewDto {
  totalMovies: number;
  nowShowingMovies: number;
  comingSoonMovies: number;
  totalCinemas: number;
  totalAuditoriums: number;
  upcomingScreenings: number;
  totalConfirmedDemoBookings: number;
  totalBookedSeats: number;
  totalDemoTicketSubtotalInr: number;
  currency: string;
  checkoutMode: string;
  paymentCollected: boolean;
  revenueDisclaimer: string;
  generatedAt: string;
  timezone: string;
}

export type AdminErrorCode =
  | 'AUTHENTICATION_REQUIRED'
  | 'ACCESS_DENIED'
  | 'NETWORK_ERROR'
  | 'SERVER_ERROR'
  | 'INVALID_RESPONSE';

export class AdminApiError extends Error {
  readonly code: AdminErrorCode;
  readonly status: number;

  constructor(code: AdminErrorCode, message: string, status: number) {
    super(message);
    this.name = 'AdminApiError';
    this.code = code;
    this.status = status;
  }
}

export interface AdminClientOptions {
  baseUrl?: string;
  fetchFn?: FetchLike;
}

export type AdminViewMode = 'loading' | 'guest' | 'session-error' | 'forbidden' | 'admin';

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function normalizeBaseUrl(baseUrl?: string): string {
  if (baseUrl === undefined) return 'http://localhost:8080';
  const candidate = baseUrl.trim();
  if (candidate === '' || candidate === '/' || candidate === 'same-origin') return '';
  return candidate.replace(/\/+$/, '');
}

export function validateAdminOverview(raw: unknown): AdminOverviewDto {
  if (!raw || typeof raw !== 'object') {
    throw new AdminApiError('INVALID_RESPONSE', 'Unexpected admin overview payload.', 502);
  }
  const dto = raw as Partial<AdminOverviewDto>;
  if (
    !isNonNegativeInt(dto.totalMovies) ||
    !isNonNegativeInt(dto.nowShowingMovies) ||
    !isNonNegativeInt(dto.comingSoonMovies) ||
    !isNonNegativeInt(dto.totalCinemas) ||
    !isNonNegativeInt(dto.totalAuditoriums) ||
    !isNonNegativeInt(dto.upcomingScreenings) ||
    !isNonNegativeInt(dto.totalConfirmedDemoBookings) ||
    !isNonNegativeInt(dto.totalBookedSeats) ||
    !isNonNegativeInt(dto.totalDemoTicketSubtotalInr) ||
    !isNonEmptyString(dto.currency) ||
    !isNonEmptyString(dto.checkoutMode) ||
    typeof dto.paymentCollected !== 'boolean' ||
    !isNonEmptyString(dto.generatedAt) ||
    !isNonEmptyString(dto.timezone)
  ) {
    throw new AdminApiError(
      'INVALID_RESPONSE',
      'Admin overview response is missing required numeric metrics.',
      502,
    );
  }

  return {
    totalMovies: dto.totalMovies,
    nowShowingMovies: dto.nowShowingMovies,
    comingSoonMovies: dto.comingSoonMovies,
    totalCinemas: dto.totalCinemas,
    totalAuditoriums: dto.totalAuditoriums,
    upcomingScreenings: dto.upcomingScreenings,
    totalConfirmedDemoBookings: dto.totalConfirmedDemoBookings,
    totalBookedSeats: dto.totalBookedSeats,
    totalDemoTicketSubtotalInr: dto.totalDemoTicketSubtotalInr,
    currency: dto.currency,
    checkoutMode: dto.checkoutMode,
    paymentCollected: dto.paymentCollected,
    revenueDisclaimer:
      typeof dto.revenueDisclaimer === 'string' && dto.revenueDisclaimer.trim().length > 0
        ? dto.revenueDisclaimer
        : 'DEMO ticket subtotals only — no real payments have been collected.',
    generatedAt: dto.generatedAt,
    timezone: dto.timezone,
  };
}

export function createAdminClient(options: AdminClientOptions = {}) {
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  const fetchFn: FetchLike = options.fetchFn ?? ((input, init) => globalThis.fetch(input, init));

  async function getOverview(signal?: AbortSignal): Promise<AdminOverviewDto> {
    let response: Response;
    try {
      response = await fetchFn(`${baseUrl}/api/v1/admin/overview`, {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
        signal,
      });
    } catch (err) {
      if (signal?.aborted) throw err;
      throw new AdminApiError(
        'NETWORK_ERROR',
        'Unable to reach the FlickSeat admin API. Check your connection and retry.',
        0,
      );
    }

    if (!response.ok) {
      let problem: ProblemDetailPayload | undefined;
      try {
        const text = await response.text();
        if (text.trim().length > 0) {
          problem = JSON.parse(text) as ProblemDetailPayload;
        }
      } catch {
        // ignore non-JSON body
      }

      if (response.status === 401 || problem?.errorCode === 'AUTHENTICATION_REQUIRED') {
        throw new AdminApiError(
          'AUTHENTICATION_REQUIRED',
          problem?.detail?.trim() || 'Please sign in as an administrator to view this dashboard.',
          401,
        );
      }
      if (response.status === 403 || problem?.errorCode === 'ACCESS_DENIED') {
        throw new AdminApiError(
          'ACCESS_DENIED',
          problem?.detail?.trim() || 'Administrator privileges are required to view this dashboard.',
          403,
        );
      }
      throw new AdminApiError(
        'SERVER_ERROR',
        problem?.detail?.trim() || 'Unable to load admin overview metrics right now.',
        response.status,
      );
    }

    return validateAdminOverview((await response.json()) as unknown);
  }

  return { getOverview };
}

export const adminClient = createAdminClient({
  baseUrl: getApiBaseUrl(),
});

export function canShowAdminNav(status: AuthStatus, user: AuthUser | null): boolean {
  return status === 'signed-in' && user?.role === 'ADMIN';
}

export function resolveAdminViewMode(status: AuthStatus, user: AuthUser | null): AdminViewMode {
  if (status === 'loading') return 'loading';
  if (status === 'error') return 'session-error';
  if (status === 'signed-out' || !user) return 'guest';
  if (user.role !== 'ADMIN') return 'forbidden';
  return 'admin';
}

export function formatAdminInr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.trunc(amount) : 0;
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(safe);
  } catch {
    return `₹${safe}`;
  }
}

export function isOverviewEmpty(overview: AdminOverviewDto): boolean {
  return (
    overview.totalMovies === 0 &&
    overview.totalCinemas === 0 &&
    overview.totalAuditoriums === 0 &&
    overview.upcomingScreenings === 0 &&
    overview.totalConfirmedDemoBookings === 0
  );
}
