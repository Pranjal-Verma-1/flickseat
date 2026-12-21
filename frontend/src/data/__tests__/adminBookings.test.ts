import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADMIN_BOOKING_PAGE_SIZE,
  AdminBookingApiError,
  SUPPORTED_ADMIN_BOOKING_STATUSES,
  buildAdminBookingQuery,
  createAdminBookingsClient,
  formatAdminBookingDateTimeIst,
  formatAdminScreeningIst,
  formatPaymentCollectedLabel,
  validateAdminBookingDetail,
  validateAdminBookingList,
  type AdminBookingDetailDto,
  type AdminBookingSummaryDto,
} from '../../lib/adminBookingsClient.ts';
import { resolveAdminViewMode } from '../../lib/adminClient.ts';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeSummary(overrides: Partial<AdminBookingSummaryDto> = {}): AdminBookingSummaryDto {
  return {
    bookingId: 'bkg-11111111-2222-3333-4444-555555555555',
    createdAt: '2026-12-20T12:00:00Z',
    confirmedAt: '2026-12-20T12:00:00Z',
    status: 'CONFIRMED',
    checkoutMode: 'DEMO',
    paymentCollected: false,
    movieId: 'mov-1',
    movieSlug: 'last-matinee',
    movieTitle: 'Last Matinee',
    cinemaId: 'cin-1',
    cinemaSlug: 'grand-lumiere',
    cinemaName: 'Grand Lumiere',
    showtimeId: 'fs-last-matinee-grand-lumiere-20270103-1800-abc123',
    showtimeStartsAt: '2027-01-03T12:30:00Z',
    screeningDateIst: '2027-01-03',
    screeningTimeIst: '18:00:00',
    seatCount: 2,
    ticketSubtotalInr: 680,
    totalAmountInr: 680,
    currency: 'INR',
    ...overrides,
  };
}

function makeDetail(overrides: Partial<AdminBookingDetailDto> = {}): AdminBookingDetailDto {
  return {
    ...makeSummary(),
    demoNotice: 'Demo checkout. No payment collected.',
    auditoriumCode: 'HALL-01',
    auditoriumName: 'Hall 01',
    timezone: 'Asia/Kolkata',
    format: '2D',
    language: 'English',
    seats: [
      { seatId: 'seat-a1', seatCode: 'A1', category: 'CLASSIC', priceInr: 340 },
      { seatId: 'seat-a2', seatCode: 'A2', category: 'CLASSIC', priceInr: 340 },
    ],
    ...overrides,
  };
}

test('adminBookingsClient is strictly read-only and exposes only GET methods', () => {
  const client = createAdminBookingsClient({ baseUrl: 'http://localhost:8080' });
  assert.deepEqual(Object.keys(client).sort(), ['getBooking', 'listBookings']);
  assert.deepEqual([...SUPPORTED_ADMIN_BOOKING_STATUSES], ['CONFIRMED']);
});

test('buildAdminBookingQuery generates valid pagination and combined filters', () => {
  const qs = buildAdminBookingQuery({
    page: 2,
    size: 99, // clamped to max 50
    bookingId: ' bkg-abc ',
    movieId: 'mov-1',
    cinemaId: 'cin-1',
    showtimeId: 'fs-1',
    status: 'CONFIRMED',
    fromDate: '2026-12-01',
    toDate: '2026-12-31',
  });
  assert.equal(
    qs,
    'page=2&size=50&bookingId=bkg-abc&movieId=mov-1&cinemaId=cin-1&showtimeId=fs-1&status=CONFIRMED&fromDate=2026-12-01&toDate=2026-12-31',
  );

  assert.equal(buildAdminBookingQuery({ page: -3 }), `page=0&size=${ADMIN_BOOKING_PAGE_SIZE}`);
});

