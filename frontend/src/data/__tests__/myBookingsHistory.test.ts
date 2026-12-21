import assert from 'node:assert/strict';
import test from 'node:test';
import { getSafeInternalRedirect } from '../../lib/authRedirect.ts';
import {
  classifyScreeningTiming,
  filterLegacyDemoRecords,
  formatBookingConfirmedAtIst,
  formatSeatCategoryLabel,
  mergeBookingsById,
  sortBookingsNewestFirst,
} from '../../lib/bookingHistory.ts';
import {
  CheckoutApiError,
  createCheckoutClient,
  type PersistentBookingDto,
} from '../../lib/checkoutClient.ts';
import type { DemoBookingRecord } from '../demoBookings.ts';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeBooking(overrides: Partial<PersistentBookingDto> = {}): PersistentBookingDto {
  return {
    bookingId: 'bkg-1001',
    holdId: 'hold-1001',
    showtimeId: 'fs-last-matinee-lumiere-20261220-1615',
    status: 'CONFIRMED',
    checkoutMode: 'DEMO',
    paymentCaptured: false,
    demoNotice: 'Demo booking confirmation only — no real payment was captured.',
    confirmedAt: '2026-12-20T10:00:00Z',
    seatCount: 2,
    ticketSubtotalInr: 680,
    seats: [
      { seatId: 'seat-a1', seatCode: 'A1', category: 'CLASSIC', priceInr: 340 },
      { seatId: 'seat-a2', seatCode: 'A2', category: 'CLASSIC', priceInr: 340 },
    ],
    movieId: 'mov-1',
    movieSlug: 'the-last-matinee',
    movieTitle: 'The Last Matinee',
    cinemaId: 'cin-1',
    cinemaSlug: 'grand-lumiere',
    cinemaName: 'Grand Lumiere',
    auditoriumCode: 'AUDI-1',
    auditoriumName: 'Screen 1 — Lumiere Hall',
    screeningDateIst: '2026-12-21',
    screeningTimeIst: '16:15',
    showtimeStartsAt: '2026-12-21T10:45:00Z',
    format: '2D',
    language: 'English',
    ...overrides,
  };
}

function makeLegacyRecord(overrides: Partial<DemoBookingRecord> = {}): DemoBookingRecord {
  return {
    version: 1,
    bookingId: 'FS-DEMO-9001',
    showtimeId: 'fs-last-matinee-lumiere-20261220-1615',
    movieId: 'mov-1',
    movieSlug: 'the-last-matinee',
    movieTitle: 'The Last Matinee',
    posterUrl: '/posters/the-last-matinee.svg',
    cinemaId: 'cin-1',
    cinemaSlug: 'grand-lumiere',
    cinemaName: 'Grand Lumiere',
    auditorium: 'Screen 1',
    dateKey: '2026-12-21',
    timeLabel: '16:15',
    format: '2D',
    language: 'English',
    selectedSeatIds: ['A1'],
    seats: [{ id: 'A1', label: 'A1', category: 'classic', priceInr: 340, isAccessible: false }],
    categoryBreakdown: [],
    ticketSubtotalInr: 340,
    demoFeeInr: 0,
    totalInr: 340,
    createdAt: '2026-12-20T09:00:00Z',
    status: 'demo-confirmed',
    draftSubmissionToken: 'tok-1',
    ...overrides,
  };
}

test('listBookings sends credentials, pagination params, clamps size, and validates items', async () => {
  const seenUrls: string[] = [];
  const client = createCheckoutClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async (input, init = {}) => {
      seenUrls.push(input);
      assert.equal(init.credentials, 'include');
      assert.equal(init.method, 'GET');
      return jsonResponse(200, {
        bookings: [makeBooking({ bookingId: 'bkg-2002', confirmedAt: '2026-12-20T12:00:00Z' })],
        page: 1,
        size: 50,
        totalElements: 51,
        totalPages: 2,
        hasNext: false,
        hasPrevious: true,
      });
    },
  });

  const result = await client.listBookings({ page: 1, size: 999 });
  assert.equal(seenUrls[0], 'http://localhost:8080/api/v1/bookings?page=1&size=50');
  assert.equal(result.bookings.length, 1);
  assert.equal(result.bookings[0].checkoutMode, 'DEMO');
  assert.equal(result.bookings[0].paymentCaptured, false);
  assert.equal(result.hasPrevious, true);
  assert.equal(result.hasNext, false);
});

