#!/usr/bin/env node
/**
 * FlickSeat — Safe, dry-run-by-default Demo Cinema, Auditorium & Showtime Setup (Phase 7.3E.1).
 *
 * Reads existing NOW_SHOWING movies from /api/v1/movies, builds 3 fictional Indore demo cinemas,
 * 6 auditoriums, and an overlap-free Asia/Kolkata showtime schedule across upcoming days.
 *
 * Usage (dry run — default, zero writes):
 *   FLICKSEAT_API_BASE_URL=https://flickseat.onrender.com \
 *   node backend/scripts/seed_demo_catalog.mjs --days=7
 *
 * Usage (apply to an approved target environment):
 *   FLICKSEAT_API_BASE_URL=https://flickseat.onrender.com \
 *   ADMIN_SESSION_COOKIE="FLICKSEAT_SESSION=..." \
 *   node backend/scripts/seed_demo_catalog.mjs --days=7 --apply --allow-remote
 */

import {
  assertSafeApplyTarget,
  formatProblemMessage,
  runAdminPreflight,
} from './import_omdb_movies.mjs';

const IST_OFFSET_MS = 330 * 60_000;
const TURNAROUND_MINUTES = 30;
const MIN_LEAD_MINUTES = 30;

export const DEMO_CINEMAS = [
  {
    slug: 'grand-lumiere',
    name: 'Grand Lumiere (Demo Cinema)',
    area: 'Vijay Nagar',
    location: 'Vijay Nagar, Indore',
    address: 'Demo Venue · Plot 14, AB Road, Vijay Nagar, Indore (Fictional Portfolio Cinema)',
    shortDescription: 'Independent single-and-large-format showcase venue for portfolio demo bookings.',
    description:
      'Grand Lumiere is a fictional Indore demo cinema created exclusively for FlickSeat portfolio demonstrations. All screenings and ticket checkouts operate in DEMO mode with no real-world admission or payment.',
    screenSummary: '2 auditoriums · IMAX, 70mm & 2D · Classic, Premium & Royal seating',
    auditoriumInfo: 'Hall 01 (96 seats) & Vault 70 (60 seats)',
    illustrationPath: '/cinemas/grand-lumiere.svg',
    illustrationAlt: 'Illustrated ticket-inspired facade of Grand Lumiere demo cinema',
    timezone: 'Asia/Kolkata',
    shortCode: 'GLI',
    amenities: ['Demo Checkout Only', 'Wheelchair Spaces', 'Step-Free Aisle', 'IST Programme Guide'],
    auditoriums: [
      {
        code: 'HALL_01',
        name: 'Lumiere Main Screen',
        totalRows: 8,
        seatsPerRow: 12,
        aisleAfterSeat: 6,
        supportedFormats: ['2D', 'IMAX'],
      },
      {
        code: 'HALL_02',
        name: 'Lumiere Vault 70',
        totalRows: 6,
        seatsPerRow: 10,
        aisleAfterSeat: 5,
        supportedFormats: ['2D', '70mm'],
      },
    ],
  },
  {
    slug: 'metro-picture-house',
    name: 'Metro Picture House (Demo Cinema)',
    area: 'Palasia',
    location: 'Palasia Square, Indore',
    address: 'Demo Venue · 22 MG Road, New Palasia, Indore (Fictional Portfolio Cinema)',
    shortDescription: 'Neighbourhood art-house demo venue featuring curved sightlines and reserved tiers.',
    description:
      'Metro Picture House is a fictional Indore demo venue created exclusively for FlickSeat portfolio demonstrations. Showtimes and reservations are simulated in DEMO mode.',
    screenSummary: '2 auditoriums · IMAX & 2D · Classic, Premium & Royal seating',
    auditoriumInfo: 'Palasia Circle Hall (80 seats) & Mezzanine Studio (48 seats)',
    illustrationPath: '/cinemas/metro-picture-house.svg',
    illustrationAlt: 'Illustrated facade of Metro Picture House demo cinema',
    timezone: 'Asia/Kolkata',
    shortCode: 'MPH',
    amenities: ['Demo Checkout Only', 'Accessible Rows', 'Curved Screen', 'Reserved Seating'],
    auditoriums: [
      {
        code: 'AUDI_1',
        name: 'Palasia Circle Hall',
        totalRows: 8,
        seatsPerRow: 10,
        aisleAfterSeat: 5,
        supportedFormats: ['2D', 'IMAX'],
      },
      {
        code: 'AUDI_2',
        name: 'Mezzanine Studio',
        totalRows: 6,
        seatsPerRow: 8,
        aisleAfterSeat: 4,
        supportedFormats: ['2D'],
      },
    ],
  },
  {
    slug: 'arcade-screening-room',
    name: 'Arcade Screening Room (Demo Cinema)',
    area: 'Bhawarkua',
    location: 'Bhawarkua, Indore',
    address: 'Demo Venue · 88 Khandwa Road, Bhawarkua, Indore (Fictional Portfolio Cinema)',
    shortDescription: 'Compact boutique demo screening rooms for Indian and international cinema.',
    description:
      'Arcade Screening Room is a fictional Indore demo venue built for FlickSeat portfolio testing. All showtimes, holds, and tickets represent simulated DEMO records.',
    screenSummary: '2 auditoriums · IMAX & 2D · Classic, Premium & Royal seating',
    auditoriumInfo: 'Screening Room A (70 seats) & Screening Room B (48 seats)',
    illustrationPath: '/cinemas/arcade-screening-room.svg',
    illustrationAlt: 'Illustrated facade of Arcade Screening Room demo cinema',
    timezone: 'Asia/Kolkata',
    shortCode: 'ASR',
    amenities: ['Demo Checkout Only', 'Accessible Seating', 'Boutique Acoustics', 'Instant E-Ticket Preview'],
    auditoriums: [
      {
        code: 'ROOM_A',
        name: 'Screening Room A',
        totalRows: 7,
        seatsPerRow: 10,
        aisleAfterSeat: 5,
        supportedFormats: ['2D', 'IMAX'],
      },
      {
        code: 'ROOM_B',
        name: 'Screening Room B',
        totalRows: 6,
        seatsPerRow: 8,
        aisleAfterSeat: 4,
        supportedFormats: ['2D'],
      },
    ],
  },
];

