#!/usr/bin/env node
/**
 * FlickSeat — Safe, dry-run-by-default OMDb movie metadata importer (Phase 7.3C.2).
 *
 * Usage (dry run — default, zero writes):
 *   OMDB_API_KEY=... node backend/scripts/import_omdb_movies.mjs
 *
 * Usage (apply to an approved target environment):
 *   OMDB_API_KEY=... FLICKSEAT_API_BASE_URL=http://localhost:8080 \
 *   ADMIN_SESSION_COOKIE="FLICKSEAT_SESSION=..." \
 *   node backend/scripts/import_omdb_movies.mjs --apply
 *
 * For non-localhost targets, pass --allow-remote explicitly.
 * Never hardcode OMDB_API_KEY or ADMIN_SESSION_COOKIE. Never bundle in frontend/.
 */

export const MAX_POSTER_URL_LENGTH = 255;
export const MAX_CAST_TOTAL_LENGTH = 500;

export const APPROVED_OMDB_CATALOG = [
  { slug: 'dune-part-two', imdbId: 'tt15239678', title: 'Dune: Part Two', year: 2024, language: 'English', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D', 'IMAX'] },
  { slug: 'oppenheimer', imdbId: 'tt15398776', title: 'Oppenheimer', year: 2023, language: 'English', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D', '70mm', 'IMAX'] },
  { slug: 'interstellar', imdbId: 'tt0816692', title: 'Interstellar', year: 2014, language: 'English', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D', 'IMAX'] },
  { slug: 'inception', imdbId: 'tt1375666', title: 'Inception', year: 2010, language: 'English', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D', 'IMAX'] },
  { slug: 'across-the-spider-verse', imdbId: 'tt9362722', title: 'Spider-Man: Across the Spider-Verse', year: 2023, language: 'English', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D', 'IMAX'] },
  { slug: 'parasite', imdbId: 'tt6751668', title: 'Parasite', year: 2019, language: 'Korean', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D'] },
  { slug: 'past-lives', imdbId: 'tt13238346', title: 'Past Lives', year: 2023, language: 'English', releaseStatus: 'COMING_SOON', supportedFormats: ['2D'] },
  { slug: 'anatomy-of-a-fall', imdbId: 'tt17009710', title: 'Anatomy of a Fall', year: 2023, language: 'French', releaseStatus: 'COMING_SOON', supportedFormats: ['2D'] },
  { slug: '12th-fail', imdbId: 'tt23849204', title: '12th Fail', year: 2023, language: 'Hindi', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D'] },
  { slug: 'laapataa-ladies', imdbId: 'tt21626284', title: 'Laapataa Ladies', year: 2024, language: 'Hindi', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D'] },
  { slug: 'rrr', imdbId: 'tt8178634', title: 'RRR', year: 2022, language: 'Telugu', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D', 'IMAX'] },
  { slug: 'kantara', imdbId: 'tt15327088', title: 'Kantara', year: 2022, language: 'Kannada', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D'] },
  { slug: 'manjummel-boys', imdbId: 'tt26458038', title: 'Manjummel Boys', year: 2024, language: 'Malayalam', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D'] },
  { slug: 'vikram', imdbId: 'tt9179430', title: 'Vikram', year: 2022, language: 'Tamil', releaseStatus: 'NOW_SHOWING', supportedFormats: ['2D', 'IMAX'] },
  { slug: 'tumbbad', imdbId: 'tt8239946', title: 'Tumbbad', year: 2018, language: 'Hindi', releaseStatus: 'COMING_SOON', supportedFormats: ['2D'] },
  { slug: 'gangs-of-wasseypur', imdbId: 'tt1954470', title: 'Gangs of Wasseypur', year: 2012, language: 'Hindi', releaseStatus: 'COMING_SOON', supportedFormats: ['2D'] },
];

function cleanOmdbField(val) {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed || trimmed.toUpperCase() === 'N/A') return null;
  return trimmed;
}

export function parseRuntimeMinutes(rawRuntime) {
  const clean = cleanOmdbField(rawRuntime);
  if (!clean) return null;
  const match = clean.match(/^(\d+)\s*min$/i);
  if (!match) return null;
  const minutes = Number(match[1]);
  return Number.isInteger(minutes) && minutes >= 1 && minutes <= 600 ? minutes : null;
}

export function capCastMembers(rawNames, maxJoinedLength = MAX_CAST_TOTAL_LENGTH) {
  const result = [];
  let length = 0;
  for (const name of rawNames) {
    const clean = cleanOmdbField(name);
    if (!clean) continue;
    const nextLength = result.length === 0 ? clean.length : length + 1 + clean.length;
    if (nextLength > maxJoinedLength) break;
    result.push(clean);
    length = nextLength;
  }
  return result;
}

export function mapOmdbToMoviePayload(spec, omdb) {
  if (!omdb || omdb.Response === 'False') {
    throw new Error(omdb?.Error ? String(omdb.Error) : `OMDb returned no record for ${spec.imdbId}`);
  }

  const title = spec.title || cleanOmdbField(omdb.Title);
  const plot = cleanOmdbField(omdb.Plot) || '';
  const genreRaw = cleanOmdbField(omdb.Genre);
  const genre = genreRaw ? genreRaw.split(',')[0].trim() : null;
  const runtime = parseRuntimeMinutes(omdb.Runtime);
  const directorRaw = cleanOmdbField(omdb.Director);
  const director = directorRaw ? directorRaw.slice(0, 160) : null;
  const actorsRaw = cleanOmdbField(omdb.Actors);
  const castMembers = actorsRaw ? capCastMembers(actorsRaw.split(',').slice(0, 5)) : [];
  const languageRaw = cleanOmdbField(omdb.Language);
  const language = languageRaw ? languageRaw.split(',')[0].trim().slice(0, 100) : spec.language;
  const rated = cleanOmdbField(omdb.Rated)?.slice(0, 20) || 'NR';
  const released = cleanOmdbField(omdb.Released) || cleanOmdbField(omdb.Year) || `${spec.year}`;
  // Never automatically import OMDb's third-party Poster URL; default to null until permitted art is approved.
  const posterPath = null;

  return {
    slug: spec.slug,
    title: title.slice(0, 200),
    tagline: null,
    synopsis: plot.slice(0, 4000),
    expandedSynopsis: plot.slice(0, 8000),
    genre,
    durationMinutes: runtime,
    language,
    ageRating: rated,
    director,
    releaseWindow: released.slice(0, 120),
    releaseLabel: spec.releaseStatus === 'NOW_SHOWING' ? 'Now Showing' : 'Coming Soon',
    releaseStatus: spec.releaseStatus,
    posterPath,
    posterAlt: `Official theatrical poster for ${title}`,
    supportedFormats: spec.supportedFormats,
    castMembers,
  };
}

export function validateOmdbPayload(payload) {
  const errors = [];
  if (!payload.slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(payload.slug)) errors.push('invalid slug');
  if (!payload.title) errors.push('missing title');
  if (!payload.synopsis) errors.push('missing synopsis');
  if (!payload.genre) errors.push('missing genre');
  if (!Number.isInteger(payload.durationMinutes) || payload.durationMinutes < 1 || payload.durationMinutes > 600) {
    errors.push('missing or invalid durationMinutes');
  }
  if (
    payload.posterPath !== null &&
    (typeof payload.posterPath !== 'string' ||
      payload.posterPath.length > MAX_POSTER_URL_LENGTH ||
      !payload.posterPath.startsWith('https://'))
  ) {
    errors.push('invalid posterPath');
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

async function fetchOmdbByImdbId(imdbId, apiKey, maxRetries = 2) {
  const url = `https://www.omdbapi.com/?i=${encodeURIComponent(imdbId)}&plot=full&apikey=${encodeURIComponent(apiKey)}`;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const res = await fetch(url);
    if (res.status === 429 && attempt < maxRetries) {
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
      continue;
    }
    if (!res.ok) {
      throw new Error(`OMDb API HTTP ${res.status} for ${imdbId}`);
    }
    return res.json();
  }
  throw new Error(`OMDb API rate limit exceeded for ${imdbId}`);
}

export function normalizeSessionCookie(rawCookie) {
  if (typeof rawCookie !== 'string') return null;
  const trimmed = rawCookie.trim().replace(/^['"]|['"]$/g, '');
  if (!trimmed) return null;
  if (!trimmed.includes('=')) {
    return `FLICKSEAT_SESSION=${trimmed}`;
  }
  return trimmed;
}

export function extractSessionCookieValue(cookieHeader) {
  if (typeof cookieHeader !== 'string') return null;
  const match = cookieHeader.match(/(?:^|;\s*)FLICKSEAT_SESSION=([^;\s]+)/);
  return match ? match[1] : null;
}

export async function formatProblemMessage(res, fallback) {
  try {
    const text = await res.text();
    if (text.trim()) {
      const json = JSON.parse(text);
      const code = typeof json?.errorCode === 'string' ? json.errorCode : '';
      const detail = typeof json?.detail === 'string' ? json.detail : '';
      if (code || detail) {
        return `${fallback}: HTTP ${res.status}${code ? ` [${code}]` : ''}${detail ? ` — ${detail}` : ''}`;
      }
    }
  } catch {
    // non-JSON response body
  }
  return `${fallback}: HTTP ${res.status}`;
}

export async function runAdminPreflight(baseUrl, rawCookie, fetchFn = fetch) {
  const cookie = normalizeSessionCookie(rawCookie);
  if (!cookie) {
    throw new Error('ADMIN_SESSION_COOKIE is missing or empty.');
  }
  const inputSessionVal = extractSessionCookieValue(cookie);
  if (!inputSessionVal) {
    throw new Error('ADMIN_SESSION_COOKIE does not contain a FLICKSEAT_SESSION value.');
  }

  // 1. Verify authenticated ADMIN session via read-only /api/v1/auth/me
  const meRes = await fetchFn(`${baseUrl}/api/v1/auth/me`, {
    method: 'GET',
    headers: { Accept: 'application/json', Cookie: cookie },
  });
  if (meRes.status === 401) {
    throw new Error(
      'Preflight failed: HTTP 401 from /api/v1/auth/me — ADMIN_SESSION_COOKIE is invalid or expired. Sign in again in the browser and copy a fresh FLICKSEAT_SESSION value.',
    );
  }
  if (!meRes.ok) {
    throw new Error(await formatProblemMessage(meRes, 'Preflight failed at /api/v1/auth/me'));
  }
  const me = await meRes.json();
  if (me?.role !== 'ADMIN') {
    throw new Error(
      `Preflight failed: authenticated account has role "${me?.role ?? 'UNKNOWN'}", but ADMIN is required.`,
    );
  }

  // 2. Verify CSRF token bound to the SAME authenticated session
  const csrfRes = await fetchFn(`${baseUrl}/api/v1/auth/csrf`, {
    method: 'GET',
    headers: { Accept: 'application/json', Cookie: cookie },
  });
  if (!csrfRes.ok) {
    throw new Error(await formatProblemMessage(csrfRes, 'Preflight failed at /api/v1/auth/csrf'));
  }
  const setCookie = csrfRes.headers?.get?.('set-cookie') || '';
  const rotatedVal = extractSessionCookieValue(setCookie);
  if (rotatedVal && rotatedVal !== inputSessionVal) {
    throw new Error(
      'Preflight failed: /api/v1/auth/csrf issued a different session cookie than ADMIN_SESSION_COOKIE. Refusing to proceed because POST would fail CSRF validation.',
    );
  }
  const csrf = await csrfRes.json();
  if (!csrf?.token || !csrf?.headerName) {
    throw new Error('Preflight failed: /api/v1/auth/csrf did not return token and headerName.');
  }

  return { cookie, csrfHeaderName: csrf.headerName, csrfToken: csrf.token, role: me.role };
}

async function run() {
  const preflightOnly = process.argv.includes('--preflight');
  const apply = process.argv.includes('--apply');
  const baseUrl = (process.env.FLICKSEAT_API_BASE_URL || '').trim().replace(/\/+$/, '');
  const rawCookie = process.env.ADMIN_SESSION_COOKIE?.trim();

  if (preflightOnly) {
    if (!baseUrl) {
      console.error('--preflight requires FLICKSEAT_API_BASE_URL.');
      process.exit(1);
    }
    const result = await runAdminPreflight(baseUrl, rawCookie);
    console.log(`[PREFLIGHT OK] Authenticated role=${result.role}, CSRF header=${result.csrfHeaderName}, session bound. Zero writes performed.`);
    return;
  }

  const apiKey = process.env.OMDB_API_KEY?.trim();

  if (!apiKey) {
    console.error('OMDB_API_KEY is not set. Live OMDb dry-run is pending.');
    console.error('Set OMDB_API_KEY in your environment and re-run (dry-run by default).');
    process.exit(1);
  }

  const payloads = [];
  for (const spec of APPROVED_OMDB_CATALOG) {
    try {
      const omdb = await fetchOmdbByImdbId(spec.imdbId, apiKey);
      const mapped = mapOmdbToMoviePayload(spec, omdb);
      const errors = validateOmdbPayload(mapped);
      if (errors.length > 0) {
        console.warn(`[INVALID] ${spec.slug} (${spec.imdbId}): ${errors.join(', ')}`);
        continue;
      }
      payloads.push(mapped);
      console.log(`[READY] ${mapped.slug} (${spec.imdbId}) — "${mapped.title}" (${mapped.durationMinutes} min, ${mapped.genre})`);
    } catch (err) {
      console.warn(`[ERROR] ${spec.slug} (${spec.imdbId}): ${err.message}`);
    }
  }

  if (!apply) {
    console.log(`\nDRY RUN complete: ${payloads.length}/${APPROVED_OMDB_CATALOG.length} movies validated. Zero writes performed.`);
    return;
  }

  assertSafeApplyTarget(baseUrl, process.argv);
  const auth = await runAdminPreflight(baseUrl, rawCookie);
  console.log(`[PREFLIGHT OK] Authenticated role=${auth.role}, CSRF header=${auth.csrfHeaderName}, session bound.`);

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
        Accept: 'application/json',
        Cookie: auth.cookie,
        [auth.csrfHeaderName]: auth.csrfToken,
      },
      body: JSON.stringify(movie),
    });
    if (res.status === 409) {
      skippedCount += 1;
      console.log(`[SKIP] ${movie.slug} (already exists)`);
      continue;
    }
    if (!res.ok) throw new Error(await formatProblemMessage(res, `Failed creating ${movie.slug}`));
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
