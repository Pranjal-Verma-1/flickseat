import assert from 'node:assert/strict';
import test from 'node:test';

import {
  getBookingDraftStorageKey,
  loadBookingDraft,
  saveBookingDraft,
  type StorageLike,
} from '../bookingDraft.ts';
import {
  revalidateBookingContinue,
  validateBookingDraftForReview,
} from '../bookingValidation.ts';
import { getCinemaById } from '../cinemas.ts';
import {
  createDemoBooking,
  DEMO_BOOKINGS_STORAGE_KEY,
  findLatestBookingForShowtime,
  listDemoBookings,
  resolveConfirmationRouteBooking,
} from '../demoBookings.ts';
import {
  buildAuditoriumLayout,
  DEMO_FEE_PER_TICKET_INR,
  isSeatSelectable,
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

// Fixed clock: 2026-12-09 17:00 IST (11:30:00Z)
const FIXED_IST_AFTERNOON = new Date('2026-12-09T11:30:00.000Z');
const FIXED_IST_LATER = new Date('2026-12-09T11:35:00.000Z');

function getBookableSampleShow(index = 0) {
  const dates = getUpcomingScreeningDates(FIXED_IST_AFTERNOON);
  const shows = buildDemoShowtimes(dates).filter(
    (s) =>
      s.dateKey === '2026-12-09' &&
      (s.time24 === '20:00' || s.time24 === '21:45' || s.time24 === '19:15') &&
      s.availability !== 'sold-out',
  );
  const show = shows[index];
  assert.ok(show, `Expected upcoming bookable show at index ${index}`);
  const cinema = getCinemaById(show.cinemaId)!;
  const layout = buildAuditoriumLayout(show, cinema);
  return { show, cinema, layout };
}

test('1 & 2. Valid review draft and empty review draft handling', () => {
  const storage = createMemoryStorage();
  const { show, layout } = getBookableSampleShow(0);
  const seats = layout.rows.flatMap((r) => r.seats).filter(isSeatSelectable).slice(0, 2);

  // Empty draft initially
  const emptyReview = validateBookingDraftForReview(show.id, storage, FIXED_IST_AFTERNOON);
  assert.equal(emptyReview.valid, false);
  if (!emptyReview.valid) {
    assert.equal(emptyReview.reason, 'empty-draft');
  }

  // Save valid draft -> review succeeds with sorted seats & token
  saveBookingDraft(show.id, [seats[1].id, seats[0].id], layout, storage);
  const validReview = validateBookingDraftForReview(show.id, storage, FIXED_IST_AFTERNOON);
  assert.equal(validReview.valid, true);
  if (validReview.valid) {
    assert.equal(validReview.selectedSeats.length, 2);
    assert.ok(validReview.submissionToken.length > 0);
    assert.equal(
      validReview.totals.ticketSubtotalInr,
      seats[0].priceInr + seats[1].priceInr,
    );
  }
});

test('3, 4, 5. Unknown, elapsed, and sold-out screening rejection on review', () => {
  const storage = createMemoryStorage();
  const dates = getUpcomingScreeningDates(FIXED_IST_AFTERNOON);
  const allShows = buildDemoShowtimes(dates);

  const unknownReview = validateBookingDraftForReview('fs-unknown-screening-000', storage, FIXED_IST_AFTERNOON);
  assert.equal(unknownReview.valid, false);
  if (!unknownReview.valid) {
    assert.equal(unknownReview.reason, 'not-found');
  }

  const elapsedShow = allShows.find((s) => s.dateKey === '2026-12-09' && s.time24 === '11:30')!;
  const elapsedReview = validateBookingDraftForReview(elapsedShow.id, storage, FIXED_IST_AFTERNOON);
  assert.equal(elapsedReview.valid, false);
  if (!elapsedReview.valid) {
    assert.equal(elapsedReview.reason, 'elapsed');
  }

  const soldOutShow = allShows.find((s) => s.availability === 'sold-out')!;
  const soldOutReview = validateBookingDraftForReview(soldOutShow.id, storage, FIXED_IST_AFTERNOON);
  assert.equal(soldOutReview.valid, false);
  if (!soldOutReview.valid) {
    assert.equal(soldOutReview.reason, 'sold-out');
  }
});

test('6, 7, 8. Invalid/unavailable seats, >6 seats cap, and tampered stored totals recalculation', () => {
  const storage = createMemoryStorage();
  const { show, layout } = getBookableSampleShow(0);
  const allSeats = layout.rows.flatMap((r) => r.seats);
  const available = allSeats.filter(isSeatSelectable);
  const unavailable = allSeats.find((s) => !isSeatSelectable(s))!;

  // Tampered unavailable / invalid seats rejected by Continue & submission
  const invalidCheck = revalidateBookingContinue(show.id, [unavailable.id, 'ZZ99'], FIXED_IST_AFTERNOON);
  assert.equal(invalidCheck.valid, false);
  if (!invalidCheck.valid) {
    assert.equal(invalidCheck.reason, 'unavailable-seats');
  }

  // More than 6 seats rejected cleanly
  const sevenIds = available.slice(0, 7).map((s) => s.id);
  const tooManyCheck = revalidateBookingContinue(show.id, sevenIds, FIXED_IST_AFTERNOON);
  assert.equal(tooManyCheck.valid, false);
  if (!tooManyCheck.valid) {
    assert.equal(tooManyCheck.reason, 'too-many-seats');
  }

  // Tampered >6 draft in storage rejected on review validation
  storage.setItem(
    getBookingDraftStorageKey(show.id),
    JSON.stringify({
      version: 1,
      showtimeId: show.id,
      selectedSeatIds: sevenIds,
      updatedAt: FIXED_IST_AFTERNOON.toISOString(),
    }),
  );
  const reviewTooMany = validateBookingDraftForReview(show.id, storage, FIXED_IST_AFTERNOON);
  assert.equal(reviewTooMany.valid, false);
  if (!reviewTooMany.valid) {
    assert.equal(reviewTooMany.reason, 'too-many-seats');
  }

  // Tampered prices / forged totals in storage are ignored in favor of trusted layout prices
  const twoValid = available.slice(0, 2);
  storage.setItem(
    getBookingDraftStorageKey(show.id),
    JSON.stringify({
      version: 1,
      showtimeId: show.id,
      selectedSeatIds: twoValid.map((s) => s.id),
      forgedTotal: 1,
      ticketSubtotalInr: 1,
      updatedAt: FIXED_IST_AFTERNOON.toISOString(),
      submissionToken: 'tok-recalc',
    }),
  );

  const recalc = validateBookingDraftForReview(show.id, storage, FIXED_IST_AFTERNOON);
  assert.equal(recalc.valid, true);
  if (recalc.valid) {
    const expectedSub = twoValid.reduce((sum, s) => sum + s.priceInr, 0);
    const expectedFee = 2 * DEMO_FEE_PER_TICKET_INR;
    assert.equal(recalc.totals.ticketSubtotalInr, expectedSub);
    assert.equal(recalc.totals.demoFeeInr, expectedFee);
    assert.equal(recalc.totals.totalInr, expectedSub + expectedFee);
  }
});

test('9, 10, 11, 14. Missing acknowledgment, persistence, duplicate prevention, and draft clearing', () => {
  const storage = createMemoryStorage();
  const { show, layout } = getBookableSampleShow(0);
  const picked = layout.rows.flatMap((r) => r.seats).filter(isSeatSelectable).slice(0, 2);
  const pickedIds = picked.map((s) => s.id);
  saveBookingDraft(show.id, pickedIds, layout, storage);

  const loaded = loadBookingDraft(show.id, layout, storage);
  assert.ok(loaded.submissionToken);

  // 9. Missing acknowledgment blocked, draft preserved
  const unack = createDemoBooking({
    showId: show.id,
    selectedSeatIds: pickedIds,
    acknowledged: false,
    submissionToken: loaded.submissionToken,
    storage,
    referenceNow: FIXED_IST_AFTERNOON,
  });
  assert.equal(unack.ok, false);
  if (!unack.ok) {
    assert.equal(unack.reason, 'missing-acknowledgment');
  }
  assert.equal(listDemoBookings(storage).records.length, 0);
  assert.deepEqual(loadBookingDraft(show.id, layout, storage).seatIds, pickedIds);

  // 10 & 14. Successful confirmation persists snapshot and clears draft AFTER write
  const created = createDemoBooking({
    showId: show.id,
    selectedSeatIds: pickedIds,
    acknowledged: true,
    submissionToken: loaded.submissionToken,
    storage,
    referenceNow: FIXED_IST_AFTERNOON,
  });
  assert.equal(created.ok, true);
  if (created.ok) {
    assert.equal(created.deduplicated, false);
    assert.equal(created.draftCleared, true);
    assert.equal(created.booking.status, 'demo-confirmed');
    assert.equal(created.booking.showtimeId, show.id);
    assert.deepEqual(created.booking.selectedSeatIds, pickedIds);
    assert.equal(loadBookingDraft(show.id, layout, storage).seatIds.length, 0);
  }

  // 11. Rapid repeat / duplicate submission with same token returns same bookingId without duplicating
  const duplicateAttempt = createDemoBooking({
    showId: show.id,
    selectedSeatIds: pickedIds,
    acknowledged: true,
    submissionToken: loaded.submissionToken,
    storage,
    referenceNow: FIXED_IST_AFTERNOON,
  });
  assert.equal(duplicateAttempt.ok, true);
  if (created.ok && duplicateAttempt.ok) {
    assert.equal(duplicateAttempt.deduplicated, true);
    assert.equal(duplicateAttempt.booking.bookingId, created.booking.bookingId);
  }
  assert.equal(listDemoBookings(storage).records.length, 1);
});

test('12 & 14. Storage write failure prevents confirmation and preserves draft', () => {
  const { show, layout } = getBookableSampleShow(0);
  const pickedIds = layout.rows
    .flatMap((r) => r.seats)
    .filter(isSeatSelectable)
    .slice(0, 2)
    .map((s) => s.id);

  const map = new Map<string, string>();
  const writeFailingStorage: StorageLike = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      if (k === DEMO_BOOKINGS_STORAGE_KEY) {
        throw new Error('QuotaExceededError');
      }
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };

  saveBookingDraft(show.id, pickedIds, layout, writeFailingStorage);
  const loaded = loadBookingDraft(show.id, layout, writeFailingStorage);

  const failed = createDemoBooking({
    showId: show.id,
    selectedSeatIds: pickedIds,
    acknowledged: true,
    submissionToken: loaded.submissionToken,
    storage: writeFailingStorage,
    referenceNow: FIXED_IST_AFTERNOON,
  });

  assert.equal(failed.ok, false);
  if (!failed.ok) {
    assert.equal(failed.reason, 'storage-write-failed');
  }
  assert.equal(listDemoBookings(writeFailingStorage).records.length, 0);
  // Draft MUST remain untouched when persistence fails
  assert.deepEqual(loadBookingDraft(show.id, layout, writeFailingStorage).seatIds, pickedIds);
});

