import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APPROVED_OMDB_CATALOG,
  MAX_CAST_TOTAL_LENGTH,
  assertSafeApplyTarget,
  capCastMembers,
  mapOmdbToMoviePayload,
  normalizeSessionCookie,
  parseRuntimeMinutes,
  runAdminPreflight,
  selectNewMovies,
  validateOmdbPayload,
} from '../../../../backend/scripts/import_omdb_movies.mjs';

test('APPROVED_OMDB_CATALOG has 16 unique slugs and valid IMDb IDs', () => {
  assert.equal(APPROVED_OMDB_CATALOG.length, 16);
  assert.equal(new Set(APPROVED_OMDB_CATALOG.map((m) => m.slug)).size, 16);
  assert.equal(new Set(APPROVED_OMDB_CATALOG.map((m) => m.imdbId)).size, 16);
  for (const m of APPROVED_OMDB_CATALOG) {
    assert.match(m.imdbId, /^tt\d{7,8}$/);
  }
});

test('mapOmdbToMoviePayload parses complete mocked OMDb response cleanly', () => {
  const spec = APPROVED_OMDB_CATALOG[0];
  const payload = mapOmdbToMoviePayload(spec, {
    Response: 'True',
    Title: 'Dune: Part Two',
    Year: '2024',
    Rated: 'PG-13',
    Released: '01 Mar 2024',
    Runtime: '166 min',
    Genre: 'Action, Adventure, Drama',
    Director: 'Denis Villeneuve',
    Actors: 'Timothée Chalamet, Zendaya, Rebecca Ferguson',
    Plot: 'Paul Atreides unites with Chani and the Fremen.',
    Language: 'English',
    Poster: 'https://m.media-amazon.com/images/M/example.jpg',
  });

  assert.deepEqual(validateOmdbPayload(payload), []);
  assert.equal(payload.posterPath, null);
  assert.equal(payload.durationMinutes, 166);
  assert.equal(payload.genre, 'Action');
  assert.equal(payload.ageRating, 'PG-13');
  assert.equal(payload.director, 'Denis Villeneuve');
  assert.deepEqual(payload.castMembers, ['Timothée Chalamet', 'Zendaya', 'Rebecca Ferguson']);
});

test('preserves Laapataa Ladies display title, allows null poster, rejects invalid fields', () => {
  const laapataaSpec = APPROVED_OMDB_CATALOG.find((m) => m.slug === 'laapataa-ladies');
  assert.ok(laapataaSpec);
  const laapataa = mapOmdbToMoviePayload(laapataaSpec, {
    Response: 'True',
    Title: 'Lost Ladies',
    Runtime: '122 min',
    Genre: 'Comedy, Drama',
    Plot: 'Two brides accidentally swap places on a train.',
    Poster: 'https://m.media-amazon.com/images/M/should-not-import.jpg',
  });
  assert.equal(laapataa.title, 'Laapataa Ladies');
  assert.equal(laapataa.posterPath, null);
  assert.deepEqual(validateOmdbPayload(laapataa), []);

  assert.equal(parseRuntimeMinutes('N/A'), null);
  assert.equal(parseRuntimeMinutes('124 min'), 124);

  const incomplete = mapOmdbToMoviePayload(APPROVED_OMDB_CATALOG[1], {
    Response: 'True',
    Title: 'Oppenheimer',
    Runtime: 'N/A',
    Genre: 'N/A',
    Plot: 'N/A',
    Poster: 'N/A',
  });
  const errors = validateOmdbPayload(incomplete);
  assert.ok(errors.includes('missing synopsis'));
  assert.ok(errors.includes('missing genre'));
  assert.ok(errors.includes('missing or invalid durationMinutes'));
  assert.equal(errors.includes('invalid posterPath'), false);

  assert.throws(() => mapOmdbToMoviePayload(APPROVED_OMDB_CATALOG[1], { Response: 'False', Error: 'Movie not found!' }));

  const longNames = Array.from({ length: 15 }, (_, i) => `Actor ${i} ${'Y'.repeat(40)}`);
  assert.ok(capCastMembers(longNames).join('|').length <= MAX_CAST_TOTAL_LENGTH);
  assert.deepEqual(selectNewMovies([{ slug: 'rrr' }, { slug: 'kantara' }], ['RRR']).map((m) => m.slug), ['kantara']);

  assert.doesNotThrow(() => assertSafeApplyTarget('http://localhost:8080', []));
  assert.throws(() => assertSafeApplyTarget('https://flickseat.onrender.com', []), /--allow-remote/);
  assert.doesNotThrow(() => assertSafeApplyTarget('https://flickseat.onrender.com', ['--allow-remote']));
});

test('runAdminPreflight catches 401, CUSTOMER role, session mismatch, and accepts bound ADMIN session', async () => {
  assert.equal(normalizeSessionCookie('abc123'), 'FLICKSEAT_SESSION=abc123');
  assert.equal(normalizeSessionCookie('"FLICKSEAT_SESSION=abc123"'), 'FLICKSEAT_SESSION=abc123');

  // 401 expired/invalid cookie
  await assert.rejects(
    () =>
      runAdminPreflight('https://flickseat.onrender.com', 'FLICKSEAT_SESSION=expired', async () =>
        new Response(JSON.stringify({ errorCode: 'AUTHENTICATION_REQUIRED' }), { status: 401 }),
      ),
    /HTTP 401/,
  );

  // 200 CUSTOMER role denied
  await assert.rejects(
    () =>
      runAdminPreflight('https://flickseat.onrender.com', 'FLICKSEAT_SESSION=cust1', async () =>
        new Response(JSON.stringify({ role: 'CUSTOMER' }), { status: 200 }),
      ),
    /ADMIN is required/,
  );

  // /csrf returned different session cookie -> stops before POST
  await assert.rejects(
    () =>
      runAdminPreflight('https://flickseat.onrender.com', 'FLICKSEAT_SESSION=admin1', async (url) => {
        if (String(url).includes('/auth/me')) {
          return new Response(JSON.stringify({ role: 'ADMIN' }), { status: 200 });
        }
        return new Response(JSON.stringify({ token: 't1', headerName: 'X-CSRF-TOKEN' }), {
          status: 200,
          headers: { 'set-cookie': 'FLICKSEAT_SESSION=other; Path=/; Secure; HttpOnly' },
        });
      }),
    /different session cookie/,
  );

  // Valid bound ADMIN session passes
  const ok = await runAdminPreflight('https://flickseat.onrender.com', 'FLICKSEAT_SESSION=admin1', async (url) => {
    if (String(url).includes('/auth/me')) {
      return new Response(JSON.stringify({ role: 'ADMIN' }), { status: 200 });
    }
    return new Response(JSON.stringify({ token: 'csrf-ok', headerName: 'X-CSRF-TOKEN' }), { status: 200 });
  });
  assert.equal(ok.role, 'ADMIN');
  assert.equal(ok.csrfHeaderName, 'X-CSRF-TOKEN');
});
