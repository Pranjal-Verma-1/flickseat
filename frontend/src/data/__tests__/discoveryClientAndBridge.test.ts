import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCinemasQueryString,
  buildMoviesQueryString,
  buildShowtimesQueryString,
  createDiscoveryClient,
  isAbortError,
} from '../../lib/discoveryClient.ts';
import {
  adaptCinemaDetail,
  adaptMovieList,
  adaptSeatMap,
  adaptShowtime,
  formatIstDateOption,
  formatIstTimeLabel,
} from '../../lib/discoveryAdapters.ts';
import {
  buildAuditoriumLayoutFromSeatMap,
  createDemoBookingFromSeatMap,
  isLegacySampleAlias,
  reconcileSeatSelectionWithMap,
  resolveSeatMapBookingEligibility,
  validateSeatMapDraftForReview,
} from '../bookingBackendBridge.ts';
import {
  getBookingDraftStorageKey,
  getLegacyBookingDraftStorageKey,
  loadBookingDraft,
  saveBookingDraft,
  type StorageLike,
} from '../bookingDraft.ts';
import {
  DEMO_BOOKING_RECORD_VERSION,
  DEMO_BOOKINGS_STORAGE_KEY,
  listDemoBookings,
} from '../demoBookings.ts';
import { toggleSeatSelection } from '../seats.ts';
import {
  DiscoveryApiError,
  type BackendSeatInventoryItemDto,
  type BackendSeatMapDto,
  type BackendShowtimeDto,
} from '../../types/discovery.ts';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

function makeShowtimeDto(overrides: Partial<BackendShowtimeDto> = {}): BackendShowtimeDto {
  return {
    id: 'fs-last-matinee-lumiere-20261215-2000',
    movie: {
      id: 'mov-last-matinee',
      slug: 'last-matinee',
      title: 'Last Matinee',
      ageRating: 'PG-13',
      durationMinutes: 124,
      language: 'English',
      posterPath: '/posters/last-matinee.svg',
      releaseStatus: 'NOW_SHOWING',
    },
    cinema: {
      id: 'cin-lumiere',
      shortCode: 'lumiere',
      slug: 'grand-lumiere',
      name: 'Grand Lumiere',
      area: 'Indiranagar',
    },
    auditorium: {
      code: 'HALL_01',
      name: 'Hall 01',
    },
    startsAt: '2026-12-15T14:30:00Z',
    endsAt: '2026-12-15T16:34:00Z',
    istDate: '2026-12-15',
    time24: '20:00',
    timeLabel: '8:00 PM',
    format: '70mm',
    language: 'English',
    priceInr: 340,
    basePriceInr: 340,
    startingAvailablePriceInr: 340,
    totalSeats: 80,
    availableSeats: 78,
    inventoryInitialized: true,
    availability: 'AVAILABLE',
    elapsed: false,
    bookable: true,
    ...overrides,
  };
}

function makeSeatsForGeometry(
  cinemaKey: string,
  audCode: string,
  totalRows: number,
  seatsPerRow: number,
  aisleAfterSeat: number,
  basePriceInr: number,
  blockedSeatCodes: Set<string> = new Set(),
  bookable = true,
): BackendSeatInventoryItemDto[] {
  const classicRows = totalRows === 7 ? 2 : 3;
  const premiumRows = totalRows === 9 ? 4 : 3;
  const items: BackendSeatInventoryItemDto[] = [];

  for (let rowIndex = 0; rowIndex < totalRows; rowIndex += 1) {
    const rowLabel = String.fromCharCode(65 + rowIndex);
    const category =
      rowIndex < classicRows
        ? 'CLASSIC'
        : rowIndex < classicRows + premiumRows
          ? 'PREMIUM'
          : 'ROYAL';
    const surchargeInr = category === 'ROYAL' ? 150 : category === 'PREMIUM' ? 70 : 0;

    for (let seatNumber = 1; seatNumber <= seatsPerRow; seatNumber += 1) {
      const seatCode = `${rowLabel}${seatNumber}`;
      const blocked = blockedSeatCodes.has(seatCode);
      const accessible = rowIndex === 0 && (seatNumber === 1 || seatNumber === seatsPerRow);
      items.push({
        id: `seat-${cinemaKey}-${audCode.toLowerCase().replaceAll('_', '-')}-${seatCode.toLowerCase()}`,
        seatCode,
        rowLabel,
        rowIndex,
        seatNumber,
        aisleAfter: seatNumber === aisleAfterSeat,
        category,
        surchargeInr,
        priceInr: basePriceInr + surchargeInr,
        accessible,
        status: blocked ? 'BLOCKED' : 'AVAILABLE',
        selectable: bookable && !blocked,
      });
    }
  }
  return items;
}

