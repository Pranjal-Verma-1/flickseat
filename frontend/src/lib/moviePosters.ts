/**
 * Deterministic slug-to-poster mapping for FlickSeat's 16 curated original SVG artworks.
 * Explicitly approved poster URLs supplied by the backend always take precedence;
 * unknown movies without an explicit URL gracefully fall back to the MoviePoster component.
 */
export const CURATED_ORIGINAL_POSTERS = {
  '12th-fail': '/posters/original/12th-fail.svg',
  'across-the-spider-verse': '/posters/original/across-the-spider-verse.svg',
  'anatomy-of-a-fall': '/posters/original/anatomy-of-a-fall.svg',
  'dune-part-two': '/posters/original/dune-part-two.svg',
  'gangs-of-wasseypur': '/posters/original/gangs-of-wasseypur.svg',
  inception: '/posters/original/inception.svg',
  interstellar: '/posters/original/interstellar.svg',
  kantara: '/posters/original/kantara.svg',
  'laapataa-ladies': '/posters/original/laapataa-ladies.svg',
  'manjummel-boys': '/posters/original/manjummel-boys.svg',
  oppenheimer: '/posters/original/oppenheimer.svg',
  parasite: '/posters/original/parasite.svg',
  'past-lives': '/posters/original/past-lives.svg',
  rrr: '/posters/original/rrr.svg',
  tumbbad: '/posters/original/tumbbad.svg',
  vikram: '/posters/original/vikram.svg',
} as const;

export type CuratedPosterSlug = keyof typeof CURATED_ORIGINAL_POSTERS;

export function resolveMoviePosterUrl(
  slug?: string | null,
  explicitPosterUrl?: string | null,
): string {
  const trimmedExplicit = explicitPosterUrl?.trim() ?? '';
  if (trimmedExplicit.length > 0) {
    return trimmedExplicit;
  }

  const normalizedSlug = slug?.trim().toLowerCase() ?? '';
  if (!normalizedSlug) {
    return '';
  }

  return (
    (CURATED_ORIGINAL_POSTERS as Record<string, string | undefined>)[normalizedSlug] ?? ''
  );
}
