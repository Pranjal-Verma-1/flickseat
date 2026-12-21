import assert from 'node:assert/strict';
import test from 'node:test';

import {
  clearBookingDraft,
  getBookingDraftStorageKey,
  loadBookingDraft,
  saveBookingDraft,
  type StorageLike,
} from '../bookingDraft.ts';
import {
  resolveBookingEligibility,
  revalidateBookingContinue,
} from '../bookingValidation.ts';
import { DEMO_CINEMAS, getCinemaById } from '../cinemas.ts';
import { COMING_SOON_MOVIES, NOW_SHOWING_MOVIES } from '../movies.ts';
import {
  buildAuditoriumLayout,
  calculateBookingTotals,
  DEMO_FEE_PER_TICKET_INR,
  getSortedSelectedSeats,
  isSeatSelectable,
  MAX_BOOKING_SEATS,
  toggleSeatSelection,
} from '../seats.ts';
import {
  buildDemoShowtimes,
  getUpcomingScreeningDates,
} from '../showtimes.ts';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

// Reference timestamp: 2026-12-09 16:40 IST (UTC+05:30 -> 11:10:00Z)
const REF_AFTERNOON_IST = new Date('2026-12-09T11:10:00.000Z');

test('1. Canonical and legacy booking route resolution', () => {
  const dates = getUpcomingScreeningDates(REF_AFTERNOON_IST);
  const allShows = buildDemoShowtimes(dates);
  const eveningShow = allShows.find(
    (s) => s.dateKey === '2026-12-09' && s.time24 === '20:00' && s.availability !== 'sold-out',
  );
  assert.ok(eveningShow, 'Expected upcoming evening screening');

  const canonical = resolveBookingEligibility(eveningShow.id, REF_AFTERNOON_IST);
  assert.equal(canonical.eligible, true);
  if (canonical.eligible) {
    assert.equal(canonical.showtime.id, eveningShow.id);
    assert.equal(canonical.isLegacyAlias, false);
  }

  for (const movie of NOW_SHOWING_MOVIES) {
    assert.ok(movie.sampleShowId, `Expected sampleShowId on ${movie.slug}`);
    const aliasResult = resolveBookingEligibility(movie.sampleShowId, REF_AFTERNOON_IST);
    assert.equal(aliasResult.eligible, true, `Expected ${movie.sampleShowId} to resolve cleanly`);
    if (aliasResult.eligible) {
      assert.equal(aliasResult.isLegacyAlias, true);
      assert.equal(aliasResult.movie.id, movie.id);
    }
  }
});

test('2. Invalid, unreleased, elapsed, and sold-out screening handling without silent substitution', () => {
  const invalid = resolveBookingEligibility('fs-nonexistent-show-9999', REF_AFTERNOON_IST);
  assert.equal(invalid.eligible, false);
  if (!invalid.eligible) {
    assert.equal(invalid.reason, 'not-found');
  }

  const comingSoonMovie = COMING_SOON_MOVIES[0];
  assert.ok(comingSoonMovie);
  const unreleased = resolveBookingEligibility(`fs-${comingSoonMovie.slug}-lumiere-20261209-2000`, REF_AFTERNOON_IST);
  assert.equal(unreleased.eligible, false);
  if (!unreleased.eligible) {
    assert.equal(unreleased.reason, 'unreleased');
  }

  const dates = getUpcomingScreeningDates(REF_AFTERNOON_IST);
  const allShows = buildDemoShowtimes(dates);

  const elapsedShow = allShows.find((s) => s.dateKey === '2026-12-09' && s.time24 === '11:30');
  assert.ok(elapsedShow, 'Expected 11:30 AM showtime on 2026-12-09');
  const elapsedResult = resolveBookingEligibility(elapsedShow.id, REF_AFTERNOON_IST);
  assert.equal(elapsedResult.eligible, false);
  if (!elapsedResult.eligible) {
    assert.equal(elapsedResult.reason, 'elapsed');
    assert.equal(elapsedResult.showtime?.id, elapsedShow.id);
  }

  const soldOutShow = allShows.find((s) => s.availability === 'sold-out');
  assert.ok(soldOutShow, 'Expected a deterministic sold-out demo screening');
  const soldOutResult = resolveBookingEligibility(soldOutShow.id, REF_AFTERNOON_IST);
  assert.equal(soldOutResult.eligible, false);
  if (!soldOutResult.eligible) {
    assert.equal(soldOutResult.reason, 'sold-out');
    assert.equal(soldOutResult.showtime?.id, soldOutShow.id);
  }
});