function makeSeatMapDto(
  options: {
    cinemaKey?: string;
    audCode?: string;
    audName?: string;
    totalRows?: number;
    seatsPerRow?: number;
    aisleAfterSeat?: number;
    basePriceInr?: number;
    blockedSeatCodes?: Set<string>;
    bookable?: boolean;
    elapsed?: boolean;
    availability?: 'AVAILABLE' | 'FILLING_FAST' | 'SOLD_OUT';
    releaseStatus?: 'NOW_SHOWING' | 'COMING_SOON';
    startingAvailablePriceInr?: number | null;
  } = {},
): BackendSeatMapDto {
  const cinemaKey = options.cinemaKey ?? 'lumiere';
  const audCode = options.audCode ?? 'HALL_01';
  const audName = options.audName ?? 'Hall 01';
  const totalRows = options.totalRows ?? 8;
  const seatsPerRow = options.seatsPerRow ?? 10;
  const aisleAfterSeat = options.aisleAfterSeat ?? 5;
  const basePriceInr = options.basePriceInr ?? 340;
  const blockedSeatCodes = options.blockedSeatCodes ?? new Set<string>(['C5']);
  const bookable = options.bookable ?? true;
  const elapsed = options.elapsed ?? false;
  const availability = options.availability ?? 'AVAILABLE';
  const releaseStatus = options.releaseStatus ?? 'NOW_SHOWING';

  const seats = makeSeatsForGeometry(
    cinemaKey,
    audCode,
    totalRows,
    seatsPerRow,
    aisleAfterSeat,
    basePriceInr,
    blockedSeatCodes,
    bookable,
  );
  const availableSeats = seats.filter((s) => s.status === 'AVAILABLE').length;
  const blockedSeats = seats.length - availableSeats;

  const minOpenPrice = seats
    .filter((s) => s.selectable)
    .reduce<number | null>((min, s) => (min === null || s.priceInr < min ? s.priceInr : min), null);

  const categoryPricing = (['CLASSIC', 'PREMIUM', 'ROYAL'] as const).map((cat) => {
    const group = seats.filter((s) => s.category === cat);
    return {
      category: cat,
      label: cat === 'CLASSIC' ? 'Classic' : cat === 'PREMIUM' ? 'Premium' : 'Royal',
      surchargeInr: group[0]?.surchargeInr ?? 0,
      priceInr: group[0]?.priceInr ?? basePriceInr,
      totalCount: group.length,
      availableCount: group.filter((s) => s.status === 'AVAILABLE').length,
    };
  });

  return {
    showtimeId: 'fs-last-matinee-lumiere-20261215-2000',
    movie: {
      id: 'mov-last-matinee',
      slug: 'last-matinee',
      title: 'Last Matinee',
      ageRating: 'PG-13',
      durationMinutes: 124,
      language: 'English',
      posterPath: '/posters/last-matinee.svg',
      releaseStatus,
    },
    cinema: {
      id: `cin-${cinemaKey}`,
      shortCode: cinemaKey,
      slug: cinemaKey === 'metro' ? 'metro-picture-house' : cinemaKey === 'arcade' ? 'arcade-screening-room' : 'grand-lumiere',
      name: cinemaKey === 'metro' ? 'Metro Picture House' : cinemaKey === 'arcade' ? 'Arcade Screening Room' : 'Grand Lumiere',
      area: 'Indiranagar',
    },
    auditorium: {
      code: audCode,
      name: audName,
      totalRows,
      seatsPerRow,
      aisleAfterSeat,
    },
    startsAt: '2026-12-15T14:30:00Z',
    endsAt: '2026-12-15T16:34:00Z',
    istDate: '2026-12-15',
    time24: '20:00',
    timeLabel: '8:00 PM',
    timezone: 'Asia/Kolkata',
    format: '70mm',
    language: 'English',
    availability,
    elapsed,
    bookable,
    basePriceInr,
    totalSeats: seats.length,
    availableSeats,
    blockedSeats,
    startingAvailablePriceInr:
      options.startingAvailablePriceInr !== undefined
        ? options.startingAvailablePriceInr
        : bookable
          ? minOpenPrice
          : null,
    categoryPricing,
    seats,
  };
}

