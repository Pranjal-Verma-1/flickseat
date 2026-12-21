export type ReleaseStatus = 'now-showing' | 'coming-soon';
export type BackendReleaseStatus = 'NOW_SHOWING' | 'COMING_SOON';
export type ScreeningFormat = '70mm' | '35mm' | 'IMAX' | '2D';
export type ShowtimeAvailability = 'available' | 'filling-fast' | 'sold-out';
export type BackendShowtimeAvailability = 'AVAILABLE' | 'FILLING_FAST' | 'SOLD_OUT';

export type MovieSortOption = 'title-asc' | 'title-desc' | 'runtime-asc' | 'runtime-desc';
export type CinemaSortOption = 'name-asc' | 'name-desc';

export type DiscoveryErrorCode =
  | 'NETWORK_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'BAD_REQUEST'
  | 'INVALID_RESPONSE'
  | 'SERVER_ERROR'
  | 'UNKNOWN_ERROR';

export interface ProblemDetailPayload {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  errorCode?: string;
  errors?: Record<string, string>;
}

export class DiscoveryApiError extends Error {
  readonly code: DiscoveryErrorCode;
  readonly status: number;
  readonly errorCode?: string;
  readonly fieldErrors?: Record<string, string>;

  constructor(
    code: DiscoveryErrorCode,
    message: string,
    status: number,
    errorCode?: string,
    fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = 'DiscoveryApiError';
    this.code = code;
    this.status = status;
    this.errorCode = errorCode;
    this.fieldErrors = fieldErrors;
  }
}

/* Raw Backend DTOs (Phase 5.3A) */

export interface BackendMovieSummaryDto {
  id: string;
  slug: string;
  title: string;
  tagline: string | null;
  synopsis: string;
  genre: string;
  durationMinutes: number;
  language: string;
  ageRating: string;
  releaseStatus: BackendReleaseStatus;
  releaseLabel: string | null;
  posterPath: string;
  posterAlt: string | null;
  formats: string[];
  startingPriceInr: number | null;
  bookableShowtimeCount: number;
  firstBookableShowtimeId: string | null;
}

export interface BackendMovieListDto {
  movies: BackendMovieSummaryDto[];
  count: number;
  sort: string;
  genres: string[];
  languages: string[];
}

export interface BackendMovieDetailDto extends BackendMovieSummaryDto {
  expandedSynopsis: string | null;
  director: string | null;
  cast: string[];
  releaseWindow: string | null;
}

export interface BackendAuditoriumDto {
  code: string;
  name: string;
  totalRows: number;
  seatsPerRow: number;
  aisleAfterSeat: number | null;
  supportedFormats: string[];
}

export interface BackendCinemaSummaryDto {
  id: string;
  shortCode: string;
  slug: string;
  name: string;
  area: string;
  location: string;
  shortDescription: string;
  screenSummary: string | null;
  auditoriumInfo: string | null;
  supportedFormats: string[];
  amenities: string[];
  illustrationPath: string;
  illustrationAlt: string | null;
  timezone: string;
  todayShowtimeCount: number;
  todayBookableCount: number;
  todayStartingPriceInr: number | null;
}

export interface BackendCinemaListDto {
  cinemas: BackendCinemaSummaryDto[];
  count: number;
  sort: string;
  areas: string[];
  formats: string[];
}

export interface BackendCinemaDetailDto extends BackendCinemaSummaryDto {
  address: string;
  description: string;
  auditoriums: BackendAuditoriumDto[];
}

export interface BackendShowtimeDto {
  id: string;
  movie: {
    id: string;
    slug: string;
    title: string;
    ageRating: string;
    durationMinutes: number;
    language: string;
    posterPath: string;
    releaseStatus: BackendReleaseStatus;
  };
  cinema: {
    id: string;
    shortCode: string;
    slug: string;
    name: string;
    area: string;
  };
  auditorium: {
    code: string;
    name: string;
  };
  startsAt: string;
  endsAt: string;
  istDate: string;
  time24: string;
  timeLabel: string;
  format: string;
  language: string;
  priceInr: number;
  basePriceInr?: number;
  startingAvailablePriceInr?: number | null;
  totalSeats?: number;
  availableSeats?: number;
  inventoryInitialized?: boolean;
  availability: BackendShowtimeAvailability;
  elapsed: boolean;
  bookable: boolean;
}

