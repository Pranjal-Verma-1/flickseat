import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clearActiveHoldPointer,
  clearPendingHoldIdempotencyKey,
  getOrCreateHoldIdempotencyKey,
  loadActiveHoldPointer,
  saveActiveHoldPointer,
} from '../activeHoldStorage.ts';
import type { StorageLike } from '../bookingDraft.ts';
import { getDemoBookingById, DEMO_BOOKINGS_STORAGE_KEY, DEMO_BOOKING_RECORD_VERSION } from '../demoBookings.ts';
import { getSafeInternalRedirect } from '../../lib/authRedirect.ts';
import {
  CheckoutApiError,
  createCheckoutClient,
  isPersistentBookingId,
  type PersistentBookingDto,
  type SeatHoldDto,
} from '../../lib/checkoutClient.ts';
import {
  computeClockSkewMs,
  computeRemainingSeconds,
  formatCountdown,
} from '../../lib/holdCountdown.ts';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeHoldDto(overrides: Partial<SeatHoldDto> = {}): SeatHoldDto {
  return {
    holdId: 'hold-abc-123',
    showtimeId: 'fs-last-matinee-lumiere-20261220-1800',
    status: 'ACTIVE',
    createdAt: '2026-12-20T10:00:00Z',
    expiresAt: '2026-12-20T10:05:00Z',
    releasedAt: null,
    serverTime: '2026-12-20T10:00:00Z',
    remainingSeconds: 300,
    seatCount: 2,
    ticketSubtotalInr: 750,
    seats: [
      { seatId: 'seat-a1', seatCode: 'A1', category: 'CLASSIC', priceInr: 340 },
      { seatId: 'seat-d1', seatCode: 'D1', category: 'PREMIUM', priceInr: 410 },
    ],
    movieSlug: 'last-matinee',
    movieTitle: 'Last Matinee',
    cinemaSlug: 'grand-lumiere',
    cinemaName: 'Grand Lumiere',
    auditoriumName: 'Hall 01',
    screeningDateIst: '2026-12-20',
    screeningTimeIst: '18:00:00',
    showtimeStartsAt: '2026-12-20T12:30:00Z',
    format: 'FORMAT_70MM',
    language: 'English',
    bookingId: null,
    ...overrides,
  };
}

function makeBookingDto(overrides: Partial<PersistentBookingDto> = {}): PersistentBookingDto {
  return {
    bookingId: 'bkg-xyz-789',
    holdId: 'hold-abc-123',
    showtimeId: 'fs-last-matinee-lumiere-20261220-1800',
    status: 'CONFIRMED',
    checkoutMode: 'DEMO',
    paymentCaptured: false,
    demoNotice: 'Demo booking confirmation only — no real payment was captured.',
    confirmedAt: '2026-12-20T10:02:00Z',
    seatCount: 2,
    ticketSubtotalInr: 750,
    seats: [
      { seatId: 'seat-a1', seatCode: 'A1', category: 'CLASSIC', priceInr: 340 },
      { seatId: 'seat-d1', seatCode: 'D1', category: 'PREMIUM', priceInr: 410 },
    ],
    movieId: 'mov-last-matinee',
    movieSlug: 'last-matinee',
    movieTitle: 'Last Matinee',
    cinemaId: 'cin-lumiere',
    cinemaSlug: 'grand-lumiere',
    cinemaName: 'Grand Lumiere',
    auditoriumCode: 'HALL_01',
    auditoriumName: 'Hall 01',
    screeningDateIst: '2026-12-20',
    screeningTimeIst: '18:00:00',
    showtimeStartsAt: '2026-12-20T12:30:00Z',
    format: 'FORMAT_70MM',
    language: 'English',
    ...overrides,
  };
}

function makeCsrfProvider() {
  let cleared = 0;
  return {
    provider: {
      ensureCsrfToken: async () => ({
        token: 'csrf-tok-1',
        headerName: 'X-CSRF-TOKEN',
        parameterName: '_csrf',
      }),
      clearCsrfToken: () => {
        cleared += 1;
      },
    },
    getClearedCount: () => cleared,
  };
}

