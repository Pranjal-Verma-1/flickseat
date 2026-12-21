import {
  NOW_SHOWING_MOVIES,
  type MovieListing,
  type ScreeningFormat,
} from './movies.ts';
import {
  DEMO_CINEMAS,
  getCinemaById,
  type DemoCinema,
} from './cinemas.ts';

export { DEMO_CINEMAS, getCinemaById, getCinemaBySlug, type DemoCinema } from './cinemas.ts';

export type ShowtimeAvailability = 'available' | 'filling-fast' | 'sold-out';

export interface ScreeningDateOption {
  dateKey: string; // YYYY-MM-DD in Asia/Kolkata
  relativeLabel: string | null; // "Today" | "Tomorrow" | null
  weekdayShort: string;
  dayNumber: string;
  monthShort: string;
  fullLabel: string;
}

export interface DemoShowtime {
  id: string;
  movieId: string;
  cinemaId: string;
  dateKey: string; // YYYY-MM-DD in Asia/Kolkata
  timeLabel: string;
  time24: string; // HH:MM (24-hour IST)
  format: ScreeningFormat;
  language: string;
  startingPriceInr: number;
  availability: ShowtimeAvailability;
  auditorium: string;
  isDemo: true;
}

const IST_TIMEZONE = 'Asia/Kolkata';

const FORMAT_PRICE_UPLIFT: Record<ScreeningFormat, number> = {
  '2D': 0,
  '35mm': 40,
  '70mm': 60,
  IMAX: 100,
};

const CINEMA_BASE_PRICE: Record<string, number> = {
  'cin-lumiere': 280,
  'cin-metro': 320,
  'cin-arcade': 260,
};

function formatIstDateParts(date: Date): {
  dateKey: string;
  weekdayShort: string;
  dayNumber: string;
  monthShort: string;
  fullLabel: string;
} {
  const dateKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);

  const weekdayShort = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    weekday: 'short',
  }).format(date);

  const dayNumber = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
  }).format(date);

  const monthShort = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    month: 'short',
  }).format(date);

  const fullLabel = new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TIMEZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(date);

  return { dateKey, weekdayShort, dayNumber, monthShort, fullLabel };
}

/**
 * Returns current YYYY-MM-DD dateKey and minutes-since-midnight in Asia/Kolkata.
 */
export function getIstClockParts(referenceNow: Date = new Date()): {
  dateKey: string;
  minutesSinceMidnight: number;
} {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(referenceNow);
  const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]));

  const dateKey = `${lookup.year}-${lookup.month}-${lookup.day}`;
  const hours = Number(lookup.hour ?? 0) % 24;
  const minutes = Number(lookup.minute ?? 0);

  return {
    dateKey,
    minutesSinceMidnight: hours * 60 + minutes,
  };
}

/**
 * Generates four deterministic Asia/Kolkata screening dates anchored to current IST date.
 */
export function getUpcomingScreeningDates(referenceNow: Date = new Date()): ScreeningDateOption[] {
  const { dateKey: istAnchorParts } = getIstClockParts(referenceNow);
  const [yearStr, monthStr, dayStr] = istAnchorParts.split('-');
  // 06:30 UTC == 12:00 IST, safely centered inside the intended IST calendar day
  const baseNoonIst = Date.UTC(Number(yearStr), Number(monthStr) - 1, Number(dayStr), 6, 30, 0);

  return [0, 1, 2, 3].map((offset) => {
    const targetDate = new Date(baseNoonIst + offset * 86_400_000);
    const parts = formatIstDateParts(targetDate);
    return {
      ...parts,
      relativeLabel: offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : null,
    };
  });
}

interface SlotTemplate {
  timeLabel: string;
  time24: string;
  preferSpecialtyFormat: boolean;
  availability: ShowtimeAvailability;
  auditorium: string;
}

