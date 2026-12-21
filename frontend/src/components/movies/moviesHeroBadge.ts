export interface MoviesHeroBadgeState {
  eyebrow: string;
  headline: string;
  subline: string;
}

export interface MoviesHeroBadgeInput {
  totalCount: number | null;
  isLoading: boolean;
  hasError: boolean;
}

/**
 * Computes the decorative MoviesHero ticket badge copy from live API state
 * so it never displays a stale or hardcoded catalog count.
 */
export function getMoviesHeroBadge({
  totalCount,
  isLoading,
  hasError,
}: MoviesHeroBadgeInput): MoviesHeroBadgeState {
  if (hasError && totalCount === null) {
    return {
      eyebrow: 'Demo Programme',
      headline: 'Catalog unavailable',
      subline: 'Retry to refresh count',
    };
  }

  if (isLoading && totalCount === null) {
    return {
      eyebrow: 'Demo Programme',
      headline: 'Loading programme',
      subline: 'Checking live catalog',
    };
  }

  if (totalCount === null) {
    return {
      eyebrow: 'Demo Programme',
      headline: 'Live Programme',
      subline: 'Live FlickSeat catalog',
    };
  }

  if (totalCount <= 0) {
    return {
      eyebrow: 'Demo Programme',
      headline: 'No Curated Reels',
      subline: 'No titles currently listed',
    };
  }

  return {
    eyebrow: 'Demo Programme',
    headline: totalCount === 1 ? '1 Curated Reel' : `${totalCount} Curated Reels`,
    subline: 'Live FlickSeat catalog',
  };
}