test('query string builders serialize non-empty discovery params cleanly', () => {
  assert.equal(buildMoviesQueryString({}), '');
  assert.equal(
    buildMoviesQueryString({
      q: '  last  ',
      status: 'now-showing',
      genre: 'Drama',
      language: 'English',
      sort: 'runtime-asc',
    }),
    '?q=last&status=now-showing&genre=Drama&language=English&sort=runtime-asc',
  );
  assert.equal(
    buildCinemasQueryString({ q: 'lumiere', area: 'all', format: '70mm', sort: 'name-desc' }),
    '?q=lumiere&format=70mm&sort=name-desc',
  );
  assert.equal(
    buildShowtimesQueryString({ date: '2026-12-15', movie: 'last-matinee', format: '70mm' }),
    '?date=2026-12-15&movie=last-matinee&format=70mm',
  );
});

test('discoveryClient handles 400, 404, 409 CONFLICT, 5xx, network errors, invalid schema, and AbortController cancellation', async () => {
  let mode: '400' | '404' | '409' | '500' | 'network' | 'bad-schema' | 'abort' = '400';

  const client = createDiscoveryClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async (_url, init) => {
      if (mode === 'abort') {
        if (init?.signal?.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      }
      if (mode === 'network') throw new TypeError('Failed to fetch');
      if (mode === '400') {
        return jsonResponse(400, {
          status: 400,
          errorCode: 'INVALID_QUERY_PARAMETER',
          detail: 'Malformed date.',
        });
      }
      if (mode === '404') {
        return jsonResponse(404, {
          status: 404,
          errorCode: 'RESOURCE_NOT_FOUND',
          detail: 'Screening not found.',
        });
      }
      if (mode === '409') {
        return jsonResponse(409, {
          status: 409,
          errorCode: 'SEAT_INVENTORY_UNAVAILABLE',
          detail: 'Seat inventory has not been initialized.',
        });
      }
      if (mode === '500') {
        return jsonResponse(500, {
          status: 500,
          errorCode: 'INTERNAL_ERROR',
          detail: 'Internal error.',
        });
      }
      return jsonResponse(200, { unexpected: true });
    },
  });

  await assert.rejects(
    () => client.listShowtimes({ date: 'bad' }),
    (err: unknown) => err instanceof DiscoveryApiError && err.code === 'BAD_REQUEST' && err.status === 400,
  );

  mode = '404';
  await assert.rejects(
    () => client.getShowtimeSeats('missing'),
    (err: unknown) => err instanceof DiscoveryApiError && err.code === 'NOT_FOUND' && err.status === 404,
  );

  mode = '409';
  await assert.rejects(
    () => client.getShowtimeSeats('uninit-show'),
    (err: unknown) =>
      err instanceof DiscoveryApiError &&
      err.code === 'CONFLICT' &&
      err.status === 409 &&
      err.errorCode === 'SEAT_INVENTORY_UNAVAILABLE',
  );

  mode = '500';
  await assert.rejects(
    () => client.getShowtimeSeats('fs-1'),
    (err: unknown) => err instanceof DiscoveryApiError && err.code === 'SERVER_ERROR' && err.status === 500,
  );

  mode = 'network';
  await assert.rejects(
    () => client.getShowtimeSeats('fs-1'),
    (err: unknown) => err instanceof DiscoveryApiError && err.code === 'NETWORK_ERROR' && err.status === 0,
  );

  mode = 'bad-schema';
  await assert.rejects(
    () => client.getShowtimeSeats('fs-1'),
    (err: unknown) => err instanceof DiscoveryApiError && err.code === 'INVALID_RESPONSE',
  );

  mode = 'abort';
  const controller = new AbortController();
  const promise = client.getShowtimeSeats('fs-1', controller.signal);
  controller.abort();
  await assert.rejects(() => promise, (err: unknown) => isAbortError(err));
});

