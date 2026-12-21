import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AdminCinemaApiError,
  buildCreateAuditoriumPayload,
  buildCreateCinemaPayload,
  buildUpdateCinemaPayload,
  cinemaDtoToFormValues,
  createAdminCinemasClient,
  emptyCinemaFormValues,
  parseAmenitiesInput,
  slugifyCinemaName,
  validateCinemaFormValues,
  validateCreateAuditoriumValues,
  type AdminAuditoriumDto,
  type AdminCinemaDto,
} from '../../lib/adminCinemasClient.ts';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeCinema(overrides: Partial<AdminCinemaDto> = {}): AdminCinemaDto {
  return {
    cinemaId: 'cin-123',
    slug: 'grand-lumiere',
    name: 'Grand Lumiere',
    area: 'Central',
    location: 'Heritage District',
    address: '10 Cinema Square',
    shortDescription: 'Art deco palace.',
    description: 'Restored single-screen heritage venue.',
    screenSummary: '2 screens',
    auditoriumInfo: 'Tiered seating',
    illustrationPath: '/cinemas/grand-lumiere.svg',
    illustrationAlt: 'Art deco entrance',
    timezone: 'Asia/Kolkata',
    shortCode: 'lum',
    amenities: ['Wheelchair Access', 'Espresso Bar'],
    auditoriumCount: 2,
    totalSeatCapacity: 120,
    upcomingScreenings: 8,
    createdAt: '2026-12-20T09:00:00Z',
    updatedAt: '2026-12-20T09:00:00Z',
    ...overrides,
  };
}

function makeAuditorium(overrides: Partial<AdminAuditoriumDto> = {}): AdminAuditoriumDto {
  return {
    cinemaId: 'cin-123',
    auditoriumId: 'HALL-01',
    code: 'HALL-01',
    name: 'Hall One',
    totalRows: 3,
    seatsPerRow: 5,
    aisleAfterSeat: 2,
    supportedFormats: ['2D', '35mm'],
    physicalSeatCount: 15,
    totalScreenings: 2,
    upcomingScreenings: 1,
    confirmedBookingCount: 0,
    createdAt: '2026-12-20T09:00:00Z',
    updatedAt: '2026-12-20T09:00:00Z',
    ...overrides,
  };
}

function fakeCsrf() {
  let cleared = 0;
  return {
    get cleared() {
      return cleared;
    },
    ensureCsrfToken: async () => ({
      token: 'csrf-63b',
      headerName: 'X-CSRF-TOKEN',
      parameterName: '_csrf',
    }),
    clearCsrfToken: () => {
      cleared += 1;
    },
  };
}

test('listCinemas sends search/pagination params and validates response', async () => {
  const seen: string[] = [];
  const client = createAdminCinemasClient({
    baseUrl: 'http://localhost:8080/',
    fetchFn: async (input, init = {}) => {
      seen.push(input);
      assert.equal(init.credentials, 'include');
      return jsonResponse(200, {
        cinemas: [makeCinema()],
        page: 1,
        size: 20,
        totalElements: 21,
        totalPages: 2,
        hasNext: false,
        hasPrevious: true,
      });
    },
  });

  const res = await client.listCinemas({ page: 1, size: 20, q: 'Grand' });
  assert.equal(seen[0], 'http://localhost:8080/api/v1/admin/cinemas?page=1&size=20&q=Grand');
  assert.equal(res.cinemas.length, 1);
  assert.equal(res.hasPrevious, true);
});