test('13. Corrupted booking records are safely ignored on read', () => {
  const storage = createMemoryStorage();

  // Corrupted JSON
  storage.setItem(DEMO_BOOKINGS_STORAGE_KEY, '{corrupt');
  assert.deepEqual(listDemoBookings(storage).records, []);

  // Valid envelope containing one valid record and two tampered/malformed entries
  const { show, layout } = getBookableSampleShow(0);
  const picked = layout.rows.flatMap((r) => r.seats).filter(isSeatSelectable).slice(0, 1);
  saveBookingDraft(show.id, [picked[0].id], layout, storage);
  const created = createDemoBooking({
    showId: show.id,
    selectedSeatIds: [picked[0].id],
    acknowledged: true,
    storage,
    referenceNow: FIXED_IST_AFTERNOON,
  });
  assert.equal(created.ok, true);
  if (!created.ok) return;

  const tamperedPrice = { ...created.booking, bookingId: 'FS-TAMPER-1', totalInr: 1 };
  const brokenStatus = { ...created.booking, bookingId: 'FS-TAMPER-2', status: 'paid' };

  storage.setItem(
    DEMO_BOOKINGS_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      records: [tamperedPrice, created.booking, brokenStatus],
    }),
  );

  const list = listDemoBookings(storage);
  assert.equal(list.records.length, 1);
  assert.equal(list.records[0]?.bookingId, created.booking.bookingId);
  assert.equal(list.skippedCorruptedCount, 2);
});

