import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  COLD_START_NOTICE_COPY,
  DEFAULT_COLD_START_NOTICE_DELAY_MS,
  shouldShowColdStartNotice,
} from '../../lib/coldStartNotice.ts';
import { deriveTabCatalogFromFullList } from '../../lib/discoveryAdapters.ts';
import type { MovieCatalogResult, MovieSummary } from '../../types/discovery.ts';

const SRC_ROOT = resolve(import.meta.dirname, '..', '..');

function makeMovie(overrides: Partial<MovieSummary>): MovieSummary {
  return {
    id: 'mov-1',
    slug: 'film-one',
    title: 'Film One',
    tagline: '',
    synopsis: 'Synopsis',
    genre: 'Drama',
    durationMinutes: 120,
    language: 'English',
    ageRating: 'UA',
    posterUrl: '/posters/original/dune-part-two.svg',
    posterAlt: 'Poster',
    formats: ['2D'],
    releaseLabel: 'Now Showing',
    releaseStatus: 'now-showing',
    startingPriceInr: 220,
    bookableShowtimeCount: 2,
    firstBookableShowtimeId: 'fs-1',
    ...overrides,
  };
}

test('deriveTabCatalogFromFullList splits tabs and derives sorted unique facets cleanly', () => {
  const fullCatalog: MovieCatalogResult = {
    count: 3,
    sort: 'title-asc',
    genres: ['Action', 'Drama', 'Thriller'],
    languages: ['English', 'Hindi', 'Malayalam'],
    movies: [
      makeMovie({
        id: 'mov-1',
        slug: 'b-film',
        title: 'B Film',
        genre: 'Thriller',
        language: 'Hindi',
        releaseStatus: 'now-showing',
      }),
      makeMovie({
        id: 'mov-2',
        slug: 'a-film',
        title: 'A Film',
        genre: 'Drama',
        language: 'Malayalam',
        releaseStatus: 'now-showing',
      }),
      makeMovie({
        id: 'mov-3',
        slug: 'c-film',
        title: 'C Film',
        genre: 'Action',
        language: 'English',
        releaseStatus: 'coming-soon',
        bookableShowtimeCount: 0,
        firstBookableShowtimeId: null,
        startingPriceInr: null,
      }),
    ],
  };

  const nowShowing = deriveTabCatalogFromFullList(fullCatalog, 'now-showing');
  assert.equal(nowShowing.count, 2);
  assert.deepEqual(nowShowing.movies.map((m) => m.id), ['mov-1', 'mov-2']);
  assert.deepEqual(nowShowing.genres, ['Drama', 'Thriller']);
  assert.deepEqual(nowShowing.languages, ['Hindi', 'Malayalam']);

  const comingSoon = deriveTabCatalogFromFullList(fullCatalog, 'coming-soon');
  assert.equal(comingSoon.count, 1);
  assert.deepEqual(comingSoon.movies.map((m) => m.id), ['mov-3']);
  assert.deepEqual(comingSoon.genres, ['Action']);
  assert.deepEqual(comingSoon.languages, ['English']);
});

test('cold-start notice stays hidden on fast loads and shows non-alarmist copy after delay', () => {
  assert.ok(DEFAULT_COLD_START_NOTICE_DELAY_MS >= 3000);
  assert.equal(shouldShowColdStartNotice(true, false), false);
  assert.equal(shouldShowColdStartNotice(false, true), false);
  assert.equal(shouldShowColdStartNotice(false, false), false);
  assert.equal(shouldShowColdStartNotice(true, true), true);

  assert.doesNotMatch(COLD_START_NOTICE_COPY.heading, /\d+\s*(s|sec|second|min|minute)/i);
  assert.doesNotMatch(COLD_START_NOTICE_COPY.body, /\d+\s*(s|sec|second|min|minute)/i);
  assert.doesNotMatch(COLD_START_NOTICE_COPY.body, /\b(down|broken|crashed|failed)\b/i);
});

test('MovieCatalogCard heading hierarchy, DesignSystem prod exclusion, and vendor chunking are wired', () => {
  const cardSrc = readFileSync(resolve(SRC_ROOT, 'components/movies/MovieCatalogCard.tsx'), 'utf8');
  const relatedSrc = readFileSync(
    resolve(SRC_ROOT, 'components/movie-detail/RelatedMoviesSection.tsx'),
    'utf8',
  );
  const appSrc = readFileSync(resolve(SRC_ROOT, 'App.tsx'), 'utf8');
  const viteSrc = readFileSync(resolve(SRC_ROOT, '..', 'vite.config.ts'), 'utf8');
  const moviesPageSrc = readFileSync(resolve(SRC_ROOT, 'pages/MoviesPage.tsx'), 'utf8');

  assert.match(cardSrc, /headingLevel\?:\s*'h2'\s*\|\s*'h3'/);
  assert.match(relatedSrc, /headingLevel="h3"/);
  assert.match(appSrc, /const DesignSystemPage = import\.meta\.env\.DEV\s*\?\s*lazy\(/);
  assert.match(viteSrc, /manualChunks/);
  assert.match(viteSrc, /vendor-motion/);
  assert.match(viteSrc, /vendor-icons/);
  assert.match(moviesPageSrc, /useMemo\(\s*\(\)\s*=>\s*!needsFilteredFetch/);
  assert.match(moviesPageSrc, /prev\[activeTab\] === nextCount \? prev/);
});
