import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AdminMovieApiError,
  buildCreateMoviePayload,
  buildUpdateMoviePayload,
  canMoveMovieToComingSoon,
  createAdminMoviesClient,
  emptyMovieFormValues,
  hasMovieFormChanges,
  movieDtoToFormValues,
  parseCastMembersInput,
  slugifyMovieTitle,
  validateMovieFormValues,
  type AdminMovieDto,
} from '../../lib/adminMoviesClient.ts';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeMovie(overrides: Partial<AdminMovieDto> = {}): AdminMovieDto {
  return {
    movieId: 'mov-1234',
    slug: 'midnight-reel',
    title: 'Midnight Reel',
    tagline: 'One last screening.',
    synopsis: 'A restoration projectionist fights to keep a single screen open.',
    expandedSynopsis: null,
    genre: 'Drama',
    durationMinutes: 118,
    language: 'English',
    ageRating: 'UA',
    director: 'Meera Nair',
    releaseWindow: 'December 2026',
    releaseLabel: 'Now Showing',
    releaseStatus: 'NOW_SHOWING',
    posterPath: '/posters/midnight-reel.svg',
    posterAlt: 'Midnight Reel poster',
    supportedFormats: ['70mm', '2D'],
    castMembers: ['Ananya Rao', 'Dev Kulkarni'],
    createdAt: '2026-12-20T09:00:00Z',
    updatedAt: '2026-12-20T09:00:00Z',
    totalScreenings: 4,
    upcomingScreenings: 2,
    confirmedBookingCount: 1,
    activeHoldCount: 0,
    ...overrides,
  };
}

function fakeCsrfProvider() {
  let cleared = 0;
  return {
    get clearedCount() {
      return cleared;
    },
    ensureCsrfToken: async () => ({
      token: 'csrf-admin-1',
      headerName: 'X-CSRF-TOKEN',
      parameterName: '_csrf',
    }),
    clearCsrfToken: () => {
      cleared += 1;
    },
  };
}

test('listMovies sends search, status, pagination params and validates payload', async () => {
  const seenUrls: string[] = [];
  const client = createAdminMoviesClient({
    baseUrl: 'http://localhost:8080/',
    fetchFn: async (input, init = {}) => {
      seenUrls.push(input);
      assert.equal(init.credentials, 'include');
      assert.equal(init.method, 'GET');
      return jsonResponse(200, {
        movies: [makeMovie()],
        page: 1,
        size: 20,
        totalElements: 21,
        totalPages: 2,
        hasNext: false,
        hasPrevious: true,
      });
    },
  });

  const res = await client.listMovies({ page: 1, size: 20, status: 'NOW_SHOWING', q: 'Midnight' });
  assert.equal(
    seenUrls[0],
    'http://localhost:8080/api/v1/admin/movies?page=1&size=20&status=NOW_SHOWING&q=Midnight',
  );
  assert.equal(res.movies.length, 1);
  assert.equal(res.totalElements, 21);
  assert.equal(res.hasPrevious, true);
  assert.equal(res.hasNext, false);
});