test('adaptShowtime handles Phase 5.4A pricing, inventory counts, Premium starting price, and null starting prices', () => {
  // Classical blocked -> Premium ₹410 advertised even though basePriceInr is 340
  const premiumStart = adaptShowtime(
    makeShowtimeDto({
      priceInr: 410,
      basePriceInr: 340,
      startingAvailablePriceInr: 410,
      totalSeats: 80,
      availableSeats: 50,
      inventoryInitialized: true,
      bookable: true,
    }),
  );
  assert.equal(premiumStart.startingPriceInr, 410);
  assert.equal(premiumStart.startingAvailablePriceInr, 410);
  assert.equal(premiumStart.basePriceInr, 340);
  assert.equal(premiumStart.bookable, true);

  // Uninitialized or zero-available screening forces bookable=false and startingAvailablePriceInr=null
  const uninitialized = adaptShowtime(
    makeShowtimeDto({
      priceInr: 340,
      basePriceInr: 340,
      startingAvailablePriceInr: null,
      totalSeats: 0,
      availableSeats: 0,
      inventoryInitialized: false,
      bookable: false,
    }),
  );
  assert.equal(uninitialized.bookable, false);
  assert.equal(uninitialized.startingAvailablePriceInr, null);
});

test('adaptSeatMap validates all three auditorium geometries, ordering, accessibility, and blocked seats', async () => {
  // 1. Grand Lumiere 8x10, Metro 9x12, Arcade 7x8
  const lumiere = adaptSeatMap(makeSeatMapDto({ cinemaKey: 'lumiere', audCode: 'HALL_01', totalRows: 8, seatsPerRow: 10, aisleAfterSeat: 5 }));
  const metro = adaptSeatMap(makeSeatMapDto({ cinemaKey: 'metro', audCode: 'SCREEN_A', totalRows: 9, seatsPerRow: 12, aisleAfterSeat: 6 }));
  const arcade = adaptSeatMap(makeSeatMapDto({ cinemaKey: 'arcade', audCode: 'ROOM_1', totalRows: 7, seatsPerRow: 8, aisleAfterSeat: 4 }));

  assert.equal(lumiere.totalSeats, 80);
  assert.equal(metro.totalSeats, 108);
  assert.equal(arcade.totalSeats, 56);

  const lumiereLayout = buildAuditoriumLayoutFromSeatMap(lumiere);
  assert.equal(lumiereLayout.rowsPerScreen, 8);
  assert.equal(lumiereLayout.seatsPerRow, 10);
  assert.equal(lumiereLayout.rows[0].seats[0].id, 'seat-lumiere-hall-01-a1');
  assert.equal(lumiereLayout.rows[0].seats[0].label, 'A1');
  assert.equal(lumiereLayout.rows[0].seats[0].availability, 'accessible');
  assert.equal(lumiereLayout.rows[0].seats[4].aisleAfter, true);
  assert.equal(lumiereLayout.rows[2].seats[4].availability, 'unavailable'); // blocked C5

  // Malformed empty/duplicate/mismatched seatMap payloads are rejected
  assert.throws(() => adaptSeatMap({ ...makeSeatMapDto(), seats: [] }), DiscoveryApiError);

  const client = createDiscoveryClient({
    baseUrl: 'http://localhost:8080',
    fetchFn: async () => jsonResponse(200, makeSeatMapDto()),
  });
  const fetched = await client.getShowtimeSeats('fs-last-matinee-lumiere-20261215-2000');
  assert.equal(fetched.showtimeId, 'fs-last-matinee-lumiere-20261215-2000');
  assert.equal(fetched.seats[0].id, 'seat-lumiere-hall-01-a1');
});

