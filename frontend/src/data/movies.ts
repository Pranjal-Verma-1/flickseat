export type ReleaseStatus = 'now-showing' | 'coming-soon';
export type ScreeningFormat = '70mm' | '35mm' | 'IMAX' | '2D';

export interface MovieListing {
  id: string;
  slug: string;
  title: string;
  synopsis: string;
  expandedSynopsis: string;
  genre: string;
  durationMinutes: number;
  language: string;
  ageRating: string;
  posterUrl: string;
  posterAlt: string;
  tagline: string;
  director: string;
  cast: readonly string[];
  releaseWindow: string;
  formats: readonly ScreeningFormat[];
  sampleShowId: string;
  releaseLabel: string;
  releaseStatus: ReleaseStatus;
  isDemo: true;
}

export interface FAQItem {
  id: string;
  question: string;
  answer: string;
}

/**
 * Local typed movie catalog for Phase 2, 3.1, and 3.2 UI demonstration.
 * Designed to be replaced cleanly by backend REST endpoints in future phases.
 * All titles, posters, synopses, credits, and schedules are fictional demo data.
 */
export const NOW_SHOWING_MOVIES: readonly MovieListing[] = [
  {
    id: 'mov-last-matinee',
    slug: 'last-matinee',
    title: 'Last Matinee',
    synopsis:
      'On the closing weekend of a historic 70mm repertory theater, a projectionist discovers an unlabeled reel tucked inside the booth.',
    expandedSynopsis:
      'On the closing weekend of a historic 70mm repertory theater, veteran projectionist Arthur Reyes discovers an unlabeled metal canister tucked behind the rewind bench. As regulars gather for one final Sunday bill, threading that forgotten print forces the theater staff and audience to confront the memories spliced into the building itself.',
    genre: 'Drama',
    durationMinutes: 124,
    language: 'English',
    ageRating: 'PG-13',
    posterUrl: '/posters/last-matinee.svg',
    posterAlt:
      'Last Matinee original geometric poster featuring a yellow projector beam and lavender cinema circle on ink black',
    tagline: '70mm Archive Edition',
    director: 'Nadia Vance',
    cast: ['Julian Mercer', 'Meera Nair', 'Tomasz Kowalski'],
    releaseWindow: 'Now Playing · Demo Programme',
    formats: ['70mm', '2D'],
    sampleShowId: 'show-101',
    releaseLabel: 'Now Showing · Demo',
    releaseStatus: 'now-showing',
    isDemo: true,
  },
  {
    id: 'mov-night-train-09',
    slug: 'night-train-09',
    title: 'Night Train 09',
    synopsis:
      'Two insomnia-bound passengers share a dining car table between Paris and Lyon, piecing together a letter neither remembers writing.',
    expandedSynopsis:
      'Two insomnia-bound passengers share a brass-lamped dining car table on the 00:40 sleeper between Paris and Lyon. When a folded envelope slips from an unclaimed coat, every station stop peels back another clue in a quiet mystery spanning two decades.',
    genre: 'Romance / Mystery',
    durationMinutes: 112,
    language: 'French & English',
    ageRating: 'PG-13',
    posterUrl: '/posters/night-train-09.svg',
    posterAlt:
      'Night Train 09 minimalist poster with concentric ink black, lavender, and yellow railway clock circles on warm paper',
    tagline: 'Two strangers before dawn',
    director: 'Claire Moreau',
    cast: ['Camille Laurent', 'Rohan Kapoor', 'Henri Delacroix'],
    releaseWindow: 'Now Playing · Demo Programme',
    formats: ['35mm', '2D'],
    sampleShowId: 'show-204',
    releaseLabel: 'Now Showing · Demo',
    releaseStatus: 'now-showing',
    isDemo: true,
  },
  {
    id: 'mov-paper-harbor',
    slug: 'paper-harbor',
    title: 'Paper Harbor',
    synopsis:
      'An animated coastal fable about an island cartographer whose folded paper boats begin returning with messages from across the tide.',
    expandedSynopsis:
      'Hand-drawn in ink and warm gouache, Paper Harbor follows young island cartographer Sora as folded paper boats launched from her lighthouse begin washing back ashore—each carrying sketched coordinates to islands that vanish before sunrise.',
    genre: 'Animation',
    durationMinutes: 98,
    language: 'Japanese (Subtitled)',
    ageRating: 'PG',
    posterUrl: '/posters/paper-harbor.svg',
    posterAlt:
      'Paper Harbor editorial poster showing layered lime green and cinema yellow coastal waves under a crescent moon on lavender',
    tagline: 'Festival Selection',
    director: 'Kenji Takahashi',
    cast: ['Aoi Sato', 'Haruto Mori', 'Yuki Nishimura'],
    releaseWindow: 'Now Playing · Demo Programme',
    formats: ['IMAX', '2D'],
    sampleShowId: 'show-308',
    releaseLabel: 'Now Showing · Demo',
    releaseStatus: 'now-showing',
    isDemo: true,
  },
  {
    id: 'mov-sunday-encore',
    slug: 'sunday-encore',
    title: 'Sunday Encore',
    synopsis:
      'When a neighborhood stage comedy loses its lead actor ten minutes before curtain, the ticket usher steps into the spotlight.',
    expandedSynopsis:
      'With a packed matinee house humming behind the velvet curtain and the star stuck across town in parade traffic, bashful lobby usher Leo Alvarez is handed a tuxedo and a cue card—turning one chaotic Sunday afternoon into an accidental triumph.',
    genre: 'Comedy',
    durationMinutes: 104,
    language: 'English',
    ageRating: 'PG',
    posterUrl: '/posters/sunday-encore.svg',
    posterAlt:
      'Sunday Encore cinema yellow poster featuring a bold black stage curtain arch and lime green film gate emblem',
    tagline: 'One impossible opening night',
    director: 'Devon Brooks',
    cast: ['Mateo Silva', 'Priya Rao', 'Hannah Lindqvist'],
    releaseWindow: 'Now Playing · Demo Programme',
    formats: ['2D'],
    sampleShowId: 'show-412',
    releaseLabel: 'Now Showing · Demo',
    releaseStatus: 'now-showing',
    isDemo: true,
  },
] as const;

