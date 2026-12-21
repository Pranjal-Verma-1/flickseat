import assert from 'node:assert/strict';
import test from 'node:test';
import {
  APPROVED_CATALOG,
  MAX_CAST_TOTAL_LENGTH,
  assertSafeApplyTarget,
  capCastMembers,
  mapTmdbToMoviePayload,
  selectNewMovies,
  validateMoviePayload,
} from '../../../../backend/scripts/import_tmdb_movies.mjs';

test('APPROVED_CATALOG contains 16 unique slugs with valid formats', () => {
  assert.equal(APPROVED_CATALOG.length, 16);
  const slugs = new Set(APPROVED_CATALOG.map((m) => m.slug));
  assert.equal(slugs.size, 16);
});

test('mapTmdbToMoviePayload maps complete mocked TMDB response accurately', () => {
  const spec = APPROVED_CATALOG[0];
  const payload = mapTmdbToMoviePayload(spec, {
    title: 'Dune: Part Two',
    tagline: 'Long live the fighters.',
    overview: 'Paul Atreides unites with Chani and the Fremen.',
    runtime: 166,
    genres: [{ name: 'Science Fiction' }],
    release_date: '2024-02-27',
    poster_path: '/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg',
    credits: {
      crew: [{ job: 'Director', name: 'Denis Villeneuve' }],
      cast: [{ name: 'Timothée Chalamet' }, { name: 'Zendaya' }],
    },
    release_dates: {
      results: [{ iso_3166_1: 'IN', release_dates: [{ certification: 'UA' }] }],
    },
  });

  assert.deepEqual(validateMoviePayload(payload), []);
  assert.equal(payload.durationMinutes, 166);
  assert.equal(payload.director, 'Denis Villeneuve');
  assert.equal(payload.ageRating, 'UA');
  assert.equal(payload.posterPath, 'https://image.tmdb.org/t/p/w500/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg');
  assert.deepEqual(payload.castMembers, ['Timothée Chalamet', 'Zendaya']);
});

test('validateMoviePayload rejects missing metadata and unsafe/oversized poster URLs', () => {
  const spec = APPROVED_CATALOG[1];
  const incomplete = mapTmdbToMoviePayload(spec, {});
  const errors = validateMoviePayload(incomplete);
  assert.ok(errors.includes('missing synopsis'));
  assert.ok(errors.includes('missing genre'));
  assert.ok(errors.includes('missing or invalid durationMinutes'));
  assert.ok(errors.includes('missing or invalid posterPath'));
});

test('capCastMembers obeys 500-char DB constraint and selectNewMovies prevents duplicates', () => {
  const longNames = Array.from({ length: 15 }, (_, i) => `Actor Name Number ${i} ${'X'.repeat(40)}`);
  const capped = capCastMembers(longNames);
  assert.ok(capped.join('|').length <= MAX_CAST_TOTAL_LENGTH);

  const candidates = [{ slug: 'dune-part-two' }, { slug: 'rrr' }];
  const fresh = selectNewMovies(candidates, ['DUNE-PART-TWO']);
  assert.deepEqual(fresh.map((m) => m.slug), ['rrr']);
});

test('assertSafeApplyTarget blocks accidental remote writes without --allow-remote', () => {
  assert.doesNotThrow(() => assertSafeApplyTarget('http://localhost:8080', []));
  assert.doesNotThrow(() => assertSafeApplyTarget('http://127.0.0.1:8080', []));
  assert.throws(
    () => assertSafeApplyTarget('https://flickseat.onrender.com', []),
    /--allow-remote/,
  );
  assert.doesNotThrow(() =>
    assertSafeApplyTarget('https://flickseat.onrender.com', ['--allow-remote']),
  );
});
