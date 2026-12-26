import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEMO_CINEMAS,
  buildDemoShowtimeSchedule,
  getIstDateParts,
  parseDaysArg,
  partitionShowtimesWithConflicts,
} from '../../../../backend/scripts/seed_demo_catalog.mjs';
import { assertSafeApplyTarget } from '../../../../backend/scripts/import_omdb_movies.mjs';

const MOCK_MOVIES = [
  { id: 'mov-1', slug: '12th-fail', title: '12th Fail', releaseStatus: 'NOW_SHOWING', durationMinutes: 147, language: 'Hindi', formats: ['2D'] },
  { id: 'mov-2', slug: 'dune-part-two', title: 'Dune: Part Two', releaseStatus: 'NOW_SHOWING', durationMinutes: 166, language: 'English', formats: ['2D', 'IMAX'] },
  { id: 'mov-3', slug: 'oppenheimer', title: 'Oppenheimer', releaseStatus: 'NOW_SHOWING', durationMinutes: 180, language: 'English', formats: ['2D', '70mm', 'IMAX'] },
  { id: 'mov-4', slug: 'rrr', title: 'RRR', releaseStatus: 'NOW_SHOWING', durationMinutes: 187, language: 'Telugu', formats: ['2D', 'IMAX'] },
  { id: 'mov-5', slug: 'past-lives', title: 'Past Lives', releaseStatus: 'COMING_SOON', durationMinutes: 105, language: 'Korean', formats: ['2D'] },
];

test('DEMO_CINEMAS has 3 clearly fictional Indore demo venues and 6 auditoriums', () => {
  assert.equal(DEMO_CINEMAS.length, 3);
  const totalAudis = DEMO_CINEMAS.reduce((sum, c) => sum + c.auditoriums.length, 0);
  assert.equal(totalAudis, 6);
  for (const c of DEMO_CINEMAS) {
    assert.match(c.location, /Indore/i);
    assert.match(c.name, /Demo/i);
    assert.equal(c.timezone, 'Asia/Kolkata');
  }
});

test('buildDemoShowtimeSchedule schedules only NOW_SHOWING movies without auditorium overlaps', () => {
  const fixedNowMs = Date.parse('2026-12-21T02:20:00Z'); // 07:50 AM IST
  const schedule = buildDemoShowtimeSchedule(MOCK_MOVIES, DEMO_CINEMAS, fixedNowMs);

  assert.ok(schedule.length > 0);
  // Never schedules COMING_SOON movies
  assert.equal(schedule.some((s) => s.movieSlug === 'past-lives'), false);

  // Every screening starts strictly in the future and formats are compatible
  const audiFormatMap = new Map();
  for (const c of DEMO_CINEMAS) {
    for (const a of c.auditoriums) {
      audiFormatMap.set(`${c.slug}::${a.code}`, new Set(a.supportedFormats));
    }
  }
  const byHall = new Map();
  for (const s of schedule) {
    const startMs = Date.parse(s.startsAt);
    const endMs = Date.parse(s.endsAt);
    assert.ok(startMs > fixedNowMs);
    assert.ok(endMs > startMs);
    assert.ok(audiFormatMap.get(`${s.cinemaSlug}::${s.auditoriumCode}`).has(s.format));

    const key = `${s.cinemaSlug}::${s.auditoriumCode}`;
    const list = byHall.get(key) || [];
    list.push({ startMs, endMs });
    byHall.set(key, list);
  }

  // Verify strict non-overlap with >= 30 min turnaround gap in every auditorium
  for (const [, intervals] of byHall) {
    intervals.sort((a, b) => a.startMs - b.startMs);
    for (let i = 1; i < intervals.length; i++) {
      assert.ok(
        intervals[i].startMs >= intervals[i - 1].endMs + 30 * 60_000,
        'Overlapping or under-buffered auditorium screening detected',
      );
    }
  }

  assert.deepEqual(getIstDateParts(Date.parse('2026-12-21T05:00:00Z')), {
    dateIst: '2026-12-21',
    timeIst: '10:30',
  });
});

test('remote apply guard still enforces --allow-remote', () => {
  assert.throws(() => assertSafeApplyTarget('https://flickseat.onrender.com', []), /--allow-remote/);
  assert.doesNotThrow(() =>
    assertSafeApplyTarget('https://flickseat.onrender.com', ['--allow-remote']),
  );
});

test('parseDaysArg and partitionShowtimesWithConflicts support 7-day idempotent refreshes', () => {
  assert.equal(parseDaysArg(['node', 'script.mjs']), 3);
  assert.equal(parseDaysArg(['node', 'script.mjs', '--days=7']), 7);
  assert.throws(() => parseDaysArg(['node', 'script.mjs', '--days=0']), /Invalid --days/);

  const fixedNowMs = Date.parse('2026-12-23T06:50:00Z'); // 12:20 PM IST
  const schedule = buildDemoShowtimeSchedule(MOCK_MOVIES, DEMO_CINEMAS, fixedNowMs, 7);
  const dates = Array.from(new Set(schedule.map((s) => s.istDate))).sort();
  assert.equal(dates[0], '2026-12-23');
  assert.equal(dates[dates.length - 1], '2026-12-30');
  assert.equal(dates.length, 8);

  const first = schedule[0];
  const { netNew, conflicts } = partitionShowtimesWithConflicts(schedule, [
    {
      id: 'existing-slot-1',
      cinema: { slug: first.cinemaSlug },
      auditorium: { code: first.auditoriumCode },
      startsAt: first.startsAt,
      endsAt: first.endsAt,
      movie: { title: first.movieTitle },
    },
  ]);

  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].conflictWith, 'existing-slot-1');
  assert.equal(netNew.length, schedule.length - 1);
});