test('login redirect preserves internal booking and review return paths safely', () => {
  assert.equal(
    getSafeInternalRedirect('/booking/fs-last-matinee-lumiere-20261220-1800'),
    '/booking/fs-last-matinee-lumiere-20261220-1800',
  );
  assert.equal(
    getSafeInternalRedirect('/booking/fs-last-matinee-lumiere-20261220-1800/review'),
    '/booking/fs-last-matinee-lumiere-20261220-1800/review',
  );
  assert.equal(getSafeInternalRedirect('https://evil.example/steal'), '/');
});

test('hold countdown adjusts for backend serverTime clock skew and handles custom durations', () => {
  const clientNow = Date.parse('2026-12-20T10:00:10Z'); // client is 10s ahead of server
  const skew = computeClockSkewMs('2026-12-20T10:00:00Z', clientNow);
  assert.equal(skew, -10_000);

  // 90s hold capped before showtime start
  const remaining = computeRemainingSeconds('2026-12-20T10:01:30Z', skew, clientNow);
  assert.equal(remaining, 90);
  assert.equal(formatCountdown(remaining), '1:30');

  // Expired at exact boundary
  assert.equal(computeRemainingSeconds('2026-12-20T10:00:00Z', skew, clientNow), 0);
  assert.equal(formatCountdown(0), '0:00');
});

test('activeHoldStorage persists stable idempotency keys and recovers hold pointer cleanly after refresh', () => {
  const storage = createMemoryStorage();
  const showId = 'fs-test-show-1';

  const k1 = getOrCreateHoldIdempotencyKey(showId, ['seat-b2', 'seat-a1'], storage);
  const k2 = getOrCreateHoldIdempotencyKey(showId, ['seat-a1', 'seat-b2'], storage);
  assert.equal(k1, k2, 'Same canonical seat set must reuse stable hold idempotency key');

  const k3 = getOrCreateHoldIdempotencyKey(showId, ['seat-a1', 'seat-c3'], storage);
  assert.notEqual(k1, k3, 'Changed seat set must generate a new hold idempotency key');

  clearPendingHoldIdempotencyKey(showId, storage);

  assert.equal(
    saveActiveHoldPointer(
      {
        showtimeId: showId,
        holdId: 'hold-123',
        holdIdempotencyKey: k1,
        confirmIdempotencyKey: 'confirm-stable-1',
        seatIds: ['seat-a1', 'seat-b2'],
      },
      storage,
    ),
    true,
  );
  const loaded = loadActiveHoldPointer(showId, storage);
  assert.equal(loaded?.holdId, 'hold-123');
  assert.equal(loaded?.confirmIdempotencyKey, 'confirm-stable-1');

  // Corrupted entry clears cleanly without crashing
  storage.setItem(`flickseat:active-hold:v1:${showId}`, '{invalid-json');
  assert.equal(loadActiveHoldPointer(showId, storage), null);
  clearActiveHoldPointer(showId, storage);
});

