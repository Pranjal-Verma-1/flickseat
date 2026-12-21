import type { ScreeningFormat } from './movies.ts';

export interface DemoCinema {
  id: string;
  shortCode: string;
  slug: string;
  name: string;
  area: string;
  location: string;
  address: string;
  shortDescription: string;
  description: string;
  screenSummary: string;
  supportedFormats: readonly ScreeningFormat[];
  auditoriumInfo: string;
  amenities: readonly string[];
  illustrationUrl: string;
  illustrationAlt: string;
  isDemo: true;
}

/**
 * Canonical fictional cinema venues shared across Movie Details, Cinema Discovery,
 * and Cinema Details pages.
 */
export const DEMO_CINEMAS: readonly DemoCinema[] = [
  {
    id: 'cin-lumiere',
    shortCode: 'lumiere',
    slug: 'grand-lumiere',
    name: 'Grand Lumiere',
    area: 'Indiranagar',
    location: '100 Feet Road, Indiranagar',
    address: '100 Feet Road, Indiranagar, Bengaluru (Demo Address)',
    shortDescription:
      'An Art Deco repertory palace dedicated to 70mm prints, unhurried intermissions, and warm architectural acoustics.',
    description:
      'Built around a vaulted Art Deco lobby and twin repertory auditoriums, Grand Lumiere pairs restored dual-projector 70mm exhibition with steep, unobstructed sightlines and an espresso bar that opens thirty minutes before every reel.',
    screenSummary: '70mm & 2D Repertory Halls',
    supportedFormats: ['70mm', '2D'],
    auditoriumInfo: '2 Repertory Halls (240 & 140 seats) · Dual 70mm changeover projection',
    amenities: ['70mm Celluloid', 'Acoustic Curtains', 'Café Lobby', 'Step-Free Access'],
    illustrationUrl: '/cinemas/grand-lumiere.svg',
    illustrationAlt:
      'Grand Lumiere Art Deco cinema entrance illustration featuring yellow and charcoal stepped arches',
    isDemo: true,
  },
  {
    id: 'cin-metro',
    shortCode: 'metro',
    slug: 'metro-picture-house',
    name: 'Metro Picture House',
    area: 'Church Street',
    location: 'Church Street, Central',
    address: 'Church Street, Central Bengaluru (Demo Address)',
    shortDescription:
      'A multi-format central screening house uniting wide-format IMAX Laser rooms with archival 35mm and 70mm capability.',
    description:
      'Occupying a geometric modernist corner on Church Street, Metro Picture House houses both a curved large-format auditorium and an intimate celluloid room, anchored by an independent film bookshop in the ground-floor arcade.',
    screenSummary: 'IMAX Laser & Celluloid Screens',
    supportedFormats: ['IMAX', '70mm', '35mm', '2D'],
    auditoriumInfo: '2 Screening Rooms (320 & 180 seats) · Curved IMAX Laser + 35mm/70mm booth',
    amenities: ['IMAX Laser', 'Balcony Tier', 'Bookshop Kiosk', 'Step-Free Access'],
    illustrationUrl: '/cinemas/metro-picture-house.svg',
    illustrationAlt:
      'Metro Picture House geometric screening room illustration in lavender, cream, and charcoal',
    isDemo: true,
  },
  {
    id: 'cin-arcade',
    shortCode: 'arcade',
    slug: 'arcade-screening-room',
    name: 'Arcade Screening Room',
    area: 'Koramangala',
    location: '4th Block, Koramangala',
    address: '4th Block, Koramangala, Bengaluru (Demo Address)',
    shortDescription:
      'An intimate independent cinema room tuned for 35mm festival prints, debut features, and late-evening double bills.',
    description:
      'Tucked behind a lime-painted courtyard marquee in Koramangala, Arcade Screening Room keeps capacity intentionally small so every seat sits close to the screen—complete with custom timber wall baffling and a vinyl listening nook.',
    screenSummary: 'Intimate 35mm & Indie Lounge',
    supportedFormats: ['35mm', '2D'],
    auditoriumInfo: '2 Intimate Rooms (96 & 72 seats) · 35mm reel-to-reel & steep stadium rake',
    amenities: ['35mm Archival', 'Steep Sightlines', 'Vinyl Lounge', 'Bike Parking'],
    illustrationUrl: '/cinemas/arcade-screening-room.svg',
    illustrationAlt:
      'Arcade Screening Room independent cinema facade illustration in lime green, paper beige, and charcoal',
    isDemo: true,
  },
] as const;

export const ALL_CINEMA_AREAS: readonly string[] = Array.from(
  new Set(DEMO_CINEMAS.map((cinema) => cinema.area)),
).sort((a, b) => a.localeCompare(b));

export const ALL_CINEMA_FORMATS: readonly ScreeningFormat[] = ['70mm', '35mm', 'IMAX', '2D'] as const;

export function getCinemaById(cinemaId: string | undefined): DemoCinema | undefined {
  if (!cinemaId) return undefined;
  return DEMO_CINEMAS.find((cinema) => cinema.id === cinemaId);
}

export function getCinemaBySlug(slug: string | undefined): DemoCinema | undefined {
  if (!slug) return undefined;
  return DEMO_CINEMAS.find((cinema) => cinema.slug === slug);
}