test('createMovie sends CSRF token, handles 201, 409 duplicate slug, and clears CSRF on 403', async () => {
  const csrf = fakeCsrfProvider();
  const createdClient = createAdminMoviesClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async (_input, init = {}) => {
      assert.equal(init.method, 'POST');
      assert.equal(init.credentials, 'include');
      const headers = new Headers(init.headers);
      assert.equal(headers.get('X-CSRF-TOKEN'), 'csrf-admin-1');
      return jsonResponse(201, makeMovie({ movieId: 'mov-new', slug: 'new-film', title: 'New Film' }));
    },
  });

  const values = {
    ...emptyMovieFormValues(),
    title: 'New Film',
    slug: 'new-film',
    synopsis: 'A fresh indie story.',
    genre: 'Indie',
    posterPath: '/posters/new-film.svg',
    supportedFormats: ['2D', '70mm'],
    castMembersText: 'Actor A, Actor B',
  };
  assert.deepEqual(validateMovieFormValues(values, 'create'), {});
  const payload = buildCreateMoviePayload(values);
  assert.deepEqual(payload.castMembers, ['Actor A', 'Actor B']);
  const created = await createdClient.createMovie(payload, csrf);
  assert.equal(created.movieId, 'mov-new');

  const dupClient = createAdminMoviesClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async () =>
      jsonResponse(409, {
        errorCode: 'DUPLICATE_MOVIE_SLUG',
        detail: "A movie with slug 'new-film' already exists.",
      }),
  });
  await assert.rejects(
    () => dupClient.createMovie(payload, csrf),
    (err: unknown) =>
      err instanceof AdminMovieApiError &&
      err.code === 'DUPLICATE_MOVIE_SLUG' &&
      err.status === 409,
  );

  const csrfFailClient = createAdminMoviesClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async () =>
      jsonResponse(403, { errorCode: 'CSRF_TOKEN_INVALID', detail: 'Invalid CSRF token.' }),
  });
  await assert.rejects(
    () => csrfFailClient.createMovie(payload, csrf),
    (err: unknown) => err instanceof AdminMovieApiError && err.code === 'CSRF_TOKEN_INVALID',
  );
  assert.equal(csrf.clearedCount, 1);
});

test('edit prefill, immutable slug omission on PATCH, and 409 status conflict', async () => {
  const movie = makeMovie();
  const initial = movieDtoToFormValues(movie);
  assert.equal(initial.slug, 'midnight-reel');
  assert.equal(hasMovieFormChanges(initial, initial), false);

  const modified = {
    ...initial,
    slug: 'attempt-rename-ignored',
    title: 'Midnight Reel (Restored)',
    durationMinutes: '124',
  };
  assert.equal(hasMovieFormChanges(initial, modified), true);
  const patch = buildUpdateMoviePayload(initial, modified);
  assert.equal('slug' in patch, false);
  assert.deepEqual(patch, { title: 'Midnight Reel (Restored)', durationMinutes: 124 });

  const guard = canMoveMovieToComingSoon(movie);
  assert.equal(guard.allowed, false);
  assert.match(guard.reason ?? '', /confirmed booking/);

  const csrf = fakeCsrfProvider();
  const conflictClient = createAdminMoviesClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async (_input, init = {}) => {
      assert.equal(init.method, 'PATCH');
      return jsonResponse(409, {
        errorCode: 'MOVIE_STATUS_CONFLICT',
        detail: 'Cannot change releaseStatus while active bookings exist.',
      });
    },
  });
  await assert.rejects(
    () => conflictClient.updateMovie(movie.movieId, { releaseStatus: 'COMING_SOON' }, csrf),
    (err: unknown) =>
      err instanceof AdminMovieApiError &&
      err.code === 'MOVIE_STATUS_CONFLICT' &&
      err.status === 409,
  );
});

test('form validation rejects bad slug, duration, poster scheme, and empty formats', () => {
  const invalid = {
    ...emptyMovieFormValues(),
    slug: 'Bad Slug!',
    title: '',
    synopsis: '',
    genre: '',
    durationMinutes: '0',
    posterPath: 'javascript:alert(1)',
    supportedFormats: [],
  };
  const errors = validateMovieFormValues(invalid, 'create');
  assert.ok(errors.slug);
  assert.ok(errors.title);
  assert.ok(errors.synopsis);
  assert.ok(errors.genre);
  assert.ok(errors.durationMinutes);
  assert.ok(errors.posterPath);
  assert.ok(errors.supportedFormats);

  assert.equal(slugifyMovieTitle('The Last Reel: 70mm!'), 'the-last-reel-70mm');
  assert.deepEqual(parseCastMembersInput('A, B | C\nD'), ['A', 'B', 'C', 'D']);
});