export const COMING_SOON_MOVIES: readonly MovieListing[] = [
  {
    id: 'mov-glass-echoes',
    slug: 'glass-echoes',
    title: 'Glass Echoes',
    synopsis:
      'Across three dress rehearsals in an empty conservatory, a sound designer realizes someone has been editing the archival tape overnight.',
    expandedSynopsis:
      'Hired to catalog decades of magnetic reel recordings inside a vaulted glass conservatory, sound designer Elena Park notices splice marks appearing overnight on tapes nobody else has clearance to touch.',
    genre: 'Thriller',
    durationMinutes: 118,
    language: 'English',
    ageRating: 'PG-13',
    posterUrl: '/posters/glass-echoes.svg',
    posterAlt:
      'Glass Echoes lime green poster with a cream and lavender geometric prism inside an ink black frame',
    tagline: 'Three rehearsals, one missing reel',
    director: 'Soren Lind',
    cast: ['Nina Patel', 'David Okafor', 'Maren Solberg'],
    releaseWindow: 'Upcoming Programme · Demo Slate',
    formats: ['IMAX', '2D'],
    sampleShowId: 'show-501',
    releaseLabel: 'Coming Soon · Demo',
    releaseStatus: 'coming-soon',
    isDemo: true,
  },
  {
    id: 'mov-velvet-projection',
    slug: 'velvet-projection',
    title: 'Velvet Projection',
    synopsis:
      'An intimate documentary portrait of the mechanical craft, carbon-arc lamps, and quiet rituals inside independent projection booths.',
    expandedSynopsis:
      'Shot across twelve neighborhood single-screen halls, Velvet Projection steps behind the tiny glass booth window to celebrate the reel-changers, splicers, and guardians of celluloid exhibition.',
    genre: 'Documentary',
    durationMinutes: 92,
    language: 'English',
    ageRating: 'G',
    posterUrl: '/posters/velvet-projection.svg',
    posterAlt:
      'Velvet Projection ink black poster depicting an abstract 35mm film reel in cream and cinema yellow',
    tagline: 'Inside historic projection booths',
    director: 'Ananya Deshmukh',
    cast: ['Featuring archival projectionists'],
    releaseWindow: 'Upcoming Slate · Demo Window',
    formats: ['35mm', '2D'],
    sampleShowId: 'show-502',
    releaseLabel: 'Upcoming Slate · Demo',
    releaseStatus: 'coming-soon',
    isDemo: true,
  },
  {
    id: 'mov-citrus-boulevard',
    slug: 'citrus-boulevard',
    title: 'Citrus Boulevard',
    synopsis:
      'Over one sun-drenched August in Lisbon, an architecture student records voice memos for a sister who never boarded the flight.',
    expandedSynopsis:
      'Wandering tramlines, tiled stairways, and afternoon cinemas in Lisbon, Beatriz traces the neighborhood sketches her sister mailed ahead—turning missed arrivals into a luminous portrait of patience.',
    genre: 'Drama',
    durationMinutes: 109,
    language: 'Portuguese (Subtitled)',
    ageRating: 'PG-13',
    posterUrl: '/posters/citrus-boulevard.svg',
    posterAlt:
      'Citrus Boulevard warm beige and yellow poster with overlapping ink black and lime green sun circles',
    tagline: 'Summer letters from Lisbon',
    director: 'Tiago Ferreira',
    cast: ['Inês Almeida', 'Lucas Costa', 'Sofia Duarte'],
    releaseWindow: 'Upcoming Slate · Demo Window',
    formats: ['2D'],
    sampleShowId: 'show-503',
    releaseLabel: 'Upcoming Slate · Demo',
    releaseStatus: 'coming-soon',
    isDemo: true,
  },
  {
    id: 'mov-northern-reel',
    slug: 'northern-reel',
    title: 'Northern Reel',
    synopsis:
      'Armed with a wind-up 35mm camera and three canisters of film, two siblings drive north along the winter fjords before the snow melts.',
    expandedSynopsis:
      'With only twelve minutes of 35mm stock left in their late grandfather’s camera, estranged siblings Astrid and Mikkel trace a coastal highway north toward the Arctic ferry.',
    genre: 'Adventure',
    durationMinutes: 128,
    language: 'Norwegian (Subtitled)',
    ageRating: 'PG',
    posterUrl: '/posters/northern-reel.svg',
    posterAlt:
      'Northern Reel poster combining a lavender border, black sky block, and bright cinema yellow mountain triangle',
    tagline: 'A winter road trip in 35mm',
    director: 'Henrik Solheim',
    cast: ['Ingrid Bakke', 'Jonas Eide', 'Freja Holm'],
    releaseWindow: 'Festival Preview · Demo Slate',
    formats: ['70mm', '2D'],
    sampleShowId: 'show-504',
    releaseLabel: 'Festival Preview · Demo',
    releaseStatus: 'coming-soon',
    isDemo: true,
  },
  {
    id: 'mov-after-the-curtain',
    slug: 'after-the-curtain',
    title: 'After the Curtain',
    synopsis:
      'A bustling ensemble drama tracing the final twenty-four hours of a family-run repertory house as regulars gather for one last double bill.',
    expandedSynopsis:
      'From the morning pastry delivery in the ticket lobby to the midnight applause after the second feature, After the Curtain weaves together ushers, film students, and lifelong regulars over one unforgettable closing day.',
    genre: 'Ensemble Drama',
    durationMinutes: 116,
    language: 'English',
    ageRating: 'PG-13',
    posterUrl: '/posters/after-the-curtain.svg',
    posterAlt:
      'After the Curtain poster featuring split stage doors in ink black and lavender behind a glowing yellow spotlight',
    tagline: 'Backstage at a repertory cinema',
    director: 'Maya Lin-Kerr',
    cast: ['Elena Rostova', 'Samir Verma', 'Arthur Pendelton'],
    releaseWindow: 'Upcoming Programme · Demo Slate',
    formats: ['35mm', '2D'],
    sampleShowId: 'show-505',
    releaseLabel: 'Coming Soon · Demo',
    releaseStatus: 'coming-soon',
    isDemo: true,
  },
] as const;