test('checkoutClient creates holds with CSRF/Idempotency-Key, handles 200 replay, 409 conflicts, and clears CSRF on 403', async () => {
  const { provider, getClearedCount } = makeCsrfProvider();
  const seenRequests: Array<{ url: string; method: string; headers: Headers; credentials?: string }> = [];
  let responseQueue: Response[] = [
    jsonResponse(201, makeHoldDto()),
    jsonResponse(200, makeHoldDto()),
    jsonResponse(409, {
      errorCode: 'SEAT_UNAVAILABLE',
      detail: 'Seats unavailable.',
      conflictingSeats: [{ seatId: 'seat-a1', seatCode: 'A1', reason: 'HELD' }],
    }),
    jsonResponse(409, {
      errorCode: 'ACTIVE_HOLD_EXISTS',
      detail: 'Active hold exists.',
      existingHold: { holdId: 'hold-prev', showtimeId: 'fs-1', expiresAt: '2026-12-20T10:05:00Z' },
    }),
    jsonResponse(403, { errorCode: 'CSRF_TOKEN_INVALID', detail: 'CSRF expired.' }),
  ];

  const client = createCheckoutClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async (input, init) => {
      seenRequests.push({
        url: input,
        method: init?.method ?? 'GET',
        headers: new Headers(init?.headers),
        credentials: init?.credentials,
      });
      const next = responseQueue.shift();
      assert.ok(next, 'Unexpected fetch call');
      return next;
    },
  });

  const created = await client.createSeatHold('fs-1', ['seat-a1', 'seat-d1'], 'idem-1', provider);
  assert.equal(created.created, true);
  assert.equal(created.hold.ticketSubtotalInr, 750);
  assert.equal(seenRequests[0].credentials, 'include');
  assert.equal(seenRequests[0].headers.get('X-CSRF-TOKEN'), 'csrf-tok-1');
  assert.equal(seenRequests[0].headers.get('Idempotency-Key'), 'idem-1');

  const replayed = await client.createSeatHold('fs-1', ['seat-a1', 'seat-d1'], 'idem-1', provider);
  assert.equal(replayed.created, false);

  await assert.rejects(
    () => client.createSeatHold('fs-1', ['seat-a1'], 'idem-2', provider),
    (err: unknown) =>
      err instanceof CheckoutApiError &&
      err.code === 'SEAT_UNAVAILABLE' &&
      err.conflictingSeats?.[0].seatCode === 'A1',
  );

  await assert.rejects(
    () => client.createSeatHold('fs-1', ['seat-a2'], 'idem-3', provider),
    (err: unknown) =>
      err instanceof CheckoutApiError &&
      err.code === 'ACTIVE_HOLD_EXISTS' &&
      err.existingHold?.holdId === 'hold-prev',
  );

  await assert.rejects(
    () => client.createSeatHold('fs-1', ['seat-a2'], 'idem-4', provider),
    (err: unknown) => err instanceof CheckoutApiError && err.code === 'CSRF_TOKEN_INVALID',
  );
  assert.equal(getClearedCount(), 1);
});

test('checkoutClient handles explicit release, confirm idempotency, already-confirmed, and timeout recovery', async () => {
  const { provider } = makeCsrfProvider();
  let mode:
    | 'release-ok'
    | 'release-expired'
    | 'confirm-201'
    | 'confirm-200'
    | 'confirm-dup'
    | 'recover-confirmed'
    | 'recover-via-list'
    | 'recover-active'
    | 'owner-404' = 'release-ok';

  const client = createCheckoutClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async (input) => {
      if (mode === 'release-ok') return jsonResponse(200, makeHoldDto({ status: 'RELEASED', remainingSeconds: 0 }));
      if (mode === 'release-expired') return jsonResponse(409, { errorCode: 'HOLD_EXPIRED', detail: 'Expired.' });
      if (mode === 'confirm-201') return jsonResponse(201, makeBookingDto());
      if (mode === 'confirm-200') return jsonResponse(200, makeBookingDto());
      if (mode === 'confirm-dup') {
        return jsonResponse(409, {
          errorCode: 'HOLD_ALREADY_CONFIRMED',
          detail: 'Already confirmed.',
          bookingId: 'bkg-xyz-789',
        });
      }
      if (mode === 'recover-confirmed') {
        if (input.includes('/holds/')) {
          return jsonResponse(200, makeHoldDto({ status: 'CONFIRMED', bookingId: 'bkg-xyz-789' }));
        }
        return jsonResponse(200, makeBookingDto());
      }
      if (mode === 'recover-via-list') {
        if (input.includes('/holds/')) {
          return jsonResponse(200, makeHoldDto({ status: 'CONFIRMED', bookingId: null }));
        }
        return jsonResponse(200, {
          bookings: [makeBookingDto()],
          page: 0,
          size: 5,
          totalElements: 1,
          totalPages: 1,
          hasNext: false,
          hasPrevious: false,
        });
      }
      if (mode === 'recover-active') return jsonResponse(200, makeHoldDto({ status: 'ACTIVE' }));
      return jsonResponse(404, { errorCode: 'RESOURCE_NOT_FOUND', detail: 'Not found.' });
    },
  });

  const rel = await client.releaseSeatHold('hold-abc-123', provider);
  assert.equal(rel.status, 'RELEASED');

  mode = 'release-expired';
  await assert.rejects(
    () => client.releaseSeatHold('hold-abc-123', provider),
    (err: unknown) => err instanceof CheckoutApiError && err.code === 'HOLD_EXPIRED',
  );

  mode = 'confirm-201';
  const c1 = await client.confirmSeatHold('hold-abc-123', 'ck-1', provider, { acknowledgment: true });
  assert.equal(c1.created, true);
  assert.equal(c1.booking.checkoutMode, 'DEMO');
  assert.equal(c1.booking.paymentCaptured, false);

  mode = 'confirm-200';
  const c2 = await client.confirmSeatHold('hold-abc-123', 'ck-1', provider, { acknowledgment: true });
  assert.equal(c2.created, false);
  assert.equal(c2.booking.bookingId, c1.booking.bookingId);

  mode = 'confirm-dup';
  await assert.rejects(
    () => client.confirmSeatHold('hold-abc-123', 'ck-2', provider),
    (err: unknown) =>
      err instanceof CheckoutApiError &&
      err.code === 'HOLD_ALREADY_CONFIRMED' &&
      err.bookingId === 'bkg-xyz-789',
  );

  mode = 'recover-confirmed';
  const rec1 = await client.recoverBookingAfterTimeout('hold-abc-123');
  assert.equal(rec1.outcome, 'confirmed');
  if (rec1.outcome === 'confirmed') assert.equal(rec1.bookingId, 'bkg-xyz-789');

  mode = 'recover-via-list';
  const rec2 = await client.recoverBookingAfterTimeout('hold-abc-123');
  assert.equal(rec2.outcome, 'confirmed');
  if (rec2.outcome === 'confirmed') assert.equal(rec2.bookingId, 'bkg-xyz-789');

  mode = 'recover-active';
  const rec3 = await client.recoverBookingAfterTimeout('hold-abc-123');
  assert.equal(rec3.outcome, 'active');

  mode = 'owner-404';
  await assert.rejects(
    () => client.getBooking('bkg-other-user'),
    (err: unknown) => err instanceof CheckoutApiError && err.code === 'NOT_FOUND' && err.status === 404,
  );
});

