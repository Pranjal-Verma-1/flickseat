#!/usr/bin/env node
/**
 * FlickSeat — Safe, dry-run-by-default TMDB movie metadata importer (Phase 7.3B).
 *
 * Usage (dry run — default, zero writes):
 *   TMDB_API_KEY=... node backend/scripts/import_tmdb_movies.mjs
 *
 * Usage (apply to an approved target environment):
 *   TMDB_API_KEY=... FLICKSEAT_API_BASE_URL=http://localhost:8080 \
 *   ADMIN_SESSION_COOKIE="FLICKSEAT_SESSION=..." \
 *   node backend/scripts/import_tmdb_movies.mjs --apply
 *
 * Never hardcode TMDB_API_KEY or ADMIN_SESSION_COOKIE. Never bundle in frontend/.
 */

export const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/w500';
export const MAX_POSTER_URL_LENGTH = 255;
export const MAX_CAST_TOTAL_LENGTH = 500;

export const APPROVED_CATALOG = [
  { slug: 'dune-part-two', title: 'Dune: Part Two', year: 2024, language: 'English', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D', 'IMAX'] },
  { slug: 'oppenheimer', title: 'Oppenheimer', year: 2023, language: 'English', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D', '70mm', 'IMAX'] },
  { slug: 'interstellar', title: 'Interstellar', year: 2014, language: 'English', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D', 'IMAX'] },
  { slug: 'inception', title: 'Inception', year: 2010, language: 'English', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D', 'IMAX'] },
  { slug: 'across-the-spider-verse', title: 'Spider-Man: Across the Spider-Verse', year: 2023, language: 'English', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D', 'IMAX'] },
  { slug: 'parasite', title: 'Parasite', year: 2019, language: 'Korean', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D'] },
  { slug: 'past-lives', title: 'Past Lives', year: 2023, language: 'English', releaseStatus: 'COMING_SOON', supportedFormats: ['2D'] },
  { slug: 'anatomy-of-a-fall', title: 'Anatomy of a Fall', year: 2023, language: 'French', releaseStatus: 'COMING_SOON', supportedFormats: ['2D'] },
  { slug: '12th-fail', title: '12th Fail', year: 2023, language: 'Hindi', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D'] },
  { slug: 'laapataa-ladies', title: 'Laapataa Ladies', year: 2024, language: 'Hindi', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D'] },
  { slug: 'rrr', title: 'RRR', year: 2022, language: 'Telugu', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D', 'IMAX'] },
  { slug: 'kantara', title: 'Kantara', year: 2022, language: 'Kannada', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D'] },
  { slug: 'manjummel-boys', title: 'Manjummel Boys', year: 2024, language: 'Malayalam', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D'] },
  { slug: 'vikram', title: 'Vikram', year: 2022, language: 'Tamil', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D', 'IMAX'] },
  { slug: 'tumbbad', title: 'Tumbbad', year: 2018, language: 'Hindi', releaseStatus: 'COMING_SOON', supportedFormats: ['2D'] },
  { slug: 'gangs-of-wasseypur', title: 'Gangs of Wasseypur', year: 2012, language: 'Hindi', releaseStatus: 'COMING_SOON', supportedFormats: ['2D'] },
];

export function capCastMembers(rawNames, maxJoinedLength = MAX_CAST_TOTAL_LENGTH) {
  const result = [];
  let length = 0;
  for (const name of rawNames) {
    const clean = typeof name === 'string' ? name.trim() : '';
    if (!clean) continue;
    const nextLength = result.length === 0 ? clean.length : length + 1 + clean.length;
    if (nextLength > maxJoinedLength) break;
    result.push(clean);
    length = nextLength;
  }
  return result;
}

export function extractCertification(releaseDates) {
  const groups = releaseDates?.results;
  if (!Array.isArray(groups)) return 'NR';
  for (const region of ['IN', 'US']) {
    const entry = groups.find((g) => g?.iso_3166_1 === region);
    const cert = entry?.release_dates?.find((r) => typeof r?.certification === 'string' && r.certification.trim())?.certification?.trim();
    if (cert) return cert.slice(0, 20);
  }
  return 'NR';
}

export function mapTmdbToMoviePayload(spec, tmdb) {
  const title = (typeof tmdb?.title === 'string' && tmdb.title.trim()) || spec.title;
  const overview = (typeof tmdb?.overview === 'string' && tmdb.overview.trim()) || '';
  const tagline = typeof tmdb?.tagline === 'string' ? tmdb.tagline.trim().slice(0, 240) : null;
  const runtime = Number.isInteger(tmdb?.runtime) && tmdb.runtime >= 1 && tmdb.runtime <= 600 ? tmdb.runtime : null;
  const genre = tmdb?.genres?.[0]?.name?.trim() || null;
  const director = tmdb?.credits?.crew?.find((c) => c?.job === 'Director')?.name?.trim()?.slice(0, 160) || null;
  const castMembers = capCastMembers((tmdb?.credits?.cast ?? []).slice(0, 5).map((c) => c?.name));
  const releaseDate = typeof tmdb?.release_date === 'string' ? tmdb.release_date.trim() : '';
  const posterPath =
    typeof tmdb?.poster_path === 'string' && tmdb.poster_path.startsWith('/')
      ? `${TMDB_IMAGE_BASE}${tmdb.poster_path}`
      : null;

  return {
    slug: spec.slug,
    title: title.slice(0, 200),
    tagline,
    synopsis: overview.slice(0, 4000),
    expandedSynopsis: overview.slice(0, 8000),
    genre,
    durationMinutes: runtime,
    language: spec.language,
    ageRating: extractCertification(tmdb?.release_dates),
    director,
    releaseWindow: releaseDate || `${spec.year}`,
    releaseLabel: spec.releaseStatus === 'NOW_SHOWING' ? 'Now Showing' : 'Coming Soon',
    releaseStatus: spec.releaseStatus,
    posterPath,
    posterAlt: `Official theatrical poster for ${title}`,
    supportedFormats: spec.supportedFormats,
    castMembers,
  };
}

export function validateMoviePayload(payload) {
  const errors = [];
  if (!payload.slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(payload.slug)) errors.push('invalid slug');
  if (!payload.title) errors.push('missing title');
  if (!payload.synopsis) errors.push('missing synopsis');
  if (!payload.genre) errors.push('missing genre');
  if (!Number.isInteger(payload.durationMinutes) || payload.durationMinutes < 1 || payload.durationMinutes > 600) {
    errors.push('missing or invalid durationMinutes');
  }
  if (!payload.posterPath || payload.posterPath.length > MAX_POSTER_URL_LENGTH || !payload.posterPath.startsWith('https://')) {
    errors.push('missing or invalid posterPath');
  }
  if (!Array.isArray(payload.supportedFormats) || payload.supportedFormats.length === 0) {
    errors.push('missing supportedFormats');
  }
  return errors;
}

export function selectNewMovies(payloads, existingSlugs) {
  const existing = new Set([...existingSlugs].map((s) => String(s).toLowerCase()));
  return payloads.filter((p) => !existing.has(p.slug.toLowerCase()));
}

export function isLocalhostOrigin(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

export function assertSafeApplyTarget(baseUrl, args = []) {
  if (!baseUrl) {
    throw new Error('--apply requires FLICKSEAT_API_BASE_URL.');
  }
  if (!isLocalhostOrigin(baseUrl) && !args.includes('--allow-remote')) {
    throw new Error(
      `Refusing to write to remote origin "${baseUrl}" without explicit --allow-remote flag.`,
    );
  }
}

async function fetchTmdbJson(url, maxRetries = 2) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const res = await fetch(url);
    if (res.status === 429 && attempt < maxRetries) {
      const retryAfterSec = Number(res.headers.get('retry-after') || '2');
      const delayMs = Math.min(10_000, Math.max(500, retryAfterSec * 1000));
      await new Promise((r) => setTimeout(r, delayMs));
      continue;
    }
    if (!res.ok) {
      throw new Error(`TMDB API request failed with HTTP ${res.status}`);
    }
    return res.json();
  }
  throw new Error('TMDB API request exceeded retry limit (HTTP 429).');
}

async function run() {
  const apiKey = process.env.TMDB_API_KEY?.trim();
  const apply = process.argv.includes('--apply');

  if (!apiKey) {
    console.error('TMDB_API_KEY is not set. Live TMDB metadata fetching is pending.');
    console.error('Set TMDB_API_KEY in your environment and re-run (dry-run by default).');
    process.exit(1);
  }

  const payloads = [];
  for (const spec of APPROVED_CATALOG) {
    const searchUrl = `https://api.themoviedb.org/3/search/movie?api_key=${encodeURIComponent(apiKey)}&query=${encodeURIComponent(spec.title)}&year=${spec.year}`;
    const sData = await fetchTmdbJson(searchUrl);
    const match = sData?.results?.[0];
    if (!match?.id) {
      console.warn(`[SKIP] No TMDB match for "${spec.title}" (${spec.year})`);
      continue;
    }

    const detailUrl = `https://api.themoviedb.org/3/movie/${match.id}?api_key=${encodeURIComponent(apiKey)}&append_to_response=credits,release_dates`;
    const detail = await fetchTmdbJson(detailUrl);

    const mapped = mapTmdbToMoviePayload(spec, detail);
    const errors = validateMoviePayload(mapped);
    if (errors.length > 0) {
      console.warn(`[INVALID] ${spec.slug}: ${errors.join(', ')}`);
      continue;
    }
    payloads.push(mapped);
    console.log(`[READY] ${mapped.slug} — "${mapped.title}" (${mapped.durationMinutes} min, ${mapped.genre})`);
  }

  if (!apply) {
    console.log(`\nDRY RUN complete: ${payloads.length}/${APPROVED_CATALOG.length} movies validated. Zero writes performed.`);
    return;
  }

  const baseUrl = (process.env.FLICKSEAT_API_BASE_URL || '').trim().replace(/\/+$/, '');
  const cookie = process.env.ADMIN_SESSION_COOKIE?.trim();
  assertSafeApplyTarget(baseUrl, process.argv);
  if (!cookie) {
    console.error('--apply requires ADMIN_SESSION_COOKIE.');
    process.exit(1);
  }

  const csrfRes = await fetch(`${baseUrl}/api/v1/auth/csrf`, { headers: { Cookie: cookie } });
  if (!csrfRes.ok) throw new Error(`CSRF fetch failed: HTTP ${csrfRes.status}`);
  const csrf = await csrfRes.json();

  const existingRes = await fetch(`${baseUrl}/api/v1/movies`);
  const existingList = existingRes.ok ? await existingRes.json() : [];
  const existingSlugs = (Array.isArray(existingList) ? existingList : existingList?.movies ?? []).map((m) => m.slug);
  const toCreate = selectNewMovies(payloads, existingSlugs);

  let createdCount = 0;
  let skippedCount = payloads.length - toCreate.length;
  for (const movie of toCreate) {
    const res = await fetch(`${baseUrl}/api/v1/admin/movies`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        [csrf.headerName]: csrf.token,
      },
      body: JSON.stringify(movie),
    });
    if (res.status === 409) {
      skippedCount += 1;
      console.log(`[SKIP] ${movie.slug} (already exists)`);
      continue;
    }
    if (!res.ok) throw new Error(`Failed creating ${movie.slug}: HTTP ${res.status}`);
    createdCount += 1;
    console.log(`[CREATED] ${movie.slug}`);
  }
  console.log(`\nApply complete: created ${createdCount}, skipped ${skippedCount} existing.`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