test('cinema create, duplicate slug/shortCode 409, immutable slug PATCH, and CSRF clearing', async () => {
  const csrf = fakeCsrf();
  const values = {
    ...emptyCinemaFormValues(),
    name: 'Aurora Cinema',
    slug: 'aurora-cinema',
    area: 'Indiranagar',
    location: '100ft Rd',
    address: '42 Lane',
    shortDescription: 'Independent venue.',
    description: 'Dual 4K laser and 35mm.',
    shortCode: 'AUR',
    amenitiesText: 'Wheelchair Access, Espresso Bar',
  };
  assert.deepEqual(validateCinemaFormValues(values, 'create'), {});
  const createPayload = buildCreateCinemaPayload(values);
  assert.equal(createPayload.shortCode, 'aur');
  assert.deepEqual(createPayload.amenities, ['Wheelchair Access', 'Espresso Bar']);

  const dupSlugClient = createAdminCinemasClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async () => jsonResponse(409, { errorCode: 'DUPLICATE_CINEMA_SLUG', detail: 'Slug exists.' }),
  });
  await assert.rejects(
    () => dupSlugClient.createCinema(createPayload, csrf),
    (err: unknown) => err instanceof AdminCinemaApiError && err.code === 'DUPLICATE_CINEMA_SLUG',
  );

  const dupShortClient = createAdminCinemasClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async () => jsonResponse(409, { errorCode: 'DUPLICATE_CINEMA_SHORT_CODE', detail: 'Code exists.' }),
  });
  await assert.rejects(
    () => dupShortClient.createCinema(createPayload, csrf),
    (err: unknown) => err instanceof AdminCinemaApiError && err.code === 'DUPLICATE_CINEMA_SHORT_CODE',
  );

  const csrfFailClient = createAdminCinemasClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async () => jsonResponse(403, { errorCode: 'CSRF_TOKEN_INVALID' }),
  });
  await assert.rejects(
    () => csrfFailClient.createCinema(createPayload, csrf),
    (err: unknown) => err instanceof AdminCinemaApiError && err.code === 'CSRF_TOKEN_INVALID',
  );
  assert.equal(csrf.cleared, 1);

  const initial = cinemaDtoToFormValues(makeCinema());
  const modified = { ...initial, slug: 'ignored-slug-change', name: 'Grand Lumiere (Restored)' };
  const patch = buildUpdateCinemaPayload(initial, modified);
  assert.equal('slug' in patch, false);
  assert.deepEqual(patch, { name: 'Grand Lumiere (Restored)' });
});

test('auditorium scoping, URL encoding, geometry validation, and format-in-use 409', async () => {
  const seen: string[] = [];
  const csrf = fakeCsrf();
  const client = createAdminCinemasClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async (input, init = {}) => {
      seen.push(input);
      if (init.method === 'PATCH') {
        return jsonResponse(409, { errorCode: 'AUDITORIUM_FORMAT_IN_USE', detail: 'Format in use.' });
      }
      if (input.endsWith('/auditoriums')) {
        return jsonResponse(200, { cinemaId: 'cin-123', auditoriums: [makeAuditorium()] });
      }
      return jsonResponse(200, makeAuditorium());
    },
  });

  const list = await client.listAuditoriums('cin-123');
  assert.equal(list.auditoriums[0].physicalSeatCount, 15);
  await client.getAuditorium('cin-123', 'HALL 01');
  assert.equal(
    seen[1],
    'http://localhost:8080/api/v1/admin/cinemas/cin-123/auditoriums/HALL%2001',
  );

  await assert.rejects(
    () => client.updateAuditorium('cin-123', 'HALL-01', { supportedFormats: ['2D'] }, csrf),
    (err: unknown) => err instanceof AdminCinemaApiError && err.code === 'AUDITORIUM_FORMAT_IN_USE',
  );

  const badGeom = validateCreateAuditoriumValues({
    code: 'bad code',
    name: '',
    totalRows: '30',
    seatsPerRow: '5',
    aisleAfterSeat: '5',
    supportedFormats: [],
  });
  assert.ok(badGeom.code);
  assert.ok(badGeom.name);
  assert.ok(badGeom.totalRows);
  assert.ok(badGeom.aisleAfterSeat);
  assert.ok(badGeom.supportedFormats);

  const validPayload = buildCreateAuditoriumPayload({
    code: 'hall-1',
    name: 'Hall 1',
    totalRows: '3',
    seatsPerRow: '5',
    aisleAfterSeat: '2',
    supportedFormats: ['2D'],
  });
  assert.deepEqual(validPayload, {
    code: 'HALL-1',
    name: 'Hall 1',
    totalRows: 3,
    seatsPerRow: 5,
    aisleAfterSeat: 2,
    supportedFormats: ['2D'],
  });
  assert.equal(slugifyCinemaName('Grand Lumiere!'), 'grand-lumiere');
  assert.deepEqual(parseAmenitiesInput('A, B | C'), ['A', 'B', 'C']);
});