test('3 & 4. Deterministic seat layouts, availability fixtures, and unique seat IDs', () => {
  const dates = getUpcomingScreeningDates(REF_AFTERNOON_IST);
  const allShows = buildDemoShowtimes(dates);
  const bookableShows = allShows.filter((s) => s.availability !== 'sold-out').slice(0, 8);

  for (const show of bookableShows) {
    const cinema = getCinemaById(show.cinemaId);
    assert.ok(cinema);
    const layoutA = buildAuditoriumLayout(show, cinema);
    const layoutB = buildAuditoriumLayout(show, cinema);

    assert.deepEqual(
      layoutA.rows.map((r) => r.seats.map((s) => [s.id, s.availability, s.priceInr])),
      layoutB.rows.map((r) => r.seats.map((s) => [s.id, s.availability, s.priceInr])),
      'Expected identical layout across repeated builds',
    );

    const allIds = layoutA.rows.flatMap((r) => r.seats.map((s) => s.id));
    assert.equal(new Set(allIds).size, allIds.length, `Duplicate seat ID in ${show.id}`);
    assert.ok(layoutA.availableSeats >= 8, `Expected bookable seats in ${show.id}`);
  }
});

test('5, 6, 7, 8. Seat selection, deselection, unavailable rejection, max-6 limit, and duplicate prevention', () => {
  const dates = getUpcomingScreeningDates(REF_AFTERNOON_IST);
  const show = buildDemoShowtimes(dates).find(
    (s) => s.dateKey === '2026-12-09' && s.time24 === '20:00' && s.availability !== 'sold-out',
  );
  assert.ok(show);
  const cinema = getCinemaById(show.cinemaId);
  assert.ok(cinema);
  const layout = buildAuditoriumLayout(show, cinema);

  const allSeats = layout.rows.flatMap((r) => r.seats);
  const availableSeats = allSeats.filter(isSeatSelectable);
  const unavailableSeat = allSeats.find((s) => !isSeatSelectable(s));
  assert.ok(availableSeats.length >= 7, 'Need at least 7 available seats for limit test');
  assert.ok(unavailableSeat, 'Need at least 1 unavailable seat for fixture test');

  // Unavailable seat rejected
  const unavailAttempt = toggleSeatSelection([], unavailableSeat, layout);
  assert.equal(unavailAttempt.reason, 'unavailable');
  assert.deepEqual(unavailAttempt.nextIds, []);

  // Select and deselect
  const firstPick = toggleSeatSelection([], availableSeats[0], layout);
  assert.equal(firstPick.reason, 'selected');
  assert.deepEqual(firstPick.nextIds, [availableSeats[0].id]);

  const deselected = toggleSeatSelection(firstPick.nextIds, availableSeats[0], layout);
  assert.equal(deselected.reason, 'deselected');
  assert.deepEqual(deselected.nextIds, []);

  // Duplicate prevention when sorting/toggling already normalized list
  let selectedIds: string[] = [];
  for (let i = 0; i < MAX_BOOKING_SEATS; i += 1) {
    const res = toggleSeatSelection(selectedIds, availableSeats[i], layout);
    assert.equal(res.reason, 'selected');
    selectedIds = res.nextIds;
  }
  assert.equal(selectedIds.length, MAX_BOOKING_SEATS);

  // 7th seat hits max cap without replacing existing seats
  const overCap = toggleSeatSelection(selectedIds, availableSeats[MAX_BOOKING_SEATS], layout);
  assert.equal(overCap.reason, 'limit-reached');
  assert.deepEqual(overCap.nextIds, selectedIds);

  // Duplicate IDs filtered deterministically
  const sorted = getSortedSelectedSeats([availableSeats[2].id, availableSeats[0].id, availableSeats[2].id], layout);
  assert.equal(sorted.length, 2);
});

