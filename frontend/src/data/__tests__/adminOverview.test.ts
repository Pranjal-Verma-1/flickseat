import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AdminApiError,
  canShowAdminNav,
  createAdminClient,
  formatAdminInr,
  isOverviewEmpty,
  resolveAdminViewMode,
  validateAdminOverview,
  type AdminOverviewDto,
} from '../../lib/adminClient.ts';
import { getSafeInternalRedirect } from '../../lib/authRedirect.ts';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeOverview(overrides: Partial<AdminOverviewDto> = {}): AdminOverviewDto {
  return {
    totalMovies: 9,
    nowShowingMovies: 6,
    comingSoonMovies: 3,
    totalCinemas: 3,
    totalAuditoriums: 6,
    upcomingScreenings: 18,
    totalConfirmedDemoBookings: 4,
    totalBookedSeats: 9,
    totalDemoTicketSubtotalInr: 2940,
    currency: 'INR',
    checkoutMode: 'DEMO',
    paymentCollected: false,
    revenueDisclaimer: 'DEMO ticket subtotals only — no real payments have been collected.',
    generatedAt: '2026-12-20T09:00:00Z',
    timezone: 'Asia/Kolkata',
    ...overrides,
  };
}

test('adminClient.getOverview sends credentials and validates aggregate payload', async () => {
  const client = createAdminClient({
    baseUrl: 'http://localhost:8080/',
    fetchFn: async (input, init = {}) => {
      assert.equal(input, 'http://localhost:8080/api/v1/admin/overview');
      assert.equal(init.method, 'GET');
      assert.equal(init.credentials, 'include');
      return jsonResponse(200, makeOverview());
    },
  });

  const data = await client.getOverview();
  assert.equal(data.totalMovies, 9);
  assert.equal(data.totalDemoTicketSubtotalInr, 2940);
  assert.equal(data.paymentCollected, false);
  assert.equal(data.checkoutMode, 'DEMO');
  assert.equal(isOverviewEmpty(data), false);
});

test('adminClient.getOverview maps 401, 403, 500, network errors, and invalid payloads', async () => {
  const makeErrClient = (status: number, body: unknown) =>
    createAdminClient({
      baseUrl: 'http://localhost:8080',
      fetchFn: async () => jsonResponse(status, body),
    });

  await assert.rejects(
    () => makeErrClient(401, { errorCode: 'AUTHENTICATION_REQUIRED', detail: 'Login required.' }).getOverview(),
    (err: unknown) => err instanceof AdminApiError && err.code === 'AUTHENTICATION_REQUIRED' && err.status === 401,
  );
  await assert.rejects(
    () => makeErrClient(403, { errorCode: 'ACCESS_DENIED', detail: 'Forbidden.' }).getOverview(),
    (err: unknown) => err instanceof AdminApiError && err.code === 'ACCESS_DENIED' && err.status === 403,
  );
  await assert.rejects(
    () => makeErrClient(500, { detail: 'Server failed.' }).getOverview(),
    (err: unknown) => err instanceof AdminApiError && err.code === 'SERVER_ERROR' && err.status === 500,
  );
  await assert.rejects(
    () =>
      createAdminClient({
        baseUrl: 'http://localhost:8080',
        fetchFn: async () => {
          throw new TypeError('offline');
        },
      }).getOverview(),
    (err: unknown) => err instanceof AdminApiError && err.code === 'NETWORK_ERROR',
  );
  assert.throws(
    () => validateAdminOverview({ totalMovies: -1 }),
    (err: unknown) => err instanceof AdminApiError && err.code === 'INVALID_RESPONSE',
  );
});

test('admin navigation visibility and route view mode enforce role boundaries', () => {
  const customer = { id: 'u1', email: 'c@example.com', role: 'CUSTOMER' as const, createdAt: '2026-12-20T00:00:00Z' };
  const admin = { id: 'u2', email: 'a@example.com', role: 'ADMIN' as const, createdAt: '2026-12-20T00:00:00Z' };

  assert.equal(canShowAdminNav('loading', null), false);
  assert.equal(canShowAdminNav('signed-out', null), false);
  assert.equal(canShowAdminNav('signed-in', customer), false);
  assert.equal(canShowAdminNav('signed-in', admin), true);

  assert.equal(resolveAdminViewMode('loading', null), 'loading');
  assert.equal(resolveAdminViewMode('error', null), 'session-error');
  assert.equal(resolveAdminViewMode('signed-out', null), 'guest');
  assert.equal(resolveAdminViewMode('signed-in', customer), 'forbidden');
  assert.equal(resolveAdminViewMode('signed-in', admin), 'admin');
  assert.equal(getSafeInternalRedirect('/admin'), '/admin');
});

test('isOverviewEmpty detects empty DB and formatAdminInr formats integer INR', () => {
  assert.equal(
    isOverviewEmpty(
      makeOverview({
        totalMovies: 0,
        nowShowingMovies: 0,
        comingSoonMovies: 0,
        totalCinemas: 0,
        totalAuditoriums: 0,
        upcomingScreenings: 0,
        totalConfirmedDemoBookings: 0,
        totalBookedSeats: 0,
        totalDemoTicketSubtotalInr: 0,
      }),
    ),
    true,
  );
  assert.equal(formatAdminInr(0), '₹0');
  assert.equal(formatAdminInr(2940), '₹2,940');
});