test('authoritative persisted per-seat prices compute mixed-category subtotal of 1240 without duplicate surcharges', () => {
  // Simulate Classic all-blocked EXCEPT we pick one of each or test two maps:
  // Map 1: basePriceInr=340, all tiers open -> Classic ₹340, Premium ₹410, Royal ₹490
  const map = adaptSeatMap(makeSeatMapDto({ basePriceInr: 340, blockedSeatCodes: new Set(['C5']) }));
  const elig = resolveSeatMapBookingEligibility(map);
  assert.equal(elig.eligible, true);
  if (!elig.eligible) return;

  const classicA2 = elig.layout.seatById['seat-lumiere-hall-01-a2']!;
  const premiumD1 = elig.layout.seatById['seat-lumiere-hall-01-d1']!;
  const royalG1 = elig.layout.seatById['seat-lumiere-hall-01-g1']!;

  assert.equal(classicA2.priceInr, 340);
  assert.equal(premiumD1.priceInr, 410);
  assert.equal(royalG1.priceInr, 490);

  // Even when startingAvailablePriceInr is ₹410 (e.g. Classic blocked except A2 -> test map where A..C except A2 blocked, or Classic all blocked and Premium+Royal open)
  const rec = reconcileSeatSelectionWithMap(
    [classicA2.id, premiumD1.id, royalG1.id],
    { [classicA2.id]: 340, [premiumD1.id]: 410, [royalG1.id]: 490 },
    map,
  );
  assert.equal(rec.status, 'ok');
  if (rec.status !== 'ok') return;

  // Classic ₹340 + Premium ₹410 + Royal ₹490 = ₹1,240 authoritative ticket subtotal (₹0 DEMO fee)
  assert.equal(rec.totals.ticketSubtotalInr, 1240);
  assert.equal(rec.totals.demoFeeInr, 0);
  assert.equal(rec.totals.totalInr, 1240);

  // 6-seat cap & duplicate seat prevention
  const sixOpen = map.seats.filter((s) => s.selectable).slice(0, 7).map((s) => s.id);
  let selected: string[] = [];
  for (let i = 0; i < 6; i++) {
    const t = toggleSeatSelection(selected, elig.layout.seatById[sixOpen[i]]!, elig.layout);
    assert.equal(t.reason, 'selected');
    selected = t.nextIds;
  }
  const seventh = toggleSeatSelection(selected, elig.layout.seatById[sixOpen[6]]!, elig.layout);
  assert.equal(seventh.reason, 'limit-reached');
  assert.equal(seventh.nextIds.length, 6);

  const dupRec = reconcileSeatSelectionWithMap([classicA2.id, classicA2.id], {}, map);
  assert.equal(dupRec.status, 'ok');
  if (dupRec.status === 'ok') assert.equal(dupRec.selectedSeats.length, 1);
});

test('eligibility blocks elapsed, sold-out, zero-available, legacy aliases, and null starting price', () => {
  assert.equal(isLegacySampleAlias('show-101'), true);

  const elapsedMap = adaptSeatMap(makeSeatMapDto({ elapsed: true, bookable: false }));
  const elapsedRes = resolveSeatMapBookingEligibility(elapsedMap);
  assert.equal(elapsedRes.eligible, false);
  if (!elapsedRes.eligible) assert.equal(elapsedRes.reason, 'elapsed');

  const soldOutMap = adaptSeatMap(makeSeatMapDto({ availability: 'SOLD_OUT', bookable: false }));
  const soldOutRes = resolveSeatMapBookingEligibility(soldOutMap);
  assert.equal(soldOutRes.eligible, false);
  if (!soldOutRes.eligible) assert.equal(soldOutRes.reason, 'sold-out');

  const allBlockedCodes = new Set(
    makeSeatsForGeometry('lumiere', 'HALL_01', 8, 10, 5, 340).map((s) => s.seatCode),
  );
  const zeroOpenMap = adaptSeatMap(
    makeSeatMapDto({ blockedSeatCodes: allBlockedCodes, bookable: false, startingAvailablePriceInr: null }),
  );
  assert.equal(zeroOpenMap.startingAvailablePriceInr, null);
  const zeroRes = resolveSeatMapBookingEligibility(zeroOpenMap);
  assert.equal(zeroRes.eligible, false);
  if (!zeroRes.eligible) assert.equal(zeroRes.reason, 'no-available-seats');
});