test('9. Category pricing and integer total calculations', () => {
  const dates = getUpcomingScreeningDates(REF_AFTERNOON_IST);
  const show = buildDemoShowtimes(dates).find(
    (s) => s.dateKey === '2026-12-09' && s.time24 === '20:00' && s.availability !== 'sold-out',
  );
  assert.ok(show);
  const cinema = getCinemaById(show.cinemaId) ?? DEMO_CINEMAS[0];
  const layout = buildAuditoriumLayout(show, cinema);

  const classicPrice = layout.categories.find((c) => c.category === 'classic')?.priceInr;
  assert.equal(classicPrice, show.startingPriceInr);

  const classicSeat = layout.rows.find((r) => r.category === 'classic')?.seats.find(isSeatSelectable);
  const royalSeat = layout.rows.find((r) => r.category === 'royal')?.seats.find(isSeatSelectable);
  assert.ok(classicSeat && royalSeat);
  assert.ok(royalSeat.priceInr > classicSeat.priceInr);

  const picked = getSortedSelectedSeats([royalSeat.id, classicSeat.id], layout);
  const totals = calculateBookingTotals(picked);
  assert.equal(totals.seatCount, 2);
  assert.equal(totals.ticketSubtotalInr, royalSeat.priceInr + classicSeat.priceInr);
  assert.equal(totals.demoFeeInr, 2 * DEMO_FEE_PER_TICKET_INR);
  assert.equal(totals.totalInr, totals.ticketSubtotalInr + totals.demoFeeInr);
  assert.equal(Number.isInteger(totals.totalInr), true);
});

test('10, 11, 12, 13. Screening-specific draft isolation, restoration, corruption, and stale seat rejection', () => {
  const storage = createMemoryStorage();
  const dates = getUpcomingScreeningDates(REF_AFTERNOON_IST);
  const shows = buildDemoShowtimes(dates).filter((s) => s.availability !== 'sold-out');
  const showA = shows[0];
  const showB = shows.find((s) => s.id !== showA.id);
  assert.ok(showA && showB);

  const cinemaA = getCinemaById(showA.cinemaId)!;
  const cinemaB = getCinemaById(showB.cinemaId)!;
  const layoutA = buildAuditoriumLayout(showA, cinemaA);
  const layoutB = buildAuditoriumLayout(showB, cinemaB);

  const seatA1 = layoutA.rows.flatMap((r) => r.seats).find(isSeatSelectable)!;
  const seatA2 = layoutA.rows.flatMap((r) => r.seats).filter(isSeatSelectable)[1]!;
  const unavailableA = layoutA.rows.flatMap((r) => r.seats).find((s) => !isSeatSelectable(s))!;

  // Save draft for showA and confirm isolation from showB
  assert.equal(saveBookingDraft(showA.id, [seatA2.id, seatA1.id], layoutA, storage), true);
  const loadedB = loadBookingDraft(showB.id, layoutB, storage);
  assert.deepEqual(loadedB.seatIds, []);

  // Restores sorted seats for showA
  const loadedA = loadBookingDraft(showA.id, layoutA, storage);
  assert.deepEqual(loadedA.seatIds, getSortedSelectedSeats([seatA1.id, seatA2.id], layoutA).map((s) => s.id));
  assert.equal(loadedA.hadCorruptedDraft, false);

  // Corrupted JSON rejected safely
  storage.setItem(getBookingDraftStorageKey(showA.id), '{not-valid-json');
  const corrupted = loadBookingDraft(showA.id, layoutA, storage);
  assert.equal(corrupted.hadCorruptedDraft, true);
  assert.deepEqual(corrupted.seatIds, []);

  // Unsupported version rejected safely
  storage.setItem(
    getBookingDraftStorageKey(showA.id),
    JSON.stringify({ version: 99, showtimeId: showA.id, selectedSeatIds: [seatA1.id] }),
  );
  const wrongVersion = loadBookingDraft(showA.id, layoutA, storage);
  assert.equal(wrongVersion.hadCorruptedDraft, true);
  assert.deepEqual(wrongVersion.seatIds, []);

  // Stale/unavailable or unknown seat IDs stripped while preserving valid ones; forged prices ignored
  storage.setItem(
    getBookingDraftStorageKey(showA.id),
    JSON.stringify({
      version: 1,
      showtimeId: showA.id,
      selectedSeatIds: [seatA1.id, unavailableA.id, 'Z99'],
      forgedTotal: 1,
      updatedAt: new Date().toISOString(),
    }),
  );
  const sanitized = loadBookingDraft(showA.id, layoutA, storage);
  assert.deepEqual(sanitized.seatIds, [seatA1.id]);
  assert.deepEqual(sanitized.droppedSeatIds, [unavailableA.id, 'Z99']);

  clearBookingDraft(showA.id, storage);
  assert.deepEqual(loadBookingDraft(showA.id, layoutA, storage).seatIds, []);

  // Storage throwing errors does not crash
  const throwingStorage: StorageLike = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
    removeItem: () => {
      throw new Error('blocked');
    },
  };
  assert.equal(saveBookingDraft(showA.id, [seatA1.id], layoutA, throwingStorage), false);
  assert.deepEqual(loadBookingDraft(showA.id, layoutA, throwingStorage).seatIds, []);
});