const FORMAT_BASE_PRICES_INR = {
  '2D': 240,
  '70mm': 340,
  IMAX: 420,
};

const SLOT_START_MINUTES_IST = [10 * 60 + 30, 15 * 60, 19 * 60 + 45];

/**
 * Formats an epoch millisecond timestamp as IST YYYY-MM-DD and HH:mm.
 */
export function getIstDateParts(epochMs) {
  const shifted = new Date(epochMs + IST_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  const hour = String(shifted.getUTCHours()).padStart(2, '0');
  const minute = String(shifted.getUTCMinutes()).padStart(2, '0');
  return {
    dateIst: `${year}-${month}-${day}`,
    timeIst: `${hour}:${minute}`,
  };
}

/**
 * Returns UTC epoch ms for (baseIstDate + dayOffset, minuteOfDayIst in Asia/Kolkata).
 */
export function istDayMinuteToUtcMs(nowMs, dayOffset, minuteOfDayIst) {
  const { dateIst } = getIstDateParts(nowMs);
  const midnightUtcMs = Date.parse(`${dateIst}T00:00:00+05:30`);
  return midnightUtcMs + dayOffset * 86_400_000 + minuteOfDayIst * 60_000;
}

function pickCompatibleFormat(movieFormats, audiFormats, preferPremium) {
  const mSet = new Set((movieFormats || []).map((f) => String(f).trim()));
  const aList = (audiFormats || []).map((f) => String(f).trim());
  const compatible = aList.filter((f) => mSet.has(f));
  if (compatible.length === 0) return null;
  if (preferPremium) {
    if (compatible.includes('70mm')) return '70mm';
    if (compatible.includes('IMAX')) return 'IMAX';
  }
  return compatible.includes('2D') ? '2D' : compatible[0];
}

/**
 * Parses `--days=N` CLI flag (bounded 1..14, defaults to 3).
 */
export function parseDaysArg(argv = process.argv) {
  const flag = argv.find((arg) => arg.startsWith('--days='));
  if (!flag) return 3;
  const parsed = Number.parseInt(flag.slice('--days='.length), 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 14) {
    throw new Error(`Invalid --days value "${flag}". Expected an integer between 1 and 14.`);
  }
  return parsed;
}

/**
 * Builds a deterministic, strictly non-overlapping future DEMO showtime schedule across
 * upcoming IST days (`dayOffset` 0..days) using actual NOW_SHOWING movies and their real runtimes.
 */
export function buildDemoShowtimeSchedule(
  movies,
  cinemas = DEMO_CINEMAS,
  nowMs = Date.now(),
  days = 3,
) {
  const bookableMovies = (movies || []).filter(
    (m) =>
      String(m?.releaseStatus || '').toUpperCase() === 'NOW_SHOWING' &&
      Number.isInteger(m?.durationMinutes) &&
      m.durationMinutes > 0,
  );

  if (bookableMovies.length === 0) {
    return [];
  }

  const minStartMs = nowMs + MIN_LEAD_MINUTES * 60_000;
  const auditoria = [];
  for (const c of cinemas) {
    for (const a of c.auditoriums) {
      auditoria.push({ cinemaSlug: c.slug, cinemaName: c.name, auditorium: a });
    }
  }

  // Track scheduled intervals [startMs, endWithTurnaroundMs] per auditorium key
  const occupiedByAudi = new Map();
  const planned = [];
  let movieIdx = 0;

  // Cycle across Day 0 (if slot > now+30m) through Day +days
  const dayOffsets = Array.from({ length: days + 1 }, (_, i) => i);
  for (const dayOffset of dayOffsets) {
    for (const slotMin of SLOT_START_MINUTES_IST) {
      const startMs = istDayMinuteToUtcMs(nowMs, dayOffset, slotMin);
      if (startMs <= minStartMs) continue;

      for (const hall of auditoria) {
        const key = `${hall.cinemaSlug}::${hall.auditorium.code}`;
        const existing = occupiedByAudi.get(key) || [];

        // Find next movie whose format matches this auditorium and does not overlap
        let chosen = null;
        for (let probe = 0; probe < bookableMovies.length; probe++) {
          const candidate = bookableMovies[(movieIdx + probe) % bookableMovies.length];
          const movieFormats = candidate.formats || candidate.supportedFormats || [];
          const format = pickCompatibleFormat(
            movieFormats,
            hall.auditorium.supportedFormats,
            probe % 2 === 0,
          );
          if (!format) continue;

          const endMs = startMs + candidate.durationMinutes * 60_000;
          const endWithBufferMs = endMs + TURNAROUND_MINUTES * 60_000;
          const overlaps = existing.some(
            (iv) => startMs < iv.endWithBufferMs && endWithBufferMs > iv.startMs,
          );
          if (!overlaps) {
            chosen = { movie: candidate, format, startMs, endMs, endWithBufferMs };
            movieIdx = (movieIdx + probe + 1) % bookableMovies.length;
            break;
          }
        }

        if (chosen) {
          existing.push({ startMs: chosen.startMs, endWithBufferMs: chosen.endWithBufferMs });
          occupiedByAudi.set(key, existing);
          const ist = getIstDateParts(chosen.startMs);
          planned.push({
            movieId: chosen.movie.id || chosen.movie.movieId,
            movieSlug: chosen.movie.slug,
            movieTitle: chosen.movie.title,
            durationMinutes: chosen.movie.durationMinutes,
            cinemaSlug: hall.cinemaSlug,
            cinemaName: hall.cinemaName,
            auditoriumCode: hall.auditorium.code,
            format: chosen.format,
            language: chosen.movie.language,
            startsAt: new Date(chosen.startMs).toISOString(),
            endsAt: new Date(chosen.endMs).toISOString(),
            istDate: ist.dateIst,
            istTime: ist.timeIst,
            basePriceInr: FORMAT_BASE_PRICES_INR[chosen.format] ?? 240,
          });
        }
      }
    }
  }

  return planned;
}

/**
 * Checks a planned schedule against existing backend showtimes (30-min turnaround enforced)
 * and partitions into net-new non-conflicting slots and conflicting/existing slots.
 */
export function partitionShowtimesWithConflicts(plannedSchedule, existingShowtimes) {
  const existingByAudi = new Map();
  for (const ex of existingShowtimes || []) {
    const cinemaSlug = ex?.cinema?.slug;
    const audiCode = ex?.auditorium?.code;
    const startMs = Date.parse(ex?.startsAt);
    const endMs = Date.parse(ex?.endsAt);
    if (!cinemaSlug || !audiCode || Number.isNaN(startMs) || Number.isNaN(endMs)) {
      continue;
    }
    const key = `${cinemaSlug}::${audiCode}`;
    const list = existingByAudi.get(key) || [];
    list.push({
      id: ex.id,
      movieTitle: ex?.movie?.title || 'existing screening',
      startMs,
      endWithBufferMs: endMs + TURNAROUND_MINUTES * 60_000,
    });
    existingByAudi.set(key, list);
  }

  const netNew = [];
  const conflicts = [];
  for (const s of plannedSchedule) {
    const key = `${s.cinemaSlug}::${s.auditoriumCode}`;
    const existingList = existingByAudi.get(key) || [];
    const startMs = Date.parse(s.startsAt);
    const endWithBufferMs = Date.parse(s.endsAt) + TURNAROUND_MINUTES * 60_000;
    const match = existingList.find(
      (ex) => startMs < ex.endWithBufferMs && endWithBufferMs > ex.startMs,
    );
    if (match) {
      conflicts.push({ planned: s, conflictWith: match.id });
    } else {
      netNew.push(s);
    }
  }
  return { netNew, conflicts };
}

async function run() {
  const apply = process.argv.includes('--apply');
  const days = parseDaysArg(process.argv);
  const baseUrl = (process.env.FLICKSEAT_API_BASE_URL || 'http://localhost:8080').trim().replace(/\/+$/, '');

  const moviesRes = await fetch(`${baseUrl}/api/v1/movies`);
  if (!moviesRes.ok) {
    throw new Error(`Failed reading movies from ${baseUrl}: HTTP ${moviesRes.status}`);
  }
  const moviesPayload = await moviesRes.json();
  const movies = Array.isArray(moviesPayload) ? moviesPayload : moviesPayload?.movies ?? [];

  const schedule = buildDemoShowtimeSchedule(movies, DEMO_CINEMAS, Date.now(), days);
  const plannedDates = Array.from(new Set(schedule.map((s) => s.istDate))).sort();

  // Read-only conflict check against existing live showtimes per planned IST date
  const existingShowtimes = [];
  const existingCountByDate = new Map();
  for (const d of plannedDates) {
    const stRes = await fetch(`${baseUrl}/api/v1/showtimes?date=${encodeURIComponent(d)}`);
    if (!stRes.ok) {
      throw new Error(`Failed checking existing showtimes for ${d} on ${baseUrl}: HTTP ${stRes.status}`);
    }
    const stPayload = await stRes.json();
    const list = Array.isArray(stPayload?.showtimes) ? stPayload.showtimes : [];
    existingCountByDate.set(d, list.length);
    existingShowtimes.push(...list);
  }

  const { netNew, conflicts } = partitionShowtimesWithConflicts(schedule, existingShowtimes);
  const totalSeats = DEMO_CINEMAS.reduce(
    (sum, c) => sum + c.auditoriums.reduce((aSum, a) => aSum + a.totalRows * a.seatsPerRow, 0),
    0,
  );

  console.log(`Catalog check (${baseUrl}): ${movies.length} movies fetched (window: --days=${days}).`);
  console.log(`Planned demo venues: ${DEMO_CINEMAS.length} Indore cinemas, 6 auditoriums, ${totalSeats} physical seats.`);
  console.log(`Planned candidate slots: ${schedule.length} | Net-new (no conflicts): ${netNew.length} | Pre-existing conflicts: ${conflicts.length}`);
  for (const d of plannedDates) {
    const exCount = existingCountByDate.get(d) || 0;
    const newForDate = netNew.filter((s) => s.istDate === d).length;
    const confForDate = conflicts.filter((c) => c.planned.istDate === d).length;
    console.log(`  [DATE] ${d} IST | existing=${exCount} | netNew=${newForDate} | skippedConflict=${confForDate}`);
  }

  for (const s of netNew.slice(0, 12)) {
    console.log(`  [NEW SLOT] ${s.istDate} ${s.istTime} IST | ${s.cinemaSlug}/${s.auditoriumCode} | ${s.movieSlug} (${s.format}, ₹${s.basePriceInr})`);
  }
  if (netNew.length > 12) {
    console.log(`  ... plus ${netNew.length - 12} more net-new upcoming DEMO screenings.`);
  }

  if (!apply) {
    console.log('\nDRY RUN complete. Zero cinemas, auditoriums, or showtimes were created.');
    return;
  }

  assertSafeApplyTarget(baseUrl, process.argv);
  const auth = await runAdminPreflight(baseUrl, process.env.ADMIN_SESSION_COOKIE);
  console.log(`[PREFLIGHT OK] role=${auth.role}, CSRF bound.`);

  // Step 1: Ensure cinemas & auditoriums exist (duplicate-safe)
  const existingCinemasRes = await fetch(`${baseUrl}/api/v1/admin/cinemas?page=0&size=50`, {
    headers: { Cookie: auth.cookie },
  });
  if (!existingCinemasRes.ok) {
    throw new Error(await formatProblemMessage(existingCinemasRes, 'Failed listing admin cinemas'));
  }
  const existingCinemasData = await existingCinemasRes.json();
  const cinemaIdBySlug = new Map(
    (existingCinemasData.cinemas || []).map((c) => [c.slug, c.cinemaId]),
  );

  for (const c of DEMO_CINEMAS) {
    let cinemaId = cinemaIdBySlug.get(c.slug);
    if (!cinemaId) {
      const { auditoriums: _auds, ...cinemaBody } = c;
      const cRes = await fetch(`${baseUrl}/api/v1/admin/cinemas`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Cookie: auth.cookie,
          [auth.csrfHeaderName]: auth.csrfToken,
        },
        body: JSON.stringify(cinemaBody),
      });
      if (!cRes.ok) {
        throw new Error(await formatProblemMessage(cRes, `Failed creating cinema ${c.slug}`));
      }
      const created = await cRes.json();
      cinemaId = created.cinemaId;
      cinemaIdBySlug.set(c.slug, cinemaId);
      console.log(`[CREATED CINEMA] ${c.slug} (${cinemaId})`);
    } else {
      console.log(`[SKIP CINEMA] ${c.slug} (${cinemaId})`);
    }

    const existingAudiRes = await fetch(
      `${baseUrl}/api/v1/admin/cinemas/${encodeURIComponent(cinemaId)}/auditoriums`,
      { headers: { Cookie: auth.cookie } },
    );
    const existingAudiData = existingAudiRes.ok ? await existingAudiRes.json() : { auditoriums: [] };
    const existingCodes = new Set((existingAudiData.auditoriums || []).map((a) => a.code));

    for (const audi of c.auditoriums) {
      if (existingCodes.has(audi.code)) {
        console.log(`[SKIP AUDITORIUM] ${c.slug}/${audi.code}`);
        continue;
      }
      const aRes = await fetch(
        `${baseUrl}/api/v1/admin/cinemas/${encodeURIComponent(cinemaId)}/auditoriums`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Cookie: auth.cookie,
            [auth.csrfHeaderName]: auth.csrfToken,
          },
          body: JSON.stringify(audi),
        },
      );
      if (aRes.status === 409) {
        console.log(`[SKIP AUDITORIUM] ${c.slug}/${audi.code} (409)`);
        continue;
      }
      if (!aRes.ok) {
        throw new Error(await formatProblemMessage(aRes, `Failed creating auditorium ${c.slug}/${audi.code}`));
      }
      console.log(`[CREATED AUDITORIUM] ${c.slug}/${audi.code}`);
    }
  }

  // Step 2: Create upcoming net-new DEMO showtimes (409 overlap-safe)
  let createdSt = 0;
  let skippedSt = conflicts.length;
  for (const s of netNew) {
    const cinemaId = cinemaIdBySlug.get(s.cinemaSlug);
    const stRes = await fetch(`${baseUrl}/api/v1/admin/showtimes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Cookie: auth.cookie,
        [auth.csrfHeaderName]: auth.csrfToken,
      },
      body: JSON.stringify({
        movieId: s.movieId,
        cinemaId,
        auditoriumCode: s.auditoriumCode,
        format: s.format,
        language: s.language,
        startsAt: s.startsAt,
        basePriceInr: s.basePriceInr,
      }),
    });
    if (stRes.status === 409) {
      skippedSt += 1;
      continue;
    }
    if (!stRes.ok) {
      throw new Error(await formatProblemMessage(stRes, `Failed creating showtime ${s.movieSlug} at ${s.startsAt}`));
    }
    createdSt += 1;
  }
  console.log(`\nApply complete: created ${createdSt} DEMO showtimes, skipped ${skippedSt} conflicting.`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