test('isPersistentBookingId cleanly distinguishes backend bkg-* IDs from legacy sessionStorage demo tickets', () => {
  assert.equal(isPersistentBookingId('bkg-1234-5678'), true);
  assert.equal(isPersistentBookingId('FS-DEMO-ABC123'), false);
  assert.equal(isPersistentBookingId(''), false);

  const storage = createMemoryStorage();
  storage.setItem(
    DEMO_BOOKINGS_STORAGE_KEY,
    JSON.stringify({
      version: DEMO_BOOKING_RECORD_VERSION,
      records: [
        {
          version: DEMO_BOOKING_RECORD_VERSION,
          bookingId: 'FS-DEMO-LEGACY1',
          showtimeId: 'fs-last-matinee-lumiere-20261220-1800',
          movieId: 'mov-last-matinee',
          movieSlug: 'last-matinee',
          movieTitle: 'Last Matinee',
          posterUrl: '/posters/last-matinee.svg',
          cinemaId: 'cin-lumiere',
          cinemaSlug: 'grand-lumiere',
          cinemaName: 'Grand Lumiere',
          auditorium: 'Hall 01',
          dateKey: '2026-12-20',
          timeLabel: '6:00 PM',
          format: '70mm',
          language: 'English',
          selectedSeatIds: ['seat-a1'],
          seats: [{ id: 'seat-a1', label: 'A1', category: 'classic', priceInr: 340, isAccessible: false }],
          categoryBreakdown: [{ category: 'classic', label: 'Classic', count: 1, unitPriceInr: 340, subtotalInr: 340 }],
          ticketSubtotalInr: 340,
          demoFeeInr: 25,
          totalInr: 365,
          createdAt: '2026-12-19T12:00:00Z',
          status: 'demo-confirmed',
          draftSubmissionToken: 'tok-legacy-1',
        },
      ],
    }),
  );

  const legacy = getDemoBookingById('FS-DEMO-LEGACY1', storage);
  assert.equal(legacy.storageAvailable, true);
  assert.equal(legacy.booking?.bookingId, 'FS-DEMO-LEGACY1');
  assert.equal(legacy.booking?.status, 'demo-confirmed');
});