export type BackendSeatCategory = 'CLASSIC' | 'PREMIUM' | 'ROYAL';
export type SeatCategoryLower = 'classic' | 'premium' | 'royal';
export type BackendSeatInventoryStatus = 'AVAILABLE' | 'BLOCKED' | 'HELD' | 'BOOKED';
export type SeatInventoryStatusLower = 'available' | 'blocked' | 'held' | 'booked';

export interface BackendSeatCategorySummaryDto {
  category: BackendSeatCategory;
  label: string;
  surchargeInr: number;
  priceInr: number;
  totalCount: number;
  availableCount: number;
}

export interface BackendSeatInventoryItemDto {
  id: string;
  seatCode: string;
  rowLabel: string;
  rowIndex: number;
  seatNumber: number;
  aisleAfter: boolean;
  category: BackendSeatCategory;
  surchargeInr: number;
  priceInr: number;
  accessible: boolean;
  status: BackendSeatInventoryStatus;
  selectable: boolean;
}

export interface BackendSeatMapDto {
  showtimeId: string;
  movie: BackendShowtimeDto['movie'];
  cinema: BackendShowtimeDto['cinema'];
  auditorium: {
    code: string;
    name: string;
    totalRows: number;
    seatsPerRow: number;
    aisleAfterSeat: number | null;
  };
  startsAt: string;
  endsAt: string;
  istDate: string;
  time24: string;
  timeLabel: string;
  timezone: string;
  format: string;
  language: string;
  availability: BackendShowtimeAvailability;
  elapsed: boolean;
  bookable: boolean;
  basePriceInr: number;
  totalSeats: number;
  availableSeats: number;
  blockedSeats: number;
  heldSeats?: number;
  bookedSeats?: number;
  startingAvailablePriceInr: number | null;
  categoryPricing: BackendSeatCategorySummaryDto[];
  seats: BackendSeatInventoryItemDto[];
}

export interface BackendShowtimeListDto {
  showtimes: BackendShowtimeDto[];
  count: number;
  bookableCount: number;
  startingPriceInr: number | null;
  timezone: string;
  date: string | null;
}

/* Normalized Frontend Models */

export interface MovieSummary {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  synopsis: string;
  genre: string;
  durationMinutes: number;
  language: string;
  ageRating: string;
  posterUrl: string;
  posterAlt: string;
  formats: readonly ScreeningFormat[];
  releaseLabel: string;
  releaseStatus: ReleaseStatus;
  startingPriceInr: number | null;
  bookableShowtimeCount: number;
  firstBookableShowtimeId: string | null;
}

export interface MovieDetail extends MovieSummary {
  expandedSynopsis: string;
  director: string;
  cast: readonly string[];
  releaseWindow: string;
}

export interface MovieCatalogResult {
  movies: MovieSummary[];
  count: number;
  sort: MovieSortOption;
  genres: string[];
  languages: string[];
}

export interface AuditoriumInfo {
  code: string;
  name: string;
  totalRows: number;
  seatsPerRow: number;
  aisleAfterSeat: number | null;
  estimatedSeats: number;
  supportedFormats: readonly ScreeningFormat[];
}

export interface CinemaSummary {
  id: string;
  shortCode: string;
  slug: string;
  name: string;
  area: string;
  location: string;
  shortDescription: string;
  screenSummary: string;
  supportedFormats: readonly ScreeningFormat[];
  amenities: readonly string[];
  illustrationUrl: string;
  illustrationAlt: string;
  timezone: string;
  todayShowtimeCount: number;
  todayBookableCount: number;
  todayStartingPriceInr: number | null;
}

