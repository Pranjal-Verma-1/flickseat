import { resolveMoviePosterUrl } from './moviePosters.ts';
import {
  DiscoveryApiError,
  type AuditoriumInfo,
  type BackendAuditoriumDto,
  type BackendCinemaDetailDto,
  type BackendCinemaListDto,
  type BackendCinemaSummaryDto,
  type BackendMovieDetailDto,
  type BackendMovieListDto,
  type BackendMovieSummaryDto,
  type BackendReleaseStatus,
  type BackendSeatCategory,
  type BackendSeatCategorySummaryDto,
  type BackendSeatInventoryItemDto,
  type BackendSeatInventoryStatus,
  type BackendSeatMapDto,
  type BackendShowtimeAvailability,
  type BackendShowtimeDto,
  type BackendShowtimeListDto,
  type BackendSeatRecord,
  type CinemaCatalogResult,
  type CinemaDetail,
  type CinemaSortOption,
  type CinemaSummary,
  type IstDateOption,
  type MovieCatalogResult,
  type MovieDetail,
  type MovieSortOption,
  type MovieSummary,
  type PublicShowtime,
  type ReleaseStatus,
  type ScreeningFormat,
  type SeatCategoryLower,
  type SeatInventoryStatusLower,
  type SeatMapCategorySummary,
  type ShowtimeAvailability,
  type ShowtimeListResult,
  type ShowtimeSeatMap,
} from '../types/discovery.ts';