test('validators strip unexpected PII and internal database IDs and preserve seat order & totals', () => {
  const dirtySummary = {
    ...makeSummary(),
    id: 42,
    userId: 'usr-secret',
    email: 'hidden@example.com',
    phone: '+91-9999999999',
    passwordHash: '$2a$10$secret',
    sessionId: 'sess-secret',
    csrfToken: 'csrf-secret',
  };
  const list = validateAdminBookingList({
    bookings: [dirtySummary],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
    hasNext: false,
    hasPrevious: false,
  });
  assert.equal(list.bookings.length, 1);
  const s = list.bookings[0] as unknown as Record<string, unknown>;
  for (const forbidden of ['id', 'userId', 'email', 'phone', 'passwordHash', 'sessionId', 'csrfToken']) {
    assert.equal(forbidden in s, false, `forbidden field ${forbidden} leaked into summary`);
  }
  assert.equal(list.bookings[0].ticketSubtotalInr, list.bookings[0].totalAmountInr);

  const dirtyDetail = {
    ...makeDetail(),
    id: 99,
    email: 'customer@example.com',
    demoFeeInr: 50,
  };
  const detail = validateAdminBookingDetail(dirtyDetail);
  const d = detail as unknown as Record<string, unknown>;
  assert.equal('id' in d, false);
  assert.equal('email' in d, false);
  assert.equal('demoFeeInr' in d, false);
  assert.deepEqual(
    detail.seats.map((seat) => seat.seatCode),
    ['A1', 'A2'],
  );
  assert.equal(detail.totalAmountInr, 680);
  assert.equal(detail.ticketSubtotalInr, 680);
});

test('IST formatting and DEMO payment labels work deterministically', () => {
  const formatted = formatAdminBookingDateTimeIst('2026-12-20T12:00:00Z');
  assert.match(formatted, /5:30\s*pm\s*IST/i);
  assert.equal(
    formatAdminScreeningIst('2027-01-03', '18:00:00', '2027-01-03T12:30:00Z'),
    '2027-01-03 · 18:00 IST',
  );
  assert.equal(formatPaymentCollectedLabel(false), 'No (DEMO checkout)');
  assert.equal(formatPaymentCollectedLabel(true), 'Yes');
});

test('listBookings and getBooking use credentials: include, no CSRF header, and handle 400/401/403/404', async () => {
  let lastInit: RequestInit | undefined;
  let lastUrl = '';
  const okClient = createAdminBookingsClient({
    baseUrl: 'http://localhost:8080/',
    fetchFn: async (input, init = {}) => {
      lastUrl = input;
      lastInit = init;
      if (input.includes('/bookings/')) {
        return jsonResponse(200, makeDetail());
      }
      return jsonResponse(200, {
        bookings: [makeSummary()],
        page: 0,
        size: 20,
        totalElements: 1,
        totalPages: 1,
        hasNext: false,
        hasPrevious: false,
      });
    },
  });

  const controller = new AbortController();
  const listRes = await okClient.listBookings({ page: 0, size: 20, status: 'CONFIRMED' }, controller.signal);
  assert.equal(listRes.totalElements, 1);
  assert.equal(lastUrl, 'http://localhost:8080/api/v1/admin/bookings?page=0&size=20&status=CONFIRMED');
  assert.equal(lastInit?.method, 'GET');
  assert.equal(lastInit?.credentials, 'include');
  assert.equal(lastInit?.signal, controller.signal);
  assert.equal((lastInit?.headers as Record<string, string>)['X-CSRF-TOKEN'], undefined);

  const detailRes = await okClient.getBooking('bkg-11111111-2222-3333-4444-555555555555');
  assert.equal(detailRes.auditoriumCode, 'HALL-01');

  for (const [status, expectedCode] of [
    [400, 'VALIDATION_FAILED'],
    [401, 'AUTHENTICATION_REQUIRED'],
    [403, 'ACCESS_DENIED'],
    [404, 'NOT_FOUND'],
  ] as const) {
    const errClient = createAdminBookingsClient({
      baseUrl: 'http://localhost:8080',
      fetchFn: async () => jsonResponse(status, { detail: `err-${status}` }),
    });
    await assert.rejects(
      () => errClient.getBooking('missing'),
      (err: unknown) =>
        err instanceof AdminBookingApiError && err.status === status && err.code === expectedCode,
    );
  }
});

test('role gating allows ADMIN, denies CUSTOMER, and redirects guest', () => {
  assert.equal(
    resolveAdminViewMode('signed-in', { id: '1', email: 'a@example.com', role: 'ADMIN' }),
    'admin',
  );
  assert.equal(
    resolveAdminViewMode('signed-in', { id: '2', email: 'c@example.com', role: 'CUSTOMER' }),
    'forbidden',
  );
  assert.equal(resolveAdminViewMode('signed-out', null), 'guest');
});