export interface CinemaDetail extends CinemaSummary {
  address: string;
  description: string;
  auditoriums: readonly AuditoriumInfo[];
}

export interface CinemaCatalogResult {
  cinemas: CinemaSummary[];
  count: number;
  sort: CinemaSortOption;
  areas: string[];
  formats: ScreeningFormat[];
}

export interface IstDateOption {
  dateKey: string; // YYYY-MM-DD in Asia/Kolkata
  relativeLabel: string | null; // "Today" | "Tomorrow" | null
  weekdayShort: string;
  dayNumber: string;
  monthShort: string;
  fullLabel: string;
}

export interface PublicShowtime {
  id: string;
  movieId: string;
  movieSlug: string;
  movieTitle: string;
  movieAgeRating: string;
  movieDurationMinutes: number;
  movieLanguage: string;
  moviePosterUrl: string;
  movieReleaseStatus: ReleaseStatus;
  cinemaId: string;
  cinemaShortCode: string;
  cinemaSlug: string;
  cinemaName: string;
  cinemaArea: string;
  auditoriumCode: string;
  auditorium: string;
  startsAt: string;
  endsAt: string;
  dateKey: string; // YYYY-MM-DD in Asia/Kolkata
  time24: string;
  timeLabel: string;
  format: ScreeningFormat;
  language: string;
  startingPriceInr: number;
  basePriceInr: number;
  startingAvailablePriceInr: number | null;
  totalSeats: number;
  availableSeats: number;
  inventoryInitialized: boolean;
  availability: ShowtimeAvailability;
  elapsed: boolean;
  bookable: boolean;
}

export interface SeatMapCategorySummary {
  category: SeatCategoryLower;
  label: string;
  surchargeInr: number;
  priceInr: number;
  totalCount: number;
  availableCount: number;
}

export interface BackendSeatRecord {
  id: string;
  seatCode: string;
  label: string;
  rowLabel: string;
  rowIndex: number;
  seatNumber: number;
  aisleAfter: boolean;
  category: SeatCategoryLower;
  surchargeInr: number;
  priceInr: number;
  accessible: boolean;
  status: SeatInventoryStatusLower;
  selectable: boolean;
}

export interface ShowtimeSeatMap {
  showtimeId: string;
  movieId: string;
  movieSlug: string;
  movieTitle: string;
  movieAgeRating: string;
  movieDurationMinutes: number;
  movieLanguage: string;
  moviePosterUrl: string;
  movieReleaseStatus: ReleaseStatus;
  cinemaId: string;
  cinemaShortCode: string;
  cinemaSlug: string;
  cinemaName: string;
  cinemaArea: string;
  auditoriumCode: string;
  auditoriumName: string;
  totalRows: number;
  seatsPerRow: number;
  aisleAfterSeat: number | null;
  startsAt: string;
  endsAt: string;
  dateKey: string;
  time24: string;
  timeLabel: string;
  timezone: string;
  format: ScreeningFormat;
  language: string;
  availability: ShowtimeAvailability;
  elapsed: boolean;
  bookable: boolean;
  basePriceInr: number;
  totalSeats: number;
  availableSeats: number;
  blockedSeats: number;
  heldSeats: number;
  bookedSeats: number;
  startingAvailablePriceInr: number | null;
  categoryPricing: SeatMapCategorySummary[];
  seats: BackendSeatRecord[];
}

export interface ShowtimeListResult {
  showtimes: PublicShowtime[];
  count: number;
  bookableCount: number;
  startingPriceInr: number | null;
  timezone: string;
  date: string | null;
}

export interface ListMoviesQuery {
  q?: string;
  status?: ReleaseStatus;
  genre?: string;
  language?: string;
  sort?: MovieSortOption;
}

export interface ListCinemasQuery {
  q?: string;
  area?: string;
  format?: ScreeningFormat;
  sort?: CinemaSortOption;
}

export interface ListShowtimesQuery {
  date?: string;
  movie?: string;
  cinema?: string;
  format?: ScreeningFormat;
}
