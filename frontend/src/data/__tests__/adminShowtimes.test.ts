import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AdminShowtimeApiError,
  buildCreateShowtimePayload,
  buildLanguagePatchPayload,
  createAdminShowtimesClient,
  estimateEndTimeIst,
  intersectCompatibleFormats,
  istLocalInputToUtcIso,
  validateCreateShowtimeValues,
  type AdminShowtimeDto,
} from '../../lib/adminShowtimesClient.ts';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeShowtime(overrides: Partial<AdminShowtimeDto> = {}): AdminShowtimeDto {
  return {
    showtimeId: 'fs-last-matinee-grand-lumiere-20270103-1800-abc123',
    movieId: 'mov-1',
    movieSlug: 'last-matinee',
    movieTitle: 'Last Matinee',
    durationMinutes: 124,
    cinemaId: 'cin-1',
    cinemaSlug: 'grand-lumiere',
    cinemaName: 'Grand Lumiere',
    auditoriumCode: 'HALL-01',
    auditoriumName: 'Hall 01',
    format: '2D',
    language: 'English',
    startsAt: '2027-01-03T12:30:00Z',
    endsAt: '2027-01-03T14:34:00Z',
    screeningDateIst: '2027-01-03',
    screeningTimeIst: '18:00:00',
    timezone: 'Asia/Kolkata',
    basePriceInr: 300,
    availabilityStatus: 'AVAILABLE',
    totalSeats: 80,
    availableSeats: 80,
    heldSeats: 0,
    bookedSeats: 0,
    blockedSeats: 0,
    createdAt: '2026-12-20T09:00:00Z',
    updatedAt: '2026-12-20T09:00:00Z',
    ...overrides,
  };
}

function fakeCsrf() {
  let cleared = 0;
  return {
    get cleared() { return cleared; },
    ensureCsrfToken: async () => ({ token: 'csrf-64b', headerName: 'X-CSRF-TOKEN', parameterName: '_csrf' }),
    clearCsrfToken: () => { cleared += 1; },
  };
}

test('listShowtimes sends filters and pagination params and validates payload', async () => {
  const seen: string[] = [];
  const client = createAdminShowtimesClient({
    baseUrl: 'http://localhost:8080/',
    fetchFn: async (input, init = {}) => {
      seen.push(input);
      assert.equal(init.credentials, 'include');
      return jsonResponse(200, {
        showtimes: [makeShowtime()],
        page: 1,
        size: 20,
        totalElements: 21,
        totalPages: 2,
        hasNext: false,
        hasPrevious: true,
      });
    },
  });

  const res = await client.listShowtimes({
    page: 1,
    size: 20,
    movieId: 'mov-1',
    cinemaId: 'cin-1',
    auditoriumCode: 'HALL-01',
    date: '2027-01-03',
    timing: 'UPCOMING',
  });
  assert.equal(
    seen[0],
    'http://localhost:8080/api/v1/admin/showtimes?page=1&size=20&movieId=mov-1&cinemaId=cin-1&auditoriumCode=HALL-01&date=2027-01-03&timing=UPCOMING',
  );
  assert.equal(res.showtimes[0].totalSeats, 80);
});

test('createShowtime handles 409 schedule conflict, safe language PATCH, and CSRF clearing', async () => {
  const csrf = fakeCsrf();
  const conflictClient = createAdminShowtimesClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async (_input, init = {}) => {
      assert.equal(init.method, 'POST');
      return jsonResponse(409, { errorCode: 'SHOWTIME_SCHEDULE_CONFLICT', detail: 'Overlap.' });
    },
  });
  const payload = buildCreateShowtimePayload({
    movieId: 'mov-1',
    cinemaId: 'cin-1',
    auditoriumCode: 'HALL-01',
    format: '2D',
    language: 'English',
    dateIst: '2027-01-03',
    timeIst: '18:00',
    basePriceInr: '300',
  });
  assert.equal(payload.startsAt, '2027-01-03T12:30:00.000Z');

  await assert.rejects(
    () => conflictClient.createShowtime(payload, csrf),
    (err: unknown) => err instanceof AdminShowtimeApiError && err.code === 'SHOWTIME_SCHEDULE_CONFLICT',
  );

  const patchClient = createAdminShowtimesClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async (_input, init = {}) => {
      assert.equal(init.method, 'PATCH');
      assert.deepEqual(JSON.parse(String(init.body)), { language: 'English (Sub)' });
      return jsonResponse(200, makeShowtime({ language: 'English (Sub)' }));
    },
  });
  const updated = await patchClient.updateShowtimeLanguage('st-1', 'English (Sub)', csrf);
  assert.equal(updated.language, 'English (Sub)');

  const csrfClient = createAdminShowtimesClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async () => jsonResponse(403, { errorCode: 'CSRF_TOKEN_INVALID' }),
  });
  await assert.rejects(() => csrfClient.updateShowtimeLanguage('st-1', 'Hindi', csrf));
  assert.equal(csrf.cleared, 1);
});

test('scheduling helpers: format intersection, IST conversion, future & price validation', () => {
  assert.deepEqual(intersectCompatibleFormats(['70mm', 'IMAX', '2D'], ['2d', '35mm', '70MM']), ['70mm', '2D']);
  assert.equal(istLocalInputToUtcIso('2027-01-03', '18:00'), '2027-01-03T12:30:00.000Z');
  assert.ok(estimateEndTimeIst('2027-01-03T12:30:00Z', 120));

  const pastErrors = validateCreateShowtimeValues(
    {
      movieId: '',
      cinemaId: '',
      auditoriumCode: '',
      format: '',
      language: '',
      dateIst: '2026-01-01',
      timeIst: '10:00',
      basePriceInr: '0',
    },
    Date.parse('2026-12-20T00:00:00Z'),
  );
  assert.ok(pastErrors.movieId);
  assert.ok(pastErrors.cinemaId);
  assert.ok(pastErrors.auditoriumCode);
  assert.ok(pastErrors.format);
  assert.ok(pastErrors.language);
  assert.ok(pastErrors.startsAt);
  assert.ok(pastErrors.basePriceInr);

  assert.equal(buildLanguagePatchPayload('English', 'English'), null);
  assert.deepEqual(buildLanguagePatchPayload('English', 'Hindi'), { language: 'Hindi' });
});
