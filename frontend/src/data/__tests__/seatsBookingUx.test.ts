import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  calculateBookingTotals,
  DEMO_FEE_PER_TICKET_INR,
  isSeatSelectable,
  toggleSeatSelection,
} from '../seats.ts';
import { buildAuditoriumLayoutFromSeatMap } from '../bookingBackendBridge.ts';
import { adaptSeatMap } from '../../lib/discoveryAdapters.ts';
import { resolveSeatVisualPresentation } from '../../components/booking/seatStatusDisplay.ts';

const SRC_ROOT = resolve(import.meta.dirname, '..', '..');

function buildFixtureSeatMapDto() {
  return {
    showtimeId: 'fs-test-show-1',
    movie: {
      id: 'mov-1',
      slug: 'dune-part-two',
      title: 'Dune: Part Two',
      posterPath: '',
      releaseStatus: 'NOW_SHOWING',
      durationMinutes: 166,
      language: 'English',
      ageRating: 'UA',
    },
    cinema: {
      id: 'cin-1',
      shortCode: 'lum',
      slug: 'grand-lumiere',
      name: 'Grand Lumiere (Demo Cinema)',
      area: 'Vijay Nagar, Indore',
    },
    auditorium: {
      code: 'HALL_01',
      name: 'Lumiere Main Screen',
      totalRows: 3,
      seatsPerRow: 4,
      aisleAfterSeat: 2,
    },
    startsAt: '2099-12-22T05:00:00Z',
    endsAt: '2099-12-22T07:46:00Z',
    istDate: '2099-12-22',
    time24: '10:30',
    timeLabel: '10:30 AM',
    timezone: 'Asia/Kolkata',
    format: '2D',
    language: 'English',
    availability: 'FILLING_FAST',
    elapsed: false,
    bookable: true,
    basePriceInr: 240,
    totalSeats: 4,
    availableSeats: 1,
    blockedSeats: 1,
    heldSeats: 1,
    bookedSeats: 1,
    startingAvailablePriceInr: 240,
    categoryPricing: [
      { category: 'CLASSIC', label: 'Classic', surchargeInr: 0, priceInr: 240, totalCount: 4, availableCount: 1 },
    ],
    seats: [
      { id: 's-avail', seatCode: 'A1', rowLabel: 'A', rowIndex: 0, seatNumber: 1, aisleAfter: false, category: 'CLASSIC', surchargeInr: 0, priceInr: 240, accessible: true, status: 'AVAILABLE', selectable: true },
      { id: 's-held', seatCode: 'A2', rowLabel: 'A', rowIndex: 0, seatNumber: 2, aisleAfter: true, category: 'CLASSIC', surchargeInr: 0, priceInr: 240, accessible: false, status: 'HELD', selectable: false },
      { id: 's-booked', seatCode: 'A3', rowLabel: 'A', rowIndex: 0, seatNumber: 3, aisleAfter: false, category: 'CLASSIC', surchargeInr: 0, priceInr: 240, accessible: false, status: 'BOOKED', selectable: false },
      { id: 's-blocked', seatCode: 'A4', rowLabel: 'A', rowIndex: 0, seatNumber: 4, aisleAfter: false, category: 'CLASSIC', surchargeInr: 0, priceInr: 240, accessible: false, status: 'BLOCKED', selectable: false },
    ],
  };
}

test('BKG-01 pricing consistency: authoritative ticket subtotal equals totalInr across booking flow', () => {
  assert.equal(DEMO_FEE_PER_TICKET_INR, 0);
  const totals = calculateBookingTotals([
    {
      id: 's-1',
      label: 'A1',
      rowLabel: 'A',
      rowIndex: 0,
      seatNumber: 1,
      category: 'classic',
      priceInr: 240,
      isAccessible: true,
    },
    {
      id: 's-2',
      label: 'E4',
      rowLabel: 'E',
      rowIndex: 4,
      seatNumber: 4,
      category: 'royal',
      priceInr: 390,
      isAccessible: false,
    },
  ]);

  assert.equal(totals.ticketSubtotalInr, 630);
  assert.equal(totals.demoFeeInr, 0);
  assert.equal(totals.totalInr, totals.ticketSubtotalInr);

  const summarySrc = readFileSync(resolve(SRC_ROOT, 'components/booking/BookingSummary.tsx'), 'utf8');
  const reviewSrc = readFileSync(resolve(SRC_ROOT, 'pages/BookingReviewPage.tsx'), 'utf8');
  assert.doesNotMatch(summarySrc, /DEMO_FEE_PER_TICKET_INR/);
  assert.doesNotMatch(reviewSrc, /DEMO_FEE_PER_TICKET_INR/);
  assert.match(summarySrc, /DEMO checkout — no payment collected/);
  assert.match(summarySrc, /Ticket subtotal/);
  assert.match(reviewSrc, /DEMO checkout — no payment collected/);
});

test('SM-02 seat statuses distinguish held, booked, blocked, accessible, and selected seats safely', () => {
  const adaptedMap = adaptSeatMap(buildFixtureSeatMapDto());
  const layout = buildAuditoriumLayoutFromSeatMap(adaptedMap);

  const avail = layout.seatById['s-avail'];
  const held = layout.seatById['s-held'];
  const booked = layout.seatById['s-booked'];
  const blocked = layout.seatById['s-blocked'];

  assert.equal(isSeatSelectable(avail), true);
  assert.equal(isSeatSelectable(held), false);
  assert.equal(isSeatSelectable(booked), false);
  assert.equal(isSeatSelectable(blocked), false);

  assert.equal(resolveSeatVisualPresentation(avail, false).state, 'accessible');
  assert.equal(resolveSeatVisualPresentation(avail, true).state, 'selected');
  assert.equal(resolveSeatVisualPresentation(held, false).state, 'held');
  assert.equal(resolveSeatVisualPresentation(booked, false).state, 'booked');
  assert.equal(resolveSeatVisualPresentation(blocked, false).state, 'blocked');

  // Trying to toggle held/booked/blocked seats must fail safely
  for (const unavail of [held, booked, blocked]) {
    const attempt = toggleSeatSelection([], unavail, layout);
    assert.equal(attempt.reason, 'unavailable');
    assert.deepEqual(attempt.nextIds, []);
  }
});

test('PUB-05 & PUB-06: ShowtimeSlotButton always shows auditorium label & CinemaDetailHero drops est. copy', () => {
  const slotSrc = readFileSync(resolve(SRC_ROOT, 'components/showtimes/ShowtimeSlotButton.tsx'), 'utf8');
  assert.match(slotSrc, /\{fillingFast \? \([\s\S]*?Filling fast[\s\S]*?\) : null\}/);
  assert.match(slotSrc, /<span[^>]*>\s*\{show\.auditorium\}\s*<\/span>/);

  const heroSrc = readFileSync(resolve(SRC_ROOT, 'components/cinema-detail/CinemaDetailHero.tsx'), 'utf8');
  assert.doesNotMatch(heroSrc, /seats est\./);
  assert.match(heroSrc, /seats \(/);
});
