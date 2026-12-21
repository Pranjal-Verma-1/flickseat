-- Optional development-only catalog seed for local Docker PostgreSQL verification.
-- Activated strictly by the `local` Spring profile (application-local.yml).
-- Never executed automatically in production or schema-only test migrations.

INSERT INTO movies (
    public_id, slug, title, tagline, synopsis, genre, duration_minutes,
    language, age_rating, director, release_window, release_label,
    release_status, poster_path, supported_formats
) VALUES
(
    'mov-last-matinee',
    'last-matinee',
    'Last Matinee',
    '70mm Archive Edition',
    'On the closing weekend of a historic 70mm repertory theater, a projectionist discovers an unlabeled reel tucked inside the booth.',
    'Drama',
    124,
    'English',
    'PG-13',
    'Nadia Vance',
    'Now Playing · Demo Programme',
    'Now Showing · Demo',
    'NOW_SHOWING',
    '/posters/last-matinee.svg',
    '70mm,2D'
),
(
    'mov-night-train-09',
    'night-train-09',
    'Night Train 09',
    'Two strangers before dawn',
    'Two insomnia-bound passengers share a dining car table between Paris and Lyon, piecing together a letter neither remembers writing.',
    'Romance / Mystery',
    112,
    'French & English',
    'PG-13',
    'Claire Moreau',
    'Now Playing · Demo Programme',
    'Now Showing · Demo',
    'NOW_SHOWING',
    '/posters/night-train-09.svg',
    '35mm,2D'
),
(
    'mov-glass-echoes',
    'glass-echoes',
    'Glass Echoes',
    'Three rehearsals, one missing reel',
    'Across three dress rehearsals in an empty conservatory, a sound designer realizes someone has been editing the archival tape overnight.',
    'Thriller',
    118,
    'English',
    'PG-13',
    'Soren Lind',
    'Upcoming Programme · Demo Slate',
    'Coming Soon · Demo',
    'COMING_SOON',
    '/posters/glass-echoes.svg',
    'IMAX,2D'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO cinemas (
    public_id, slug, name, area, location, address,
    short_description, description, screen_summary, auditorium_info,
    illustration_path, timezone
) VALUES
(
    'cin-lumiere',
    'grand-lumiere',
    'Grand Lumiere',
    'Indiranagar',
    '100 Feet Road, Indiranagar',
    '100 Feet Road, Indiranagar, Bengaluru (Demo Address)',
    'An Art Deco repertory palace dedicated to 70mm prints, unhurried intermissions, and warm architectural acoustics.',
    'Built around a vaulted Art Deco lobby and twin repertory auditoriums, Grand Lumiere pairs restored dual-projector 70mm exhibition with steep, unobstructed sightlines.',
    '70mm & 2D Repertory Halls',
    '2 Repertory Halls (240 & 140 seats) · Dual 70mm changeover projection',
    '/cinemas/grand-lumiere.svg',
    'Asia/Kolkata'
),
(
    'cin-metro',
    'metro-picture-house',
    'Metro Picture House',
    'Church Street',
    'Church Street, Central',
    'Church Street, Central Bengaluru (Demo Address)',
    'A multi-format central screening house uniting wide-format IMAX Laser rooms with archival 35mm and 70mm capability.',
    'Occupying a geometric modernist corner on Church Street, Metro Picture House houses both a curved large-format auditorium and an intimate celluloid room.',
    'IMAX Laser & Celluloid Screens',
    '2 Screening Rooms (320 & 180 seats) · Curved IMAX Laser + 35mm/70mm booth',
    '/cinemas/metro-picture-house.svg',
    'Asia/Kolkata'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO auditoriums (
    cinema_id, code, name, total_rows, seats_per_row, aisle_after_seat, supported_formats
)
SELECT c.id, 'HALL_01', 'Hall 01', 8, 10, 5, '70mm,2D'
FROM cinemas c
WHERE c.slug = 'grand-lumiere'
ON CONFLICT (cinema_id, code) DO NOTHING;

INSERT INTO auditoriums (
    cinema_id, code, name, total_rows, seats_per_row, aisle_after_seat, supported_formats
)
SELECT c.id, 'SCREEN_A', 'Screen A', 9, 12, 6, 'IMAX,70mm,35mm,2D'
FROM cinemas c
WHERE c.slug = 'metro-picture-house'
ON CONFLICT (cinema_id, code) DO NOTHING;
