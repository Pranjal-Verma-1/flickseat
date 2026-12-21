import { getApiBaseUrl } from './env.ts';
import {
  adaptCinemaDetail,
  adaptCinemaList,
  adaptMovieDetail,
  adaptMovieList,
  adaptSeatMap,
  adaptShowtime,
  adaptShowtimeList,
} from './discoveryAdapters.ts';
import {
  DiscoveryApiError,
  type CinemaCatalogResult,
  type CinemaDetail,
  type DiscoveryErrorCode,
  type ListCinemasQuery,
  type ListMoviesQuery,
  type ListShowtimesQuery,
  type MovieCatalogResult,
  type MovieDetail,
  type ProblemDetailPayload,
  type PublicShowtime,
  type ShowtimeListResult,
  type ShowtimeSeatMap,
} from '../types/discovery.ts';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface DiscoveryClientOptions {
  baseUrl?: string;
  fetchFn?: FetchLike;
}

function normalizeBaseUrl(baseUrl?: string): string {
  const raw = baseUrl?.trim();
  if (raw && raw.length > 0) {
    return raw.replace(/\/+$/, '');
  }
  return getApiBaseUrl();
}

export function buildMoviesQueryString(query: ListMoviesQuery = {}): string {
  const params = new URLSearchParams();
  if (query.q && query.q.trim().length > 0) params.set('q', query.q.trim());
  if (query.status) params.set('status', query.status);
  if (query.genre && query.genre !== 'all') params.set('genre', query.genre);
  if (query.language && query.language !== 'all') params.set('language', query.language);
  if (query.sort) params.set('sort', query.sort);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export function buildCinemasQueryString(query: ListCinemasQuery = {}): string {
  const params = new URLSearchParams();
  if (query.q && query.q.trim().length > 0) params.set('q', query.q.trim());
  if (query.area && query.area !== 'all') params.set('area', query.area);
  if (query.format && (query.format as string) !== 'all') params.set('format', query.format);
  if (query.sort) params.set('sort', query.sort);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export function buildShowtimesQueryString(query: ListShowtimesQuery = {}): string {
  const params = new URLSearchParams();
  if (query.date && query.date.trim().length > 0) params.set('date', query.date.trim());
  if (query.movie && query.movie !== 'all') params.set('movie', query.movie);
  if (query.cinema && query.cinema !== 'all') params.set('cinema', query.cinema);
  if (query.format && (query.format as string) !== 'all') params.set('format', query.format);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

function mapHttpErrorCode(status: number): DiscoveryErrorCode {
  if (status === 404) return 'NOT_FOUND';
  if (status === 409) return 'CONFLICT';
  if (status === 400) return 'BAD_REQUEST';
  if (status >= 500) return 'SERVER_ERROR';
  return 'UNKNOWN_ERROR';
}

async function parseDiscoveryError(response: Response): Promise<DiscoveryApiError> {
  let problem: ProblemDetailPayload | undefined;
  try {
    const text = await response.text();
    if (text.trim().length > 0) {
      problem = JSON.parse(text) as ProblemDetailPayload;
    }
  } catch {
    // Response was not JSON; map using HTTP status
  }

  const code = mapHttpErrorCode(response.status);
  const fallbackMessages: Record<DiscoveryErrorCode, string> = {
    NETWORK_ERROR: 'Unable to reach the FlickSeat server.',
    NOT_FOUND: 'The requested FlickSeat item could not be found.',
    CONFLICT: 'Seat inventory is currently unavailable for this screening.',
    BAD_REQUEST: 'One or more filter parameters were invalid.',
    INVALID_RESPONSE: 'Received an unexpected payload from the FlickSeat API.',
    SERVER_ERROR: 'The FlickSeat server encountered a temporary error. Please try again.',
    UNKNOWN_ERROR: 'Unable to complete the request.',
  };

  return new DiscoveryApiError(
    code,
    problem?.detail?.trim() || fallbackMessages[code],
    response.status,
    problem?.errorCode,
    problem?.errors,
  );
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  );
}

export function createDiscoveryClient(options: DiscoveryClientOptions = {}) {
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  const fetchFn: FetchLike =
    options.fetchFn ?? ((input, init) => globalThis.fetch(input, init));

  async function fetchJson(pathWithQuery: string, signal?: AbortSignal): Promise<unknown> {
    let response: Response;
    try {
      response = await fetchFn(`${baseUrl}${pathWithQuery}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal,
      });
    } catch (err) {
      if (isAbortError(err)) {
        throw err;
      }
      throw new DiscoveryApiError(
        'NETWORK_ERROR',
        'Unable to reach the FlickSeat backend. Start the API server and retry.',
        0,
      );
    }

    if (!response.ok) {
      throw await parseDiscoveryError(response);
    }

    try {
      return (await response.json()) as unknown;
    } catch {
      throw new DiscoveryApiError(
        'INVALID_RESPONSE',
        'FlickSeat API returned malformed JSON.',
        response.status,
      );
    }
  }

  return {
    async listMovies(
      query: ListMoviesQuery = {},
      signal?: AbortSignal,
    ): Promise<MovieCatalogResult> {
      const payload = await fetchJson(`/api/v1/movies${buildMoviesQueryString(query)}`, signal);
      return adaptMovieList(payload);
    },

    async getMovieBySlug(slug: string, signal?: AbortSignal): Promise<MovieDetail> {
      const payload = await fetchJson(
        `/api/v1/movies/${encodeURIComponent(slug.trim())}`,
        signal,
      );
      return adaptMovieDetail(payload);
    },

    async listCinemas(
      query: ListCinemasQuery = {},
      signal?: AbortSignal,
    ): Promise<CinemaCatalogResult> {
      const payload = await fetchJson(`/api/v1/cinemas${buildCinemasQueryString(query)}`, signal);
      return adaptCinemaList(payload);
    },

    async getCinemaBySlug(slug: string, signal?: AbortSignal): Promise<CinemaDetail> {
      const payload = await fetchJson(
        `/api/v1/cinemas/${encodeURIComponent(slug.trim())}`,
        signal,
      );
      return adaptCinemaDetail(payload);
    },

    async listShowtimes(
      query: ListShowtimesQuery = {},
      signal?: AbortSignal,
    ): Promise<ShowtimeListResult> {
      const payload = await fetchJson(
        `/api/v1/showtimes${buildShowtimesQueryString(query)}`,
        signal,
      );
      return adaptShowtimeList(payload);
    },

    async getShowtimeById(id: string, signal?: AbortSignal): Promise<PublicShowtime> {
      const payload = await fetchJson(
        `/api/v1/showtimes/${encodeURIComponent(id.trim())}`,
        signal,
      );
      return adaptShowtime(payload);
    },

    async getShowtimeSeats(id: string, signal?: AbortSignal): Promise<ShowtimeSeatMap> {
      const payload = await fetchJson(
        `/api/v1/showtimes/${encodeURIComponent(id.trim())}/seats`,
        signal,
      );
      return adaptSeatMap(payload);
    },
  };
}

export const discoveryClient = createDiscoveryClient();
