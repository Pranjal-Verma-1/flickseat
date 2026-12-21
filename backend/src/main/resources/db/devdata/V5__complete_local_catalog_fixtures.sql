-- Repeatable local-dev catalog enrichment complementing V2 (preserving V2 checksum untouched).
-- Populates all 9 frontend movies, all 3 frontend venues, and their auditoriums for local walkthroughs.

UPDATE movies
SET expanded_synopsis = 'On the closing weekend of a historic 70mm repertory theater, veteran projectionist Arthur Reyes discovers an unlabeled metal canister tucked behind the rewind bench. As regulars gather for one final Sunday bill, threading that forgotten print forces the theater staff and audience to confront the memories spliced into the building itself.',
    poster_alt        = 'Last Matinee original geometric poster featuring a yellow projector beam and lavender cinema circle on ink black',
    cast_members      = 'Julian Mercer|Meera Nair|Tomasz Kowalski'
WHERE slug = 'last-matinee';

UPDATE movies
SET expanded_synopsis = 'Two insomnia-bound passengers share a brass-lamped dining car table on the 00:40 sleeper between Paris and Lyon. When a folded envelope slips from an unclaimed coat, every station stop peels back another clue in a quiet mystery spanning two decades.',
    poster_alt        = 'Night Train 09 minimalist poster with concentric ink black, lavender, and yellow railway clock circles on warm paper',
    cast_members      = 'Camille Laurent|Rohan Kapoor|Henri Delacroix'
WHERE slug = 'night-train-09';

UPDATE movies
SET expanded_synopsis = 'Hired to catalog decades of magnetic reel recordings inside a vaulted glass conservatory, sound designer Elena Park notices splice marks appearing overnight on tapes nobody else has clearance to touch.',
    poster_alt        = 'Glass Echoes lime green poster with a cream and lavender geometric prism inside an ink black frame',
    cast_members      = 'Nina Patel|David Okafor|Maren Solberg'
WHERE slug = 'glass-echoes';

INSERT INTO movies (
    public_id, slug, title, tagline, synopsis, expanded_synopsis, genre, duration_minutes,
    language, age_rating, director, release_window, release_label,
    release_status, poster_path, poster_alt, supported_formats, cast_members
) VALUES
(
    'mov-paper-harbor',
    'paper-harbor',
    'Paper Harbor',
    'Festival Selection',
    'An animated coastal fable about an island cartographer whose folded paper boats begin returning with messages from across the tide.',
    'Hand-drawn in ink and warm gouache, Paper Harbor follows young island cartographer Sora as folded paper boats launched from her lighthouse begin washing back ashore—each carrying sketched coordinates to islands that vanish before sunrise.',
    'Animation',
    98,
    'Japanese (Subtitled)',
    'PG',
    'Kenji Takahashi',
    'Now Playing · Demo Programme',
    'Now Showing · Demo',
    'NOW_SHOWING',
    '/posters/paper-harbor.svg',
    'Paper Harbor editorial poster showing layered lime green and cinema yellow coastal waves under a crescent moon on lavender',
    'IMAX,2D',
    'Aoi Sato|Haruto Mori|Yuki Nishimura'
),
(
    'mov-sunday-encore',
    'sunday-encore',
    'Sunday Encore',
    'One impossible opening night',
    'When a neighborhood stage comedy loses its lead actor ten minutes before curtain, the ticket usher steps into the spotlight.',
    'With a packed matinee house humming behind the velvet curtain and the star stuck across town in parade traffic, bashful lobby usher Leo Alvarez is handed a tuxedo and a cue card—turning one chaotic Sunday afternoon into an accidental triumph.',
    'Comedy',
    104,
    'English',
    'PG',
    'Devon Brooks',
    'Now Playing · Demo Programme',
    'Now Showing · Demo',
    'NOW_SHOWING',
    '/posters/sunday-encore.svg',
    'Sunday Encore cinema yellow poster featuring a bold black stage curtain arch and lime green film gate emblem',
    '2D',
    'Mateo Silva|Priya Rao|Hannah Lindqvist'
),
(
    'mov-velvet-projection',
    'velvet-projection',
    'Velvet Projection',
    'Inside historic projection booths',
    'An intimate documentary portrait of the mechanical craft, carbon-arc lamps, and quiet rituals inside independent projection booths.',
    'Shot across twelve neighborhood single-screen halls, Velvet Projection steps behind the tiny glass booth window to celebrate the reel-changers, splicers, and guardians of celluloid exhibition.',
    'Documentary',
    92,
    'English',
    'G',
    'Ananya Deshmukh',
    'Upcoming Slate · Demo Window',
    'Upcoming Slate · Demo',
    'COMING_SOON',
    '/posters/velvet-projection.svg',
    'Velvet Projection ink black poster depicting an abstract 35mm film reel in cream and cinema yellow',
    '35mm,2D',
    'Featuring archival projectionists'
),
(
    'mov-citrus-boulevard',
    'citrus-boulevard',
    'Citrus Boulevard',
    'Summer letters from Lisbon',
    'Over one sun-drenched August in Lisbon, an architecture student records voice memos for a sister who never boarded the flight.',
    'Wandering tramlines, tiled stairways, and afternoon cinemas in Lisbon, Beatriz traces the neighborhood sketches her sister mailed ahead—turning missed arrivals into a luminous portrait of patience.',
    'Drama',
    109,
    'Portuguese (Subtitled)',
    'PG-13',
    'Tiago Ferreira',
    'Upcoming Slate · Demo Window',
    'Upcoming Slate · Demo',
    'COMING_SOON',
    '/posters/citrus-boulevard.svg',
    'Citrus Boulevard warm beige and yellow poster with overlapping ink black and lime green sun circles',
    '2D',
    'Inês Almeida|Lucas Costa|Sofia Duarte'
),
(
    'mov-northern-reel',
    'northern-reel',
    'Northern Reel',
    'A winter road trip in 35mm',
    'Armed with a wind-up 35mm camera and three canisters of film, two siblings drive north along the winter fjords before the snow melts.',
    'With only twelve minutes of 35mm stock left in their late grandfather’s camera, estranged siblings Astrid and Mikkel trace a coastal highway north toward the Arctic ferry.',
    'Adventure',
    128,
    'Norwegian (Subtitled)',
    'PG',
    'Henrik Solheim',
    'Festival Preview · Demo Slate',
    'Festival Preview · Demo',
    'COMING_SOON',
    '/posters/northern-reel.svg',
    'Northern Reel poster combining a lavender border, black sky block, and bright cinema yellow mountain triangle',
    '70mm,2D',
    'Ingrid Bakke|Jonas Eide|Freja Holm'
),
(
    'mov-after-the-curtain',
    'after-the-curtain',
    'After the Curtain',
    'Backstage at a repertory cinema',
    'A bustling ensemble drama tracing the final twenty-four hours of a family-run repertory house as regulars gather for one last double bill.',
    'From the morning pastry delivery in the ticket lobby to the midnight applause after the second feature, After the Curtain weaves together ushers, film students, and lifelong regulars over one unforgettable closing day.',
    'Ensemble Drama',
    116,
    'English',
    'PG-13',
    'Maya Lin-Kerr',
    'Upcoming Programme · Demo Slate',
    'Coming Soon · Demo',
    'COMING_SOON',
    '/posters/after-the-curtain.svg',
    'After the Curtain poster featuring split stage doors in ink black and lavender behind a glowing yellow spotlight',
    '35mm,2D',
    'Elena Rostova|Samir Verma|Arthur Pendelton'
)
ON CONFLICT (slug) DO NOTHING;