const CINEMA_TEMPLATES: Record<string, readonly SlotTemplate[]> = {
  'cin-lumiere': [
    { timeLabel: '11:30 AM', time24: '11:30', preferSpecialtyFormat: true, availability: 'available', auditorium: 'Hall 01' },
    { timeLabel: '4:15 PM', time24: '16:15', preferSpecialtyFormat: false, availability: 'filling-fast', auditorium: 'Hall 02' },
    { timeLabel: '8:00 PM', time24: '20:00', preferSpecialtyFormat: true, availability: 'available', auditorium: 'Hall 01' },
  ],
  'cin-metro': [
    { timeLabel: '1:45 PM', time24: '13:45', preferSpecialtyFormat: true, availability: 'available', auditorium: 'Screen A' },
    { timeLabel: '6:30 PM', time24: '18:30', preferSpecialtyFormat: false, availability: 'sold-out', auditorium: 'Screen B' },
    { timeLabel: '9:45 PM', time24: '21:45', preferSpecialtyFormat: true, availability: 'filling-fast', auditorium: 'Screen A' },
  ],
  'cin-arcade': [
    { timeLabel: '2:15 PM', time24: '14:15', preferSpecialtyFormat: true, availability: 'available', auditorium: 'Room 1' },
    { timeLabel: '7:15 PM', time24: '19:15', preferSpecialtyFormat: false, availability: 'available', auditorium: 'Room 1' },
  ],
};

function selectCompatibleFormat(
  movie: MovieListing,
  cinema: DemoCinema,
  preferSpecialty: boolean,
): ScreeningFormat {
  const compatible = movie.formats.filter((fmt) => cinema.supportedFormats.includes(fmt));
  const pool = compatible.length > 0 ? compatible : ['2D' as const];

  if (preferSpecialty) {
    const specialty = pool.find((fmt) => fmt !== '2D');
    return specialty ?? pool[0];
  }

  return pool.includes('2D') ? '2D' : pool[pool.length - 1];
}

function buildCanonicalShowtimeId(
  movieSlug: string,
  cinemaShortCode: string,
  dateKey: string,
  time24: string,
): string {
  const dateCompact = dateKey.replaceAll('-', '');
  const timeCompact = time24.replace(':', '');
  return `fs-${movieSlug}-${cinemaShortCode}-${dateCompact}-${timeCompact}`;
}

/**
 * Generates deterministic, date-anchored local-demo showtimes for Now Showing movies.
 * - Uses canonical date-specific IDs (`fs-<movie>-<cinema>-<yyyymmdd>-<hhmm>`) so IDs never
 *   collide across dates or shift after midnight rollover.
 * - Enforces format compatibility (`movie.formats ∩ cinema.supportedFormats`).
 * - Excludes Coming Soon movies cleanly.
 */
export function buildDemoShowtimes(dates: readonly ScreeningDateOption[]): DemoShowtime[] {
  const showtimes: DemoShowtime[] = [];

  NOW_SHOWING_MOVIES.forEach((movie) => {
    dates.forEach((dateObj) => {
      const dayNumberInt = Number(dateObj.dayNumber);
      const isArcadeMaintenanceDay = dateObj.weekdayShort === 'Sat' || dayNumberInt % 7 === 0;
      const isMetroPrivateScreening =
        movie.slug === 'sunday-encore' && dateObj.weekdayShort === 'Fri';

      DEMO_CINEMAS.forEach((cinema) => {
        // Leave one recurring weekday at Arcade unscheduled so empty-date states are consistent
        if (isArcadeMaintenanceDay && cinema.id === 'cin-arcade') {
          return;
        }
        // Leave Sunday Encore off Metro on Fridays for realistic schedule variance
        if (isMetroPrivateScreening && cinema.id === 'cin-metro') {
          return;
        }

        const templates = CINEMA_TEMPLATES[cinema.id];
        const basePrice = CINEMA_BASE_PRICE[cinema.id] ?? 280;

        templates.forEach((slot) => {
          const format = selectCompatibleFormat(movie, cinema, slot.preferSpecialtyFormat);
          const startingPriceInr = basePrice + (FORMAT_PRICE_UPLIFT[format] ?? 0);
          const id = buildCanonicalShowtimeId(
            movie.slug,
            cinema.shortCode,
            dateObj.dateKey,
            slot.time24,
          );

          // Deterministic calendar-date-keyed availability (invariant across midnight rollovers)
          let availability = slot.availability;
          if (
            (dateObj.weekdayShort === 'Fri' || dateObj.weekdayShort === 'Sat') &&
            slot.availability === 'sold-out'
          ) {
            availability = 'available';
          }

          showtimes.push({
            id,
            movieId: movie.id,
            cinemaId: cinema.id,
            dateKey: dateObj.dateKey,
            timeLabel: slot.timeLabel,
            time24: slot.time24,
            format,
            language: movie.language,
            startingPriceInr,
            availability,
            auditorium: slot.auditorium,
            isDemo: true,
          });
        });
      });
    });
  });

  return showtimes;
}