test('15, 16, 17, 18, 19, 20. Confirmation lookup, mismatches, refresh, sorting, isolation, and Back nav', () => {
  const storage = createMemoryStorage();
  const sampleA = getBookableSampleShow(0);
  const sampleB = getBookableSampleShow(1);

  const seatsA = sampleA.layout.rows.flatMap((r) => r.seats).filter(isSeatSelectable).slice(0, 2);
  const seatsB = sampleB.layout.rows.flatMap((r) => r.seats).filter(isSeatSelectable).slice(0, 1);

  saveBookingDraft(sampleA.show.id, seatsA.map((s) => s.id), sampleA.layout, storage);
  saveBookingDraft(sampleB.show.id, seatsB.map((s) => s.id), sampleB.layout, storage);

  // Confirm booking A at earlier clock -> only draft A is cleared, draft B stays isolated
  const confA = createDemoBooking({
    showId: sampleA.show.id,
    selectedSeatIds: seatsA.map((s) => s.id),
    acknowledged: true,
    storage,
    referenceNow: FIXED_IST_AFTERNOON,
  });
  assert.equal(confA.ok, true);
  if (!confA.ok) return;

  assert.equal(loadBookingDraft(sampleA.show.id, sampleA.layout, storage).seatIds.length, 0);
  assert.deepEqual(
    loadBookingDraft(sampleB.show.id, sampleB.layout, storage).seatIds,
    [seatsB[0].id],
  );

  // Confirm booking B at later clock -> history sorted newest first ([B, A])
  const confB = createDemoBooking({
    showId: sampleB.show.id,
    selectedSeatIds: [seatsB[0].id],
    acknowledged: true,
    storage,
    referenceNow: FIXED_IST_LATER,
  });
  assert.equal(confB.ok, true);
  if (!confB.ok) return;

  const history = listDemoBookings(storage).records;
  assert.equal(history.length, 2);
  assert.equal(history[0]?.bookingId, confB.booking.bookingId);
  assert.equal(history[1]?.bookingId, confA.booking.bookingId);

  // 15. Unknown booking reference
  const unknown = resolveConfirmationRouteBooking(
    sampleA.show.id,
    'FS-DOES-NOT-EXIST',
    storage,
    FIXED_IST_LATER,
  );
  assert.equal(unknown.found, false);
  if (!unknown.found) {
    assert.equal(unknown.reason, 'not-found');
  }

  // 16. Mismatched showtime ID
  const mismatched = resolveConfirmationRouteBooking(
    sampleB.show.id,
    confA.booking.bookingId,
    storage,
    FIXED_IST_LATER,
  );
  assert.equal(mismatched.found, false);
  if (!mismatched.found) {
    assert.equal(mismatched.reason, 'showtime-mismatch');
  }

  // 17. Refresh confirmation reads cleanly without duplicating
  const refreshed = resolveConfirmationRouteBooking(
    sampleA.show.id,
    confA.booking.bookingId,
    storage,
    FIXED_IST_LATER,
  );
  assert.equal(refreshed.found, true);
  assert.equal(listDemoBookings(storage).records.length, 2);

  // 20. Simulating browser Back to Review after confirmation finds empty draft + already-confirmed lookup
  const backToReview = validateBookingDraftForReview(sampleA.show.id, storage, FIXED_IST_LATER);
  assert.equal(backToReview.valid, false);
  const existingLatest = findLatestBookingForShowtime(sampleA.show.id, storage);
  assert.equal(existingLatest?.bookingId, confA.booking.bookingId);
});
