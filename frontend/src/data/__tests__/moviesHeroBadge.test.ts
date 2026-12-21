import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getMoviesHeroBadge } from '../../components/movies/moviesHeroBadge.ts';

describe('getMoviesHeroBadge', () => {
  it('shows loading copy while fetching with no cached count', () => {
    const badge = getMoviesHeroBadge({
      totalCount: null,
      isLoading: true,
      hasError: false,
    });
    assert.equal(badge.eyebrow, 'Demo Programme');
    assert.equal(badge.headline, 'Loading programme');
    assert.equal(badge.subline, 'Checking live catalog');
  });

  it('shows unavailable copy on error with no cached count', () => {
    const badge = getMoviesHeroBadge({
      totalCount: null,
      isLoading: false,
      hasError: true,
    });
    assert.equal(badge.headline, 'Catalog unavailable');
    assert.equal(badge.subline, 'Retry to refresh count');
  });

  it('shows empty state copy when live catalog has zero movies', () => {
    const badge = getMoviesHeroBadge({
      totalCount: 0,
      isLoading: false,
      hasError: false,
    });
    assert.equal(badge.headline, 'No Curated Reels');
    assert.equal(badge.subline, 'No titles currently listed');
  });

  it('handles singular and plural live catalog counts accurately', () => {
    const singular = getMoviesHeroBadge({
      totalCount: 1,
      isLoading: false,
      hasError: false,
    });
    assert.equal(singular.headline, '1 Curated Reel');
    assert.equal(singular.subline, 'Live FlickSeat catalog');

    const plural = getMoviesHeroBadge({
      totalCount: 16,
      isLoading: false,
      hasError: false,
    });
    assert.equal(plural.headline, '16 Curated Reels');
    assert.equal(plural.subline, 'Live FlickSeat catalog');
    assert.notEqual(plural.headline, '9 Curated Reels');
  });

  it('preserves a loaded live count during refresh or transient error', () => {
    const refreshing = getMoviesHeroBadge({
      totalCount: 16,
      isLoading: true,
      hasError: false,
    });
    assert.equal(refreshing.headline, '16 Curated Reels');

    const errorAfterLoad = getMoviesHeroBadge({
      totalCount: 16,
      isLoading: false,
      hasError: true,
    });
    assert.equal(errorAfterLoad.headline, '16 Curated Reels');
  });

  it('does not fall back to a hardcoded count when null and idle', () => {
    const idleNull = getMoviesHeroBadge({
      totalCount: null,
      isLoading: false,
      hasError: false,
    });
    assert.equal(idleNull.headline, 'Live Programme');
    assert.doesNotMatch(idleNull.headline, /\b9\b/);
  });
});
