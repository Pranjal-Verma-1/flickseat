import assert from 'node:assert/strict';
import test from 'node:test';
import { ALL_MOVIES, COMING_SOON_MOVIES, NOW_SHOWING_MOVIES } from '../movies.ts';
import { DEMO_CINEMAS, getCinemaById } from '../cinemas.ts';
import {
  buildDemoShowtimes,
  getBookableStartingPrice,
  getIstClockParts,
  getUpcomingScreeningDates,
  isShowtimeBookable,
  isShowtimeElapsed,
  resolveShowtimeById,
} from '../showtimes.ts';

test('showtime IDs are globally unique and date-specific across all 4 days', () => {
  const ref = new Date('2026-12-09T10:00:00+05:30');
  const dates = getUpcomingScreeningDates(ref);
  const shows = buildDemoShowtimes(dates);

  assert.ok(shows.length > 0, 'Expected generated showtimes');

  const ids = new Set(shows.map((s) => s.id));
  assert.equal(ids.size, shows.length, 'Every showtime must have a unique ID');

  for (const show of shows) {
    const compactDate = show.dateKey.replaceAll('-', '');
    assert.ok(
      show.id.includes(compactDate),
      `Expected showtime ID ${show.id} to encode date ${compactDate}`,
    );
  }
});

test('date rollover preserves existing calendar-date showtime IDs without reassignment', () => {
  const dayOneRef = new Date('2026-12-09T16:15:00+05:30');
  const dayTwoRef = new Date('2026-12-10T00:05:00+05:30'); // After midnight IST

  const dayOneShows = buildDemoShowtimes(getUpcomingScreeningDates(dayOneRef));
  const dayTwoShows = buildDemoShowtimes(getUpcomingScreeningDates(dayTwoRef));

  const sharedDateKeys = new Set(['2026-12-10', '2026-12-11', '2026-12-12']);

  const dayOneMap = new Map(
    dayOneShows.filter((s) => sharedDateKeys.has(s.dateKey)).map((s) => [s.id, s]),
  );
  const dayTwoMap = new Map(
    dayTwoShows.filter((s) => sharedDateKeys.has(s.dateKey)).map((s) => [s.id, s]),
  );

  assert.equal(dayOneMap.size, dayTwoMap.size, 'Shared dates should have matching show counts');

  for (const [id, prevShow] of dayOneMap.entries()) {
    const nextShow = dayTwoMap.get(id);
    assert.ok(nextShow, `Showtime ID ${id} must persist identically after midnight rollover`);
    assert.equal(nextShow.movieId, prevShow.movieId);
    assert.equal(nextShow.cinemaId, prevShow.cinemaId);
    assert.equal(nextShow.dateKey, prevShow.dateKey);
    assert.equal(nextShow.time24, prevShow.time24);
    assert.equal(nextShow.format, prevShow.format);
  }
});

test('every showtime maintains valid movie, cinema, and format intersection relationships', () => {
  const dates = getUpcomingScreeningDates(new Date('2026-12-09T10:00:00+05:30'));
  const shows = buildDemoShowtimes(dates);

  const nowShowingIds = new Set(NOW_SHOWING_MOVIES.map((m) => m.id));
  const comingSoonIds = new Set(COMING_SOON_MOVIES.map((m) => m.id));

  for (const show of shows) {
    assert.ok(nowShowingIds.has(show.movieId), `Invalid or unreleased movieId: ${show.movieId}`);
    assert.equal(
      comingSoonIds.has(show.movieId),
      false,
      'Coming Soon titles must not have scheduled screenings',
    );

    const movie = ALL_MOVIES.find((m) => m.id === show.movieId);
    const cinema = getCinemaById(show.cinemaId);
    assert.ok(movie, 'Movie must exist');
    assert.ok(cinema, 'Cinema must exist');

    assert.ok(
      movie.formats.includes(show.format),
      `Movie ${movie.title} does not support format ${show.format}`,
    );
    assert.ok(
      cinema.supportedFormats.includes(show.format),
      `Cinema ${cinema.name} does not support format ${show.format}`,
    );
    assert.ok(show.startingPriceInr > 0, 'Price must be positive');
  }

  assert.equal(DEMO_CINEMAS.length, 3);
});