export const ALL_MOVIES: readonly MovieListing[] = [
  ...NOW_SHOWING_MOVIES,
  ...COMING_SOON_MOVIES,
] as const;

export const ALL_GENRES: readonly string[] = Array.from(
  new Set(ALL_MOVIES.map((movie) => movie.genre)),
).sort((a, b) => a.localeCompare(b));

export const ALL_LANGUAGES: readonly string[] = Array.from(
  new Set(ALL_MOVIES.map((movie) => movie.language)),
).sort((a, b) => a.localeCompare(b));

export function getMovieBySlug(slug: string | undefined): MovieListing | undefined {
  if (!slug) return undefined;
  return ALL_MOVIES.find((movie) => movie.slug === slug);
}

/**
 * Deterministic selection of related movies excluding the current title.
 * Prioritizes shared genre or release status.
 */
export function getRelatedMovies(current: MovieListing, count = 4): MovieListing[] {
  return ALL_MOVIES.filter((candidate) => candidate.id !== current.id)
    .map((candidate, index) => {
      let score = 0;
      if (candidate.genre === current.genre) score += 4;
      if (candidate.genre.includes('Drama') && current.genre.includes('Drama')) score += 2;
      if (candidate.releaseStatus === current.releaseStatus) score += 2;
      return { candidate, score, index };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, count)
    .map((entry) => entry.candidate);
}

export const FAQ_ITEMS: readonly FAQItem[] = [
  {
    id: 'faq-reserve',
    question: 'How do I reserve a movie ticket?',
    answer:
      'In the full release, you will choose a film from Now Showing, pick your preferred cinema and showtime, select seats on the auditorium map, and confirm your pass. In this Phase 2 preview, you can test the interactive seat preview on this page and explore scaffolded booking routes.',
  },
  {
    id: 'faq-seat',
    question: 'Can I choose my own seat?',
    answer:
      'Yes. Choosing your exact seat from a visual room map is central to FlickSeat. Try the interactive 5-row seat preview right below the hero to toggle up to four seats locally—live auditorium inventory and seat locking will connect to our Spring Boot backend in a later phase.',
  },
  {
    id: 'faq-digital',
    question: 'Will I receive a digital ticket?',
    answer:
      'Planned functionality includes a digital ticket stub stored under My Bookings with clear hall, row, seat, and door-entry details. No real digital tickets or QR codes are issued during this frontend showcase phase.',
  },
  {
    id: 'faq-cancel',
    question: 'Can I cancel a reservation?',
    answer:
      'Reservation cancellation rules and self-service refunds from My Bookings are planned for the backend integration phase. Because no real bookings are stored yet in Phase 2, the seat preview resets locally at any time with one click.',
  },
  {
    id: 'faq-payments',
    question: 'Which payment methods will be supported?',
    answer:
      'Major cards and standard digital wallets are planned once the backend checkout service is integrated. No payment processing, card forms, or real transactions exist in this Phase 2 milestone.',
  },
] as const;
