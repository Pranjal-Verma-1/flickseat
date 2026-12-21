import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  CURATED_ORIGINAL_POSTERS,
  resolveMoviePosterUrl,
} from '../../lib/moviePosters.ts';
import { APPROVED_OMDB_CATALOG } from '../../../../backend/scripts/import_omdb_movies.mjs';

const SRC_ROOT = resolve(import.meta.dirname, '..', '..');
const PUBLIC_ROOT = resolve(SRC_ROOT, '..', 'public');

test('every approved movie slug resolves deterministically to an original 2:3 SVG file on disk', () => {
  const slugs = APPROVED_OMDB_CATALOG.map((item) => item.slug);
  assert.equal(slugs.length, 16);

  for (const movie of APPROVED_OMDB_CATALOG) {
    const resolved = resolveMoviePosterUrl(movie.slug, '');
    assert.equal(
      resolved,
      `/posters/original/${movie.slug}.svg`,
      `Missing deterministic poster path for ${movie.slug}`,
    );

    const diskPath = resolve(PUBLIC_ROOT, resolved.replace(/^\//, ''));
    assert.equal(existsSync(diskPath), true, `Expected SVG asset missing: ${diskPath}`);

    const svg = readFileSync(diskPath, 'utf8');
    assert.match(svg, /viewBox="0 0 600 900"/, `${movie.slug} SVG must be 2:3 portrait`);
    assert.match(svg, /<text[\s>]/, `${movie.slug} SVG must render typographic title text`);
  }

  assert.equal(Object.keys(CURATED_ORIGINAL_POSTERS).length, 16);
});

test('explicit approved poster URLs override fallback artwork and unknown slugs stay empty for MoviePoster fallback', () => {
  assert.equal(
    resolveMoviePosterUrl('dune-part-two', '/posters/approved/custom-dune.svg'),
    '/posters/approved/custom-dune.svg',
  );
  assert.equal(
    resolveMoviePosterUrl('  DUNE-PART-TWO  ', '   '),
    '/posters/original/dune-part-two.svg',
  );
  assert.equal(resolveMoviePosterUrl('unknown-indie-film', ''), '');
  assert.equal(resolveMoviePosterUrl('', null), '');
});

test('public movie components use MoviePoster instead of unguarded raw img tags (PUB-01)', () => {
  for (const relPath of [
    'components/home/NowShowingSection.tsx',
    'components/home/ComingSoonSection.tsx',
    'components/booking/BookingScreeningHeader.tsx',
    'components/cinema-detail/CinemaScreeningsSection.tsx',
  ]) {
    const src = readFileSync(resolve(SRC_ROOT, relPath), 'utf8');
    assert.doesNotMatch(src, /<img\b/, `${relPath} must use <MoviePoster /> rather than raw <img>`);
    assert.match(src, /<MoviePoster\b/, `${relPath} must render <MoviePoster />`);
  }
});

test('UI small fixes: MoviesPage seeds Coming Soon count, MyBookings prevents wrapping, HowItWorks avoids double title suffix', () => {
  const moviesSrc = readFileSync(resolve(SRC_ROOT, 'pages/MoviesPage.tsx'), 'utf8');
  const myBookingsSrc = readFileSync(resolve(SRC_ROOT, 'pages/MyBookingsPage.tsx'), 'utf8');
  const howItWorksSrc = readFileSync(resolve(SRC_ROOT, 'pages/HowItWorksPage.tsx'), 'utf8');

  assert.match(moviesSrc, /initialComingSoonCount/);
  assert.match(myBookingsSrc, /leftIcon=\{<LogIn[\s\S]*?>\}/);
  assert.match(howItWorksSrc, /usePageTitle\('How It Works'\)/);
});