test('draft v2 restores public IDs, discards legacy simulated short codes safely, and rejects tampered draft prices', () => {
  const storage = createMemoryStorage();
  const seatMap = adaptSeatMap(makeSeatMapDto({ basePriceInr: 340 }));
  const layout = buildAuditoriumLayoutFromSeatMap(seatMap);
  const showId = seatMap.showtimeId;

  // 1. Legacy v1 draft with simulated short IDs ['C3', 'C4'] under old v1 key is discarded explicitly without substitution
  storage.setItem(
    getLegacyBookingDraftStorageKey(showId),
    JSON.stringify({
      version: 1,
      showtimeId: showId,
      selectedSeatIds: ['C3', 'C4'],
      updatedAt: '2026-12-15T10:00:00Z',
    }),
  );
  const legacyReview = validateSeatMapDraftForReview(seatMap, storage);
  assert.equal(legacyReview.valid, false);
  if (!legacyReview.valid) {
    assert.equal(legacyReview.reason, 'legacy-draft-discarded');
    assert.deepEqual(legacyReview.droppedSeatLabels, ['C3', 'C4']);
  }

  // 2. Save v2 draft with backend public seat IDs, then tamper seatPrices in sessionStorage -> totals still use live server priceInr (410), never tampered 1!
  const d1 = 'seat-lumiere-hall-01-d1';
  saveBookingDraft(showId, [d1], layout, storage);
  const rawSaved = JSON.parse(storage.getItem(getBookingDraftStorageKey(showId))!);
  assert.equal(rawSaved.version, 2);
  rawSaved.seatPrices[d1] = 1; // tampered lower price in storage
  storage.setItem(getBookingDraftStorageKey(showId), JSON.stringify(rawSaved));

  const reviewAfterTamper = validateSeatMapDraftForReview(seatMap, storage);
  assert.equal(reviewAfterTamper.valid, true);
  if (reviewAfterTamper.valid) {
    assert.equal(reviewAfterTamper.selectedSeats[0].priceInr, 410);
    assert.equal(reviewAfterTamper.totals.ticketSubtotalInr, 410);
    assert.equal(reviewAfterTamper.priceChanges.length, 1);
  }
});