/**
 * Checks whether a demo screening has already elapsed in Asia/Kolkata.
 */
export function isShowtimeElapsed(
  show: Pick<DemoShowtime, 'dateKey' | 'time24'>,
  referenceNow: Date = new Date(),
): boolean {
  const istNow = getIstClockParts(referenceNow);
  if (show.dateKey < istNow.dateKey) return true;
  if (show.dateKey > istNow.dateKey) return false;

  const [hoursStr, minutesStr] = show.time24.split(':');
  const showMinutes = Number(hoursStr) * 60 + Number(minutesStr);
  return showMinutes <= istNow.minutesSinceMidnight;
}

/**
 * A screening is bookable only if it is not sold out and has not elapsed in Asia/Kolkata.
 */
export function isShowtimeBookable(
  show: DemoShowtime,
  referenceNow: Date = new Date(),
): boolean {
  return show.availability !== 'sold-out' && !isShowtimeElapsed(show, referenceNow);
}

/**
 * Returns lowest ticket price among bookable matching screenings, or null when none are bookable.
 */
export function getBookableStartingPrice(
  shows: readonly DemoShowtime[],
  referenceNow: Date = new Date(),
): number | null {
  let minPrice = Infinity;
  for (const show of shows) {
    if (isShowtimeBookable(show, referenceNow) && show.startingPriceInr < minPrice) {
      minPrice = show.startingPriceInr;
    }
  }
  return Number.isFinite(minPrice) ? minPrice : null;
}

/**
 * Compatibility resolver supporting both canonical date-specific show IDs and
 * legacy Phase 2/3.1 sample IDs (show-101, show-204, show-308, show-412).
 */
export function resolveShowtimeById(
  showId: string | undefined,
  referenceNow: Date = new Date(),
): { showtime: DemoShowtime; movie: MovieListing; cinema: DemoCinema; isLegacyAlias: boolean } | null {
  if (!showId) return null;

  const dates = getUpcomingScreeningDates(referenceNow);
  const allShowtimes = buildDemoShowtimes(dates);

  const exactMatch = allShowtimes.find((show) => show.id === showId);
  if (exactMatch) {
    const movie = NOW_SHOWING_MOVIES.find((m) => m.id === exactMatch.movieId);
    const cinema = getCinemaById(exactMatch.cinemaId);
    if (movie && cinema) {
      return { showtime: exactMatch, movie, cinema, isLegacyAlias: false };
    }
  }

  const legacyMovie = NOW_SHOWING_MOVIES.find((m) => m.sampleShowId === showId);
  if (legacyMovie) {
    const movieShows = allShowtimes.filter((s) => s.movieId === legacyMovie.id);
    const bookable = movieShows.find((s) => isShowtimeBookable(s, referenceNow)) ?? movieShows[0];
    if (bookable) {
      const cinema = getCinemaById(bookable.cinemaId);
      if (cinema) {
        return { showtime: bookable, movie: legacyMovie, cinema, isLegacyAlias: true };
      }
    }
  }

  return null;
}