UPDATE cinemas
SET short_code       = 'lumiere',
    description      = 'Built around a vaulted Art Deco lobby and twin repertory auditoriums, Grand Lumiere pairs restored dual-projector 70mm exhibition with steep, unobstructed sightlines and an espresso bar that opens thirty minutes before every reel.',
    amenities        = '70mm Celluloid|Acoustic Curtains|Café Lobby|Step-Free Access',
    illustration_alt = 'Grand Lumiere Art Deco cinema entrance illustration featuring yellow and charcoal stepped arches'
WHERE slug = 'grand-lumiere';

UPDATE cinemas
SET short_code       = 'metro',
    description      = 'Occupying a geometric modernist corner on Church Street, Metro Picture House houses both a curved large-format auditorium and an intimate celluloid room, anchored by an independent film bookshop in the ground-floor arcade.',
    amenities        = 'IMAX Laser|Balcony Tier|Bookshop Kiosk|Step-Free Access',
    illustration_alt = 'Metro Picture House geometric screening room illustration in lavender, cream, and charcoal'
WHERE slug = 'metro-picture-house';

INSERT INTO cinemas (
    public_id, short_code, slug, name, area, location, address,
    short_description, description, screen_summary, auditorium_info,
    amenities, illustration_path, illustration_alt, timezone
) VALUES
(
    'cin-arcade',
    'arcade',
    'arcade-screening-room',
    'Arcade Screening Room',
    'Koramangala',
    '4th Block, Koramangala',
    '4th Block, Koramangala, Bengaluru (Demo Address)',
    'An intimate independent cinema room tuned for 35mm festival prints, debut features, and late-evening double bills.',
    'Tucked behind a lime-painted courtyard marquee in Koramangala, Arcade Screening Room keeps capacity intentionally small so every seat sits close to the screen—complete with custom timber wall baffling and a vinyl listening nook.',
    'Intimate 35mm & Indie Lounge',
    '2 Intimate Rooms (96 & 72 seats) · 35mm reel-to-reel & steep stadium rake',
    '35mm Archival|Steep Sightlines|Vinyl Lounge|Bike Parking',
    '/cinemas/arcade-screening-room.svg',
    'Arcade Screening Room independent cinema facade illustration in lime green, paper beige, and charcoal',
    'Asia/Kolkata'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO auditoriums (
    cinema_id, code, name, total_rows, seats_per_row, aisle_after_seat, supported_formats
)
SELECT c.id, 'HALL_02', 'Hall 02', 8, 10, 5, '70mm,2D'
FROM cinemas c
WHERE c.slug = 'grand-lumiere'
ON CONFLICT (cinema_id, code) DO NOTHING;

INSERT INTO auditoriums (
    cinema_id, code, name, total_rows, seats_per_row, aisle_after_seat, supported_formats
)
SELECT c.id, 'SCREEN_B', 'Screen B', 9, 12, 6, '35mm,2D'
FROM cinemas c
WHERE c.slug = 'metro-picture-house'
ON CONFLICT (cinema_id, code) DO NOTHING;

INSERT INTO auditoriums (
    cinema_id, code, name, total_rows, seats_per_row, aisle_after_seat, supported_formats
)
SELECT c.id, 'ROOM_1', 'Room 1', 7, 8, 4, '35mm,2D'
FROM cinemas c
WHERE c.slug = 'arcade-screening-room'
ON CONFLICT (cinema_id, code) DO NOTHING;

INSERT INTO auditoriums (
    cinema_id, code, name, total_rows, seats_per_row, aisle_after_seat, supported_formats
)
SELECT c.id, 'ROOM_2', 'Room 2', 7, 8, 4, '2D'
FROM cinemas c
WHERE c.slug = 'arcade-screening-room'
ON CONFLICT (cinema_id, code) DO NOTHING;