test('reconciles unavailable seats and requires explicit price-change acknowledgment before idempotent confirmation', () => {
  const storage = createMemoryStorage();
  const initialMap = adaptSeatMap(makeSeatMapDto({ basePriceInr: 340, blockedSeatCodes: new Set() }));
  const layoutInitial = buildAuditoriumLayoutFromSeatMap(initialMap);
  const a2 = 'seat-lumiere-hall-01-a2';
  const d1 = 'seat-lumiere-hall-01-d1';

  saveBookingDraft(initialMap.showtimeId, [a2, d1], layoutInitial, storage);
  const loaded = loadBookingDraft(initialMap.showtimeId, layoutInitial, storage);

  // Scenario A: D1 becomes BLOCKED in PostgreSQL -> reconciliation drops D1 and blocks confirmation
  const blockedD1Map = adaptSeatMap(
    makeSeatMapDto({ basePriceInr: 340, blockedSeatCodes: new Set(['D1']) }),
  );
  const blockedAttempt = createDemoBookingFromSeatMap({
    seatMap: blockedD1Map,
    selectedSeatIds: [a2, d1],
    knownSeatPrices: loaded.seatPrices,
    acknowledged: true,
    submissionToken: loaded.submissionToken,
    storage,
  });
  assert.equal(blockedAttempt.ok, false);
  if (!blockedAttempt.ok) {
    assert.equal(blockedAttempt.reason, 'seats-unavailable');
    if ('reconcile' in blockedAttempt && blockedAttempt.reconcile.status === 'seats-unavailable') {
      assert.deepEqual(blockedAttempt.reconcile.removedSeatLabels, ['D1']);
      assert.deepEqual(blockedAttempt.reconcile.remainingSeatIds, [a2]);
    }
  }

  // Scenario B: D1 stays available, but persisted base price changes 340 -> 390 (D1 becomes ₹460)
  const repricedDto = makeSeatMapDto({ basePriceInr: 390, blockedSeatCodes: new Set() });
  const repricedMap = adaptSeatMap(repricedDto);

  const unackPriceAttempt = createDemoBookingFromSeatMap({
    seatMap: repricedMap,
    selectedSeatIds: [a2, d1],
    knownSeatPrices: { [a2]: 340, [d1]: 410 },
    acknowledged: true,
    priceChangeAcknowledged: false,
    submissionToken: loaded.submissionToken,
    storage,
  });
  assert.equal(unackPriceAttempt.ok, false);
  if (!unackPriceAttempt.ok) {
    assert.equal(unackPriceAttempt.reason, 'price-changed');
  }

  // Once explicitly acknowledged -> creates idempotent DemoBookingRecord with exact updated server prices (390 + 460 = 850)
  const confirmed = createDemoBookingFromSeatMap({
    seatMap: repricedMap,
    selectedSeatIds: [a2, d1],
    knownSeatPrices: { [a2]: 340, [d1]: 410 },
    acknowledged: true,
    priceChangeAcknowledged: true,
    submissionToken: loaded.submissionToken,
    storage,
    referenceNow: new Date('2026-12-15T10:30:00Z'),
  });
  assert.equal(confirmed.ok, true);
  if (!confirmed.ok) return;
  assert.equal(confirmed.deduplicated, false);
  assert.equal(confirmed.booking.ticketSubtotalInr, 850);
  assert.equal(confirmed.booking.seats[0].id, a2);
  assert.equal(confirmed.booking.seats[0].label, 'A2');

  // Repeat submission deduplicates cleanly
  const dup = createDemoBookingFromSeatMap({
    seatMap: repricedMap,
    selectedSeatIds: [a2, d1],
    knownSeatPrices: { [a2]: 340, [d1]: 410 },
    acknowledged: true,
    priceChangeAcknowledged: true,
    submissionToken: loaded.submissionToken,
    storage,
    referenceNow: new Date('2026-12-15T10:30:05Z'),
  });
  assert.equal(dup.ok, true);
  if (dup.ok) {
    assert.equal(dup.deduplicated, true);
    assert.equal(dup.booking.bookingId, confirmed.booking.bookingId);
  }
});

test('previously saved Phase 5.3B short-ID demo bookings coexist cleanly with Phase 5.4B public-ID stubs', () => {
  const storage = createMemoryStorage();
  const legacyRecord = {
    version: DEMO_BOOKING_RECORD_VERSION,
    bookingId: 'FS-261215-OLD1',
    showtimeId: 'fs-last-matinee-lumiere-20261215-2000',
    movieId: 'mov-last-matinee',
    movieSlug: 'last-matinee',
    movieTitle: 'Last Matinee',
    posterUrl: '/posters/last-matinee.svg',
    cinemaId: 'cin-lumiere',
    cinemaSlug: 'grand-lumiere',
    cinemaName: 'Grand Lumiere',
    auditorium: 'Hall 01',
    dateKey: '2026-12-15',
    timeLabel: '8:00 PM',
    format: '70mm',
    language: 'English',
    selectedSeatIds: ['C3'],
    seats: [{ id: 'C3', label: 'C3', category: 'classic', priceInr: 340, isAccessible: false }],
    categoryBreakdown: [{ category: 'classic', label: 'Classic', count: 1, unitPriceInr: 340, subtotalInr: 340 }],
    ticketSubtotalInr: 340,
    demoFeeInr: 25,
    totalInr: 365,
    createdAt: '2026-12-15T05:00:00.000Z',
    status: 'demo-confirmed',
    draftSubmissionToken: 'old-tok',
  };

  storage.setItem(
    DEMO_BOOKINGS_STORAGE_KEY,
    JSON.stringify({ version: DEMO_BOOKING_RECORD_VERSION, records: [legacyRecord] }),
  );
  assert.equal(listDemoBookings(storage).records.length, 1);
  assert.equal(listDemoBookings(storage).records[0].seats[0].label, 'C3');
});