const IST_TIMEZONE = 'Asia/Kolkata';
const VALID_FORMATS = new Set<ScreeningFormat>(['70mm', '35mm', 'IMAX', '2D']);
const VALID_RELEASE_STATUS = new Set<BackendReleaseStatus>(['NOW_SHOWING', 'COMING_SOON']);
const VALID_AVAILABILITY = new Set<BackendShowtimeAvailability>([
  'AVAILABLE',
  'FILLING_FAST',
  'SOLD_OUT',
]);

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isNullableNonNegativeInt(value: unknown): value is number | null {
  return value === null || isNonNegativeInt(value);
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function invalidResponse(detail: string): DiscoveryApiError {
  return new DiscoveryApiError(
    'INVALID_RESPONSE',
    `Unexpected response received from FlickSeat discovery API: ${detail}`,
    502,
  );
}

export function normalizeReleaseStatus(status: BackendReleaseStatus): ReleaseStatus {
  return status === 'NOW_SHOWING' ? 'now-showing' : 'coming-soon';
}

export function normalizeAvailability(
  availability: BackendShowtimeAvailability,
): ShowtimeAvailability {
  if (availability === 'FILLING_FAST') return 'filling-fast';
  if (availability === 'SOLD_OUT') return 'sold-out';
  return 'available';
}

export function normalizeFormat(raw: string): ScreeningFormat {
  const upper = raw.trim().toUpperCase();
  if (upper === '70MM' || upper === 'FORMAT_70MM') return '70mm';
  if (upper === '35MM' || upper === 'FORMAT_35MM') return '35mm';
  if (upper === 'IMAX') return 'IMAX';
  if (upper === '2D' || upper === 'FORMAT_2D') return '2D';
  throw invalidResponse(`Unsupported screening format '${raw}'.`);
}

function normalizeFormatsList(rawList: unknown): ScreeningFormat[] {
  if (!Array.isArray(rawList)) {
    throw invalidResponse('formats must be an array.');
  }
  const normalized: ScreeningFormat[] = [];
  for (const item of rawList) {
    if (typeof item !== 'string') {
      throw invalidResponse('format entry must be a string.');
    }
    const fmt = normalizeFormat(item);
    if (!normalized.includes(fmt)) {
      normalized.push(fmt);
    }
  }
  return normalized;
}

function assertValidMovieSummary(raw: unknown): asserts raw is BackendMovieSummaryDto {
  if (!isObject(raw)) {
    throw invalidResponse('movie entry must be an object.');
  }
  if (
    !isNonEmptyString(raw.id) ||
    !isNonEmptyString(raw.slug) ||
    !isNonEmptyString(raw.title) ||
    typeof raw.synopsis !== 'string' ||
    !isNonEmptyString(raw.genre) ||
    !isNonNegativeInt(raw.durationMinutes) ||
    raw.durationMinutes <= 0 ||
    !isNonEmptyString(raw.language) ||
    !isNonEmptyString(raw.ageRating) ||
    typeof raw.releaseStatus !== 'string' ||
    !VALID_RELEASE_STATUS.has(raw.releaseStatus as BackendReleaseStatus) ||
    typeof raw.posterPath !== 'string' ||
    !isNullableNonNegativeInt(raw.startingPriceInr) ||
    !isNonNegativeInt(raw.bookableShowtimeCount) ||
    !isNullableString(raw.firstBookableShowtimeId)
  ) {
    throw invalidResponse('movie summary is missing required validated fields.');
  }
}

export function adaptMovieSummary(raw: BackendMovieSummaryDto): MovieSummary {
  assertValidMovieSummary(raw);
  const releaseStatus = normalizeReleaseStatus(raw.releaseStatus);
  return {
    id: raw.id,
    slug: raw.slug,
    title: raw.title,
    tagline: raw.tagline?.trim() ?? '',
    synopsis: raw.synopsis,
    genre: raw.genre,
    durationMinutes: raw.durationMinutes,
    language: raw.language,
    ageRating: raw.ageRating,
    posterUrl: resolveMoviePosterUrl(raw.slug, raw.posterPath),
    posterAlt: raw.posterAlt?.trim() || `${raw.title} poster`,
    formats: normalizeFormatsList(raw.formats),
    releaseLabel:
      raw.releaseLabel?.trim() ||
      (releaseStatus === 'now-showing' ? 'Now Showing' : 'Coming Soon'),
    releaseStatus,
    startingPriceInr: raw.startingPriceInr,
    bookableShowtimeCount: raw.bookableShowtimeCount,
    firstBookableShowtimeId:
      releaseStatus === 'coming-soon' ? null : raw.firstBookableShowtimeId,
  };
}

export function adaptMovieList(raw: unknown): MovieCatalogResult {
  if (!isObject(raw) || !Array.isArray(raw.movies) || !isNonNegativeInt(raw.count)) {
    throw invalidResponse('movie list envelope is invalid.');
  }
  const listDto = raw as unknown as BackendMovieListDto;
  const movies = listDto.movies.map(adaptMovieSummary);
  const validSorts = new Set<MovieSortOption>([
    'title-asc',
    'title-desc',
    'runtime-asc',
    'runtime-desc',
  ]);
  const sort: MovieSortOption = validSorts.has(listDto.sort as MovieSortOption)
    ? (listDto.sort as MovieSortOption)
    : 'title-asc';

  return {
    movies,
    count: listDto.count,
    sort,
    genres: Array.isArray(listDto.genres)
      ? listDto.genres.filter((g): g is string => isNonEmptyString(g))
      : [],
    languages: Array.isArray(listDto.languages)
      ? listDto.languages.filter((l): l is string => isNonEmptyString(l))
      : [],
  };
}

/**
 * Derives an unfiltered release-status tab view from the full sorted catalog response
 * without firing a duplicate `/api/v1/movies?status=...` request on initial `/movies` load.
 */
export function deriveTabCatalogFromFullList(
  fullCatalog: MovieCatalogResult,
  releaseStatus: ReleaseStatus,
): MovieCatalogResult {
  const tabMovies = fullCatalog.movies.filter((movie) => movie.releaseStatus === releaseStatus);
  const genres = Array.from(new Set(tabMovies.map((m) => m.genre.trim()).filter(Boolean))).sort(
    (a, b) => a.localeCompare(b),
  );
  const languages = Array.from(
    new Set(tabMovies.map((m) => m.language.trim()).filter(Boolean)),
  ).sort((a, b) => a.localeCompare(b));

  return {
    movies: tabMovies,
    count: tabMovies.length,
    sort: 'title-asc',
    genres,
    languages,
  };
}

export function adaptMovieDetail(raw: unknown): MovieDetail {
  assertValidMovieSummary(raw);
  const dto = raw as BackendMovieDetailDto;
  const base = adaptMovieSummary(dto);

  return {
    ...base,
    expandedSynopsis: dto.expandedSynopsis?.trim() || dto.synopsis,
    director: dto.director?.trim() || 'FlickSeat Repertory',
    cast: Array.isArray(dto.cast)
      ? dto.cast.filter((member): member is string => isNonEmptyString(member))
      : [],
    releaseWindow: dto.releaseWindow?.trim() || base.releaseLabel,
  };
}

function assertValidAuditorium(raw: unknown): asserts raw is BackendAuditoriumDto {
  if (!isObject(raw)) {
    throw invalidResponse('auditorium must be an object.');
  }
  if (
    !isNonEmptyString(raw.code) ||
    !isNonEmptyString(raw.name) ||
    !isNonNegativeInt(raw.totalRows) ||
    raw.totalRows <= 0 ||
    !isNonNegativeInt(raw.seatsPerRow) ||
    raw.seatsPerRow <= 0 ||
    (raw.aisleAfterSeat !== null && !isNonNegativeInt(raw.aisleAfterSeat))
  ) {
    throw invalidResponse('auditorium geometry fields are invalid.');
  }
}

export function adaptAuditorium(raw: BackendAuditoriumDto): AuditoriumInfo {
  assertValidAuditorium(raw);
  return {
    code: raw.code,
    name: raw.name,
    totalRows: raw.totalRows,
    seatsPerRow: raw.seatsPerRow,
    aisleAfterSeat: raw.aisleAfterSeat,
    estimatedSeats: raw.totalRows * raw.seatsPerRow,
    supportedFormats: normalizeFormatsList(raw.supportedFormats),
  };
}

function assertValidCinemaSummary(raw: unknown): asserts raw is BackendCinemaSummaryDto {
  if (!isObject(raw)) {
    throw invalidResponse('cinema entry must be an object.');
  }
  if (
    !isNonEmptyString(raw.id) ||
    typeof raw.shortCode !== 'string' ||
    !isNonEmptyString(raw.slug) ||
    !isNonEmptyString(raw.name) ||
    !isNonEmptyString(raw.area) ||
    !isNonEmptyString(raw.location) ||
    typeof raw.shortDescription !== 'string' ||
    !isNonEmptyString(raw.illustrationPath) ||
    !isNonEmptyString(raw.timezone) ||
    !isNonNegativeInt(raw.todayShowtimeCount) ||
    !isNonNegativeInt(raw.todayBookableCount) ||
    !isNullableNonNegativeInt(raw.todayStartingPriceInr)
  ) {
    throw invalidResponse('cinema summary is missing required fields.');
  }
}

export function adaptCinemaSummary(raw: BackendCinemaSummaryDto): CinemaSummary {
  assertValidCinemaSummary(raw);
  return {
    id: raw.id,
    shortCode: raw.shortCode,
    slug: raw.slug,
    name: raw.name,
    area: raw.area,
    location: raw.location,
    shortDescription: raw.shortDescription,
    screenSummary: raw.screenSummary?.trim() || 'Screening Rooms',
    supportedFormats: normalizeFormatsList(raw.supportedFormats),
    amenities: Array.isArray(raw.amenities)
      ? raw.amenities.filter((a): a is string => isNonEmptyString(a))
      : [],
    illustrationUrl: raw.illustrationPath,
    illustrationAlt: raw.illustrationAlt?.trim() || `${raw.name} architectural illustration`,
    timezone: raw.timezone,
    todayShowtimeCount: raw.todayShowtimeCount,
    todayBookableCount: raw.todayBookableCount,
    todayStartingPriceInr: raw.todayStartingPriceInr,
  };
}

export function adaptCinemaList(raw: unknown): CinemaCatalogResult {
  if (!isObject(raw) || !Array.isArray(raw.cinemas) || !isNonNegativeInt(raw.count)) {
    throw invalidResponse('cinema list envelope is invalid.');
  }
  const dto = raw as unknown as BackendCinemaListDto;
  const cinemas = dto.cinemas.map(adaptCinemaSummary);
  const sort: CinemaSortOption = dto.sort === 'name-desc' ? 'name-desc' : 'name-asc';

  return {
    cinemas,
    count: dto.count,
    sort,
    areas: Array.isArray(dto.areas)
      ? dto.areas.filter((a): a is string => isNonEmptyString(a))
      : [],
    formats: Array.isArray(dto.formats)
      ? dto.formats
          .filter((f): f is string => isNonEmptyString(f))
          .map(normalizeFormat)
          .filter((fmt) => VALID_FORMATS.has(fmt))
      : [],
  };
}

export function adaptCinemaDetail(raw: unknown): CinemaDetail {
  assertValidCinemaSummary(raw);
  const dto = raw as BackendCinemaDetailDto;
  if (
    !isNonEmptyString(dto.address) ||
    typeof dto.description !== 'string' ||
    !Array.isArray(dto.auditoriums)
  ) {
    throw invalidResponse('cinema detail is missing required fields.');
  }
  const base = adaptCinemaSummary(dto);
  return {
    ...base,
    address: dto.address,
    description: dto.description,
    auditoriums: dto.auditoriums.map(adaptAuditorium),
  };
}

function assertValidShowtime(raw: unknown): asserts raw is BackendShowtimeDto {
  if (!isObject(raw)) {
    throw invalidResponse('showtime entry must be an object.');
  }
  if (
    !isNonEmptyString(raw.id) ||
    !isObject(raw.movie) ||
    !isNonEmptyString(raw.movie.id) ||
    !isNonEmptyString(raw.movie.slug) ||
    !isNonEmptyString(raw.movie.title) ||
    typeof raw.movie.posterPath !== 'string' ||
    !VALID_RELEASE_STATUS.has(raw.movie.releaseStatus as BackendReleaseStatus) ||
    !isObject(raw.cinema) ||
    !isNonEmptyString(raw.cinema.id) ||
    !isNonEmptyString(raw.cinema.slug) ||
    !isNonEmptyString(raw.cinema.name) ||
    !isObject(raw.auditorium) ||
    !isNonEmptyString(raw.auditorium.code) ||
    !isNonEmptyString(raw.auditorium.name) ||
    !isNonEmptyString(raw.startsAt) ||
    Number.isNaN(Date.parse(raw.startsAt)) ||
    !isNonEmptyString(raw.endsAt) ||
    Number.isNaN(Date.parse(raw.endsAt)) ||
    !isNonEmptyString(raw.istDate) ||
    !isNonEmptyString(raw.time24) ||
    !isNonEmptyString(raw.timeLabel) ||
    typeof raw.format !== 'string' ||
    !isNonEmptyString(raw.language) ||
    !isNonNegativeInt(raw.priceInr) ||
    (raw.basePriceInr !== undefined && !isNonNegativeInt(raw.basePriceInr)) ||
    (raw.startingAvailablePriceInr !== undefined &&
      !isNullableNonNegativeInt(raw.startingAvailablePriceInr)) ||
    (raw.totalSeats !== undefined && !isNonNegativeInt(raw.totalSeats)) ||
    (raw.availableSeats !== undefined && !isNonNegativeInt(raw.availableSeats)) ||
    (raw.inventoryInitialized !== undefined && typeof raw.inventoryInitialized !== 'boolean') ||
    typeof raw.availability !== 'string' ||
    !VALID_AVAILABILITY.has(raw.availability as BackendShowtimeAvailability) ||
    typeof raw.elapsed !== 'boolean' ||
    typeof raw.bookable !== 'boolean'
  ) {
    throw invalidResponse('showtime payload is missing required validated fields.');
  }
}

/**
 * Formats an ISO-8601 instant deterministically in Asia/Kolkata regardless of host browser TZ.
 */
export function formatIstTimeLabel(isoInstant: string): string {
  const date = new Date(isoInstant);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: IST_TIMEZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

/**
 * Formats a YYYY-MM-DD IST calendar date deterministically in Asia/Kolkata.
 */
export function formatIstDateOption(dateKey: string, referenceNow: Date = new Date()): IstDateOption {
  const [yearStr, monthStr, dayStr] = dateKey.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return {
      dateKey,
      relativeLabel: null,
      weekdayShort: '',
      dayNumber: dateKey,
      monthShort: '',
      fullLabel: dateKey,
    };
  }

  // 06:30 UTC == 12:00 IST, safely inside the target calendar day in Asia/Kolkata
  const noonIst = new Date(Date.UTC(year, month - 1, day, 6, 30, 0));
  const todayKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(referenceNow);

  const tomorrowDate = new Date(
    Date.UTC(
      Number(todayKey.slice(0, 4)),
      Number(todayKey.slice(5, 7)) - 1,
      Number(todayKey.slice(8, 10)),
      6,
      30,
      0,
    ) + 86_400_000,
  );
  const tomorrowKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(tomorrowDate);

  const weekdayShort = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    weekday: 'short',
  }).format(noonIst);

  const dayNumber = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
  }).format(noonIst);

  const monthShort = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    month: 'short',
  }).format(noonIst);

  const fullLabel = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(noonIst);

  return {
    dateKey,
    relativeLabel: dateKey === todayKey ? 'Today' : dateKey === tomorrowKey ? 'Tomorrow' : null,
    weekdayShort,
    dayNumber,
    monthShort,
    fullLabel,
  };
}