test('listBookings surfaces 401 session expiration, 500 server error, and malformed payloads', async () => {
  const unauthorizedClient = createCheckoutClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async () =>
      jsonResponse(401, {
        status: 401,
        errorCode: 'AUTHENTICATION_REQUIRED',
        detail: 'Sign in required.',
      }),
  });
  await assert.rejects(
    () => unauthorizedClient.listBookings({ page: 0, size: 10 }),
    (err: unknown) => err instanceof CheckoutApiError && err.code === 'AUTHENTICATION_REQUIRED',
  );

  const serverErrorClient = createCheckoutClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async () =>
      jsonResponse(500, { status: 500, detail: 'Database unavailable.' }),
  });
  await assert.rejects(
    () => serverErrorClient.listBookings({ page: 0, size: 10 }),
    (err: unknown) => err instanceof CheckoutApiError && err.code === 'SERVER_ERROR',
  );

  const invalidPayloadClient = createCheckoutClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async () => jsonResponse(200, { items: [] }),
  });
  await assert.rejects(
    () => invalidPayloadClient.listBookings({ page: 0, size: 10 }),
    (err: unknown) => err instanceof CheckoutApiError && err.code === 'INVALID_RESPONSE',
  );
});

test('mergeBookingsById deduplicates across pages and maintains newest-first ordering', () => {
  const oldest = makeBooking({ bookingId: 'bkg-1', confirmedAt: '2026-12-20T08:00:00Z' });
  const middleA = makeBooking({ bookingId: 'bkg-2', confirmedAt: '2026-12-20T10:00:00Z' });
  const middleB = makeBooking({ bookingId: 'bkg-3', confirmedAt: '2026-12-20T10:00:00Z' });
  const newest = makeBooking({ bookingId: 'bkg-4', confirmedAt: '2026-12-20T12:00:00Z' });

  const merged = mergeBookingsById([middleA, oldest], [newest, middleB, middleA]);
  assert.deepEqual(
    merged.map((b) => b.bookingId),
    ['bkg-4', 'bkg-3', 'bkg-2', 'bkg-1'],
  );

  const sorted = sortBookingsNewestFirst([oldest, newest, middleA]);
  assert.deepEqual(
    sorted.map((b) => b.bookingId),
    ['bkg-4', 'bkg-2', 'bkg-1'],
  );
});

test('classifyScreeningTiming distinguishes upcoming and past screenings safely', () => {
  const nowMs = Date.parse('2026-12-20T12:00:00Z');
  assert.equal(classifyScreeningTiming('2026-12-20T12:00:01Z', nowMs), 'upcoming');
  assert.equal(classifyScreeningTiming('2026-12-20T12:00:00Z', nowMs), 'past');
  assert.equal(classifyScreeningTiming('2026-12-19T12:00:00Z', nowMs), 'past');
  assert.equal(classifyScreeningTiming('not-a-date', nowMs), 'past');
});

test('filterLegacyDemoRecords excludes persistent bkg-* records and removes duplicates', () => {
  const filtered = filterLegacyDemoRecords([
    makeLegacyRecord({ bookingId: 'FS-DEMO-1' }),
    makeLegacyRecord({ bookingId: 'bkg-should-not-appear' }),
    makeLegacyRecord({ bookingId: 'FS-DEMO-1' }),
    makeLegacyRecord({ bookingId: 'FS-DEMO-2' }),
  ]);
  assert.deepEqual(
    filtered.map((r) => r.bookingId),
    ['FS-DEMO-1', 'FS-DEMO-2'],
  );
});

test('formatting helpers and safe return path for /my-bookings', () => {
  assert.equal(formatSeatCategoryLabel('CLASSIC'), 'Classic');
  assert.equal(formatSeatCategoryLabel('PREMIUM'), 'Premium');
  assert.equal(formatSeatCategoryLabel('ROYAL'), 'Royal');
  const ist = formatBookingConfirmedAtIst('2026-12-20T10:30:00Z');
  assert.match(ist, /2026/);
  assert.equal(getSafeInternalRedirect('/my-bookings'), '/my-bookings');
  assert.equal(getSafeInternalRedirect('https://evil.example/my-bookings'), '/');
});