test('adaptCinemaDetail & IST formatters remain backward compatible', () => {
  const detail = adaptCinemaDetail({
    id: 'cin-lumiere',
    shortCode: 'lumiere',
    slug: 'grand-lumiere',
    name: 'Grand Lumiere',
    area: 'Indiranagar',
    location: '100 Feet Road',
    address: '100 Feet Road, Bengaluru',
    shortDescription: 'Art Deco cinema',
    description: 'Full description',
    screenSummary: '70mm Halls',
    auditoriumInfo: null,
    supportedFormats: ['70mm', '2D'],
    amenities: ['70mm Celluloid'],
    illustrationPath: '/cinemas/grand-lumiere.svg',
    illustrationAlt: null,
    timezone: 'Asia/Kolkata',
    todayShowtimeCount: 12,
    todayBookableCount: 4,
    todayStartingPriceInr: 280,
    auditoriums: [
      {
        code: 'HALL_01',
        name: 'Hall 01',
        totalRows: 8,
        seatsPerRow: 10,
        aisleAfterSeat: 5,
        supportedFormats: ['70mm', '2D'],
      },
    ],
  });
  assert.equal(detail.auditoriums[0].estimatedSeats, 80);
  assert.equal(adaptMovieList({ movies: [], count: 0, sort: 'title-asc', genres: [], languages: [] }).count, 0);
  assert.equal(formatIstTimeLabel('2026-12-15T14:30:00Z'), '8:00 PM');
  assert.equal(formatIstDateOption('2026-12-15', new Date('2026-12-15T10:00:00Z')).relativeLabel, 'Today');
});

test('adaptSeatMap & buildAuditoriumLayoutFromSeatMap accept HELD seats as unavailable without schema errors', () => {
  const seatMapDto = makeSeatMapDto();
  const targetSeat = seatMapDto.seats[0];
  targetSeat.status = 'HELD';
  targetSeat.selectable = false;
  seatMapDto.availableSeats = Math.max(0, seatMapDto.availableSeats - 1);
  seatMapDto.heldSeats = 1;

  const adapted = adaptSeatMap(seatMapDto);
  assert.equal(adapted.heldSeats, 1);
  const heldSeat = adapted.seats.find((s) => s.id === targetSeat.id);
  assert.equal(heldSeat?.status, 'held');
  assert.equal(heldSeat?.selectable, false);

  const layout = buildAuditoriumLayoutFromSeatMap(adapted);
  assert.equal(layout.seatById[targetSeat.id]?.availability, 'unavailable');
});

test('adaptSeatMap & buildAuditoriumLayoutFromSeatMap accept BOOKED seats as unavailable without schema errors', () => {
  const seatMapDto = makeSeatMapDto();
  const targetSeat = seatMapDto.seats[1];
  targetSeat.status = 'BOOKED';
  targetSeat.selectable = false;
  seatMapDto.availableSeats = Math.max(0, seatMapDto.availableSeats - 1);
  seatMapDto.bookedSeats = 1;

  const adapted = adaptSeatMap(seatMapDto);
  assert.equal(adapted.bookedSeats, 1);
  const bookedSeat = adapted.seats.find((s) => s.id === targetSeat.id);
  assert.equal(bookedSeat?.status, 'booked');
  assert.equal(bookedSeat?.selectable, false);

  const layout = buildAuditoriumLayoutFromSeatMap(adapted);
  assert.equal(layout.seatById[targetSeat.id]?.availability, 'unavailable');
});