export function getUpcomingIstDates(referenceNow: Date = new Date()): IstDateOption[] {
  const todayKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(referenceNow);

  const [y, m, d] = todayKey.split('-').map(Number);
  const baseNoonIst = Date.UTC(y, m - 1, d, 6, 30, 0);

  return [0, 1, 2, 3].map((offset) => {
    const dt = new Date(baseNoonIst + offset * 86_400_000);
    const key = new Intl.DateTimeFormat('en-CA', {
      timeZone: IST_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(dt);
    return formatIstDateOption(key, referenceNow);
  });
}

export function adaptShowtime(raw: unknown): PublicShowtime {
  assertValidShowtime(raw);
  const releaseStatus = normalizeReleaseStatus(raw.movie.releaseStatus);
  const availability = normalizeAvailability(raw.availability);
  const format = normalizeFormat(raw.format);
  const formattedTimeLabel = formatIstTimeLabel(raw.startsAt) || raw.timeLabel;

  const basePriceInr = raw.basePriceInr ?? raw.priceInr;
  const inventoryInitialized = raw.inventoryInitialized ?? true;
  const totalSeats = raw.totalSeats ?? 0;
  const availableSeats = raw.availableSeats ?? 0;

  // Enforce strict client-side consistency alongside server eligibility & inventory flags
  const bookable =
    raw.bookable &&
    !raw.elapsed &&
    availability !== 'sold-out' &&
    releaseStatus === 'now-showing' &&
    inventoryInitialized &&
    (raw.availableSeats === undefined || raw.availableSeats > 0);

  const rawStartingAvail =
    raw.startingAvailablePriceInr !== undefined ? raw.startingAvailablePriceInr : raw.priceInr;
  const startingAvailablePriceInr = bookable ? rawStartingAvail : null;
  const startingPriceInr = startingAvailablePriceInr ?? raw.priceInr;

  return {
    id: raw.id,
    movieId: raw.movie.id,
    movieSlug: raw.movie.slug,
    movieTitle: raw.movie.title,
    movieAgeRating: raw.movie.ageRating || 'U',
    movieDurationMinutes:
      isNonNegativeInt(raw.movie.durationMinutes) && raw.movie.durationMinutes > 0
        ? raw.movie.durationMinutes
        : 120,
    movieLanguage: raw.movie.language || raw.language,
    moviePosterUrl: resolveMoviePosterUrl(raw.movie.slug, raw.movie.posterPath),
    movieReleaseStatus: releaseStatus,
    cinemaId: raw.cinema.id,
    cinemaShortCode: raw.cinema.shortCode || '',
    cinemaSlug: raw.cinema.slug,
    cinemaName: raw.cinema.name,
    cinemaArea: raw.cinema.area || '',
    auditoriumCode: raw.auditorium.code,
    auditorium: raw.auditorium.name,
    startsAt: raw.startsAt,
    endsAt: raw.endsAt,
    dateKey: raw.istDate,
    time24: raw.time24,
    timeLabel: formattedTimeLabel,
    format,
    language: raw.language,
    startingPriceInr,
    basePriceInr,
    startingAvailablePriceInr,
    totalSeats,
    availableSeats,
    inventoryInitialized,
    availability,
    elapsed: raw.elapsed,
    bookable,
  };
}

export function adaptShowtimeList(raw: unknown): ShowtimeListResult {
  if (
    !isObject(raw) ||
    !Array.isArray(raw.showtimes) ||
    !isNonNegativeInt(raw.count) ||
    !isNonNegativeInt(raw.bookableCount) ||
    !isNullableNonNegativeInt(raw.startingPriceInr)
  ) {
    throw invalidResponse('showtime list envelope is invalid.');
  }
  const dto = raw as unknown as BackendShowtimeListDto;
  return {
    showtimes: dto.showtimes.map(adaptShowtime),
    count: dto.count,
    bookableCount: dto.bookableCount,
    startingPriceInr: dto.startingPriceInr,
    timezone: dto.timezone || IST_TIMEZONE,
    date: dto.date ?? null,
  };
}

const VALID_SEAT_CATEGORIES = new Set<BackendSeatCategory>(['CLASSIC', 'PREMIUM', 'ROYAL']);
const VALID_SEAT_STATUSES = new Set<BackendSeatInventoryStatus>(['AVAILABLE', 'BLOCKED', 'HELD', 'BOOKED']);

function normalizeSeatCategory(raw: BackendSeatCategory): SeatCategoryLower {
  if (raw === 'ROYAL') return 'royal';
  if (raw === 'PREMIUM') return 'premium';
  return 'classic';
}

function normalizeSeatStatus(raw: BackendSeatInventoryStatus): SeatInventoryStatusLower {
  if (raw === 'BLOCKED') return 'blocked';
  if (raw === 'HELD') return 'held';
  if (raw === 'BOOKED') return 'booked';
  return 'available';
}

function adaptSeatCategorySummary(raw: unknown): SeatMapCategorySummary {
  if (!isObject(raw)) {
    throw invalidResponse('seat category summary must be an object.');
  }
  const dto = raw as Partial<BackendSeatCategorySummaryDto>;
  if (
    typeof dto.category !== 'string' ||
    !VALID_SEAT_CATEGORIES.has(dto.category as BackendSeatCategory) ||
    !isNonEmptyString(dto.label) ||
    !isNonNegativeInt(dto.surchargeInr) ||
    !isNonNegativeInt(dto.priceInr) ||
    !isNonNegativeInt(dto.totalCount) ||
    !isNonNegativeInt(dto.availableCount)
  ) {
    throw invalidResponse('seat category summary contains invalid fields.');
  }
  return {
    category: normalizeSeatCategory(dto.category as BackendSeatCategory),
    label: dto.label,
    surchargeInr: dto.surchargeInr,
    priceInr: dto.priceInr,
    totalCount: dto.totalCount,
    availableCount: dto.availableCount,
  };
}

function adaptSeatItem(raw: unknown, screeningBookable: boolean): BackendSeatRecord {
  if (!isObject(raw)) {
    throw invalidResponse('seat item must be an object.');
  }
  const dto = raw as Partial<BackendSeatInventoryItemDto>;
  if (
    !isNonEmptyString(dto.id) ||
    !isNonEmptyString(dto.seatCode) ||
    !isNonEmptyString(dto.rowLabel) ||
    !isNonNegativeInt(dto.rowIndex) ||
    !isNonNegativeInt(dto.seatNumber) ||
    dto.seatNumber <= 0 ||
    typeof dto.aisleAfter !== 'boolean' ||
    typeof dto.category !== 'string' ||
    !VALID_SEAT_CATEGORIES.has(dto.category as BackendSeatCategory) ||
    !isNonNegativeInt(dto.surchargeInr) ||
    !isNonNegativeInt(dto.priceInr) ||
    typeof dto.accessible !== 'boolean' ||
    typeof dto.status !== 'string' ||
    !VALID_SEAT_STATUSES.has(dto.status as BackendSeatInventoryStatus) ||
    typeof dto.selectable !== 'boolean'
  ) {
    throw invalidResponse('seat inventory record contains invalid fields.');
  }

  const normalizedStatus = normalizeSeatStatus(dto.status as BackendSeatInventoryStatus);
  const selectable = screeningBookable && dto.selectable && normalizedStatus === 'available';

  return {
    id: dto.id,
    seatCode: dto.seatCode,
    label: dto.seatCode,
    rowLabel: dto.rowLabel,
    rowIndex: dto.rowIndex,
    seatNumber: dto.seatNumber,
    aisleAfter: dto.aisleAfter,
    category: normalizeSeatCategory(dto.category as BackendSeatCategory),
    surchargeInr: dto.surchargeInr,
    priceInr: dto.priceInr,
    accessible: dto.accessible,
    status: normalizedStatus,
    selectable,
  };
}

export function adaptSeatMap(raw: unknown): ShowtimeSeatMap {
  if (!isObject(raw)) {
    throw invalidResponse('seat map payload must be an object.');
  }
  const dto = raw as Partial<BackendSeatMapDto>;
  if (
    !isNonEmptyString(dto.showtimeId) ||
    !isObject(dto.movie) ||
    !isNonEmptyString(dto.movie.id) ||
    !isNonEmptyString(dto.movie.slug) ||
    !isNonEmptyString(dto.movie.title) ||
    typeof dto.movie.posterPath !== 'string' ||
    !VALID_RELEASE_STATUS.has(dto.movie.releaseStatus as BackendReleaseStatus) ||
    !isObject(dto.cinema) ||
    !isNonEmptyString(dto.cinema.id) ||
    !isNonEmptyString(dto.cinema.slug) ||
    !isNonEmptyString(dto.cinema.name) ||
    !isObject(dto.auditorium) ||
    !isNonEmptyString(dto.auditorium.code) ||
    !isNonEmptyString(dto.auditorium.name) ||
    !isNonNegativeInt(dto.auditorium.totalRows) ||
    dto.auditorium.totalRows <= 0 ||
    !isNonNegativeInt(dto.auditorium.seatsPerRow) ||
    dto.auditorium.seatsPerRow <= 0 ||
    (dto.auditorium.aisleAfterSeat !== null && !isNonNegativeInt(dto.auditorium.aisleAfterSeat)) ||
    !isNonEmptyString(dto.startsAt) ||
    Number.isNaN(Date.parse(dto.startsAt)) ||
    !isNonEmptyString(dto.endsAt) ||
    Number.isNaN(Date.parse(dto.endsAt)) ||
    !isNonEmptyString(dto.istDate) ||
    !isNonEmptyString(dto.time24) ||
    !isNonEmptyString(dto.timeLabel) ||
    typeof dto.format !== 'string' ||
    !isNonEmptyString(dto.language) ||
    typeof dto.availability !== 'string' ||
    !VALID_AVAILABILITY.has(dto.availability as BackendShowtimeAvailability) ||
    typeof dto.elapsed !== 'boolean' ||
    typeof dto.bookable !== 'boolean' ||
    !isNonNegativeInt(dto.basePriceInr) ||
    !isNonNegativeInt(dto.totalSeats) ||
    !isNonNegativeInt(dto.availableSeats) ||
    !isNonNegativeInt(dto.blockedSeats) ||
    (dto.heldSeats !== undefined && !isNonNegativeInt(dto.heldSeats)) ||
    (dto.bookedSeats !== undefined && !isNonNegativeInt(dto.bookedSeats)) ||
    !isNullableNonNegativeInt(dto.startingAvailablePriceInr) ||
    !Array.isArray(dto.categoryPricing) ||
    !Array.isArray(dto.seats)
  ) {
    throw invalidResponse('seat map payload is missing required validated fields.');
  }

  if (dto.seats.length === 0 || dto.seats.length !== dto.totalSeats) {
    throw invalidResponse('seat map payload contains incomplete seat inventory.');
  }

  const releaseStatus = normalizeReleaseStatus(dto.movie.releaseStatus);
  const availability = normalizeAvailability(dto.availability);
  const format = normalizeFormat(dto.format);
  const formattedTimeLabel = formatIstTimeLabel(dto.startsAt) || dto.timeLabel;

  const bookable =
    dto.bookable &&
    !dto.elapsed &&
    availability !== 'sold-out' &&
    releaseStatus === 'now-showing' &&
    dto.availableSeats > 0;

  const seats = dto.seats.map((item) => adaptSeatItem(item, bookable));
  const seenIds = new Set<string>();
  for (const seat of seats) {
    if (seenIds.has(seat.id)) {
      throw invalidResponse(`seat map contains duplicate seat id '${seat.id}'.`);
    }
    seenIds.add(seat.id);
  }

  return {
    showtimeId: dto.showtimeId,
    movieId: dto.movie.id,
    movieSlug: dto.movie.slug,
    movieTitle: dto.movie.title,
    movieAgeRating: dto.movie.ageRating || 'U',
    movieDurationMinutes:
      isNonNegativeInt(dto.movie.durationMinutes) && dto.movie.durationMinutes > 0
        ? dto.movie.durationMinutes
        : 120,
    movieLanguage: dto.movie.language || dto.language,
    moviePosterUrl: dto.movie.posterPath,
    movieReleaseStatus: releaseStatus,
    cinemaId: dto.cinema.id,
    cinemaShortCode: dto.cinema.shortCode || '',
    cinemaSlug: dto.cinema.slug,
    cinemaName: dto.cinema.name,
    cinemaArea: dto.cinema.area || '',
    auditoriumCode: dto.auditorium.code,
    auditoriumName: dto.auditorium.name,
    totalRows: dto.auditorium.totalRows,
    seatsPerRow: dto.auditorium.seatsPerRow,
    aisleAfterSeat: dto.auditorium.aisleAfterSeat,
    startsAt: dto.startsAt,
    endsAt: dto.endsAt,
    dateKey: dto.istDate,
    time24: dto.time24,
    timeLabel: formattedTimeLabel,
    timezone: dto.timezone || IST_TIMEZONE,
    format,
    language: dto.language,
    availability,
    elapsed: dto.elapsed,
    bookable,
    basePriceInr: dto.basePriceInr,
    totalSeats: dto.totalSeats,
    availableSeats: dto.availableSeats,
    blockedSeats: dto.blockedSeats,
    heldSeats: dto.heldSeats ?? 0,
    bookedSeats: dto.bookedSeats ?? 0,
    startingAvailablePriceInr: bookable ? dto.startingAvailablePriceInr : null,
    categoryPricing: dto.categoryPricing.map(adaptSeatCategorySummary),
    seats,
  };
}

/**
 * Deterministic related-movies selector operating over live backend catalog records.
 */
export function selectRelatedMovies(
  current: Pick<MovieSummary, 'id' | 'genre' | 'releaseStatus'>,
  catalog: readonly MovieSummary[],
  count = 4,
): MovieSummary[] {
  return catalog
    .filter((candidate) => candidate.id !== current.id)
    .map((candidate, index) => {
      let score = 0;
      if (candidate.genre === current.genre) score += 4;
      if (candidate.genre.includes('Drama') && current.genre.includes('Drama')) score += 2;
      if (candidate.releaseStatus === current.releaseStatus) score += 2;
      return { candidate, score, index };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, count)
    .map((entry) => entry.candidate);
}