test('14 & 15. Continue validation and IST screening date rollover behavior', () => {
  const beforeMidnightIst = new Date('2026-12-09T18:29:00.000Z'); // 23:59 IST on Dec 9
  const afterMidnightIst = new Date('2026-12-09T18:31:00.000Z'); // 00:01 IST on Dec 10

  const datesDec9 = getUpcomingScreeningDates(beforeMidnightIst);
  const datesDec10 = getUpcomingScreeningDates(afterMidnightIst);
  assert.equal(datesDec9[0]?.dateKey, '2026-12-09');
  assert.equal(datesDec10[0]?.dateKey, '2026-12-10');

  const dec9Show = buildDemoShowtimes(datesDec9).find(
    (s) => s.dateKey === '2026-12-09' && s.time24 === '21:45' && s.availability !== 'sold-out',
  );
  assert.ok(dec9Show);

  // Before Dec 9 21:45 IST (using REF_AFTERNOON_IST = 16:40 IST) -> eligible & Continue succeeds
  const cinema = getCinemaById(dec9Show.cinemaId)!;
  const layout = buildAuditoriumLayout(dec9Show, cinema);
  const validSeats = layout.rows.flatMap((r) => r.seats).filter(isSeatSelectable).slice(0, 2);

  const emptyContinue = revalidateBookingContinue(dec9Show.id, [], REF_AFTERNOON_IST);
  assert.equal(emptyContinue.valid, false);
  if (!emptyContinue.valid) {
    assert.equal(emptyContinue.reason, 'no-seats');
  }

  const validContinue = revalidateBookingContinue(
    dec9Show.id,
    validSeats.map((s) => s.id),
    REF_AFTERNOON_IST,
  );
  assert.equal(validContinue.valid, true);
  if (validContinue.valid) {
    assert.equal(validContinue.totals.seatCount, 2);
    assert.equal(
      validContinue.totals.totalInr,
      validSeats.reduce((sum, s) => sum + s.priceInr, 0) + 2 * DEMO_FEE_PER_TICKET_INR,
    );
  }

  // Same Dec 9 21:45 showtime after midnight IST (Dec 10 00:01 IST) is outside active schedule -> ineligible
  const rolledOver = revalidateBookingContinue(
    dec9Show.id,
    validSeats.map((s) => s.id),
    afterMidnightIst,
  );
  assert.equal(rolledOver.valid, false);

  // An Dec 10 morning slot is bookable at Dec 10 00:01 IST
  const dec10Show = buildDemoShowtimes(datesDec10).find(
    (s) => s.dateKey === '2026-12-10' && s.time24 === '11:30' && s.availability !== 'sold-out',
  );
  assert.ok(dec10Show);
  const dec10Eligible = resolveBookingEligibility(dec10Show.id, afterMidnightIst);
  assert.equal(dec10Eligible.eligible, true);
});