test('Asia/Kolkata midnight boundary and elapsed same-day screenings behave accurately', () => {
  // 23:59 IST on 2026-12-09
  const beforeMidnight = new Date('2026-12-09T23:59:00+05:30');
  // 00:01 IST on 2026-12-10
  const afterMidnight = new Date('2026-12-10T00:01:00+05:30');

  assert.equal(getIstClockParts(beforeMidnight).dateKey, '2026-12-09');
  assert.equal(getIstClockParts(afterMidnight).dateKey, '2026-12-10');

  const datesBefore = getUpcomingScreeningDates(beforeMidnight);
  const datesAfter = getUpcomingScreeningDates(afterMidnight);
  assert.equal(datesBefore[0].dateKey, '2026-12-09');
  assert.equal(datesBefore[0].relativeLabel, 'Today');
  assert.equal(datesAfter[0].dateKey, '2026-12-10');
  assert.equal(datesAfter[0].relativeLabel, 'Today');

  // At 16:15 IST on 2026-12-09, 11:30 and 16:15 are elapsed while 20:00 is upcoming
  const afternoonIst = new Date('2026-12-09T16:15:00+05:30');
  assert.equal(isShowtimeElapsed({ dateKey: '2026-12-09', time24: '11:30' }, afternoonIst), true);
  assert.equal(isShowtimeElapsed({ dateKey: '2026-12-09', time24: '16:15' }, afternoonIst), true);
  assert.equal(isShowtimeElapsed({ dateKey: '2026-12-09', time24: '20:00' }, afternoonIst), false);
  assert.equal(isShowtimeElapsed({ dateKey: '2026-12-10', time24: '11:30' }, afternoonIst), false);
});

test('getBookableStartingPrice ignores sold-out and elapsed screenings', () => {
  const ref = new Date('2026-12-09T16:15:00+05:30');
  const dates = getUpcomingScreeningDates(ref);
  const shows = buildDemoShowtimes(dates);

  const metroLastMatineeToday = shows.filter(
    (s) =>
      s.movieId === 'mov-last-matinee' &&
      s.cinemaId === 'cin-metro' &&
      s.dateKey === '2026-12-09',
  );

  // Slots at Metro for Last Matinee today: 13:45 (70mm, ₹380, elapsed), 18:30 (2D, ₹320, sold-out), 21:45 (70mm, ₹380, filling-fast)
  const bookable = metroLastMatineeToday.filter((s) => isShowtimeBookable(s, ref));
  assert.equal(bookable.length, 1);
  assert.equal(bookable[0].time24, '21:45');
  assert.equal(getBookableStartingPrice(metroLastMatineeToday, ref), 380);

  // If filtering strictly to sold-out 2D slot, starting price must be null
  const soldOutOnly = metroLastMatineeToday.filter((s) => s.format === '2D');
  assert.equal(getBookableStartingPrice(soldOutOnly, ref), null);
});

test('legacy sample booking aliases resolve cleanly to valid bookable screenings', () => {
  const ref = new Date('2026-12-09T10:00:00+05:30');
  for (const movie of NOW_SHOWING_MOVIES) {
    const resolved = resolveShowtimeById(movie.sampleShowId, ref);
    assert.ok(resolved, `Legacy sampleShowId ${movie.sampleShowId} should resolve`);
    assert.equal(resolved.movie.id, movie.id);
    assert.equal(resolved.isLegacyAlias, true);

    const canonicalResolved = resolveShowtimeById(resolved.showtime.id, ref);
    assert.ok(canonicalResolved);
    assert.equal(canonicalResolved.isLegacyAlias, false);
    assert.equal(canonicalResolved.showtime.id, resolved.showtime.id);
  }
});
