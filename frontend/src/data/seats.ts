import type { DemoCinema } from './cinemas.ts';
import type { DemoShowtime } from './showtimes.ts';

export type SeatCategory = 'classic' | 'premium' | 'royal';
export type SeatAvailability = 'available' | 'unavailable' | 'accessible';
export type SeatInventoryStatus = 'available' | 'held' | 'booked' | 'blocked';

export interface Seat {
  id: string;
  label: string;
  rowLabel: string;
  rowIndex: number;
  seatNumber: number;
  aisleAfter: boolean;
  category: SeatCategory;
  priceInr: number;
  availability: SeatAvailability;
  inventoryStatus?: SeatInventoryStatus;
}

export interface SeatRow {
  rowLabel: string;
  rowIndex: number;
  category: SeatCategory;
  priceInr: number;
  seats: Seat[];
}

export interface CategoryPricing {
  category: SeatCategory;
  label: string;
  priceInr: number;
  description: string;
}

export interface AuditoriumLayout {
  showtimeId: string;
  cinemaId: string;
  auditoriumName: string;
  rowsPerScreen: number;
  seatsPerRow: number;
  totalSeats: number;
  availableSeats: number;
  accessibleSeats: number;
  heldSeats?: number;
  bookedSeats?: number;
  blockedSeats?: number;
  categories: CategoryPricing[];
  rows: SeatRow[];
  seatById: Record<string, Seat>;
}

export interface SelectedSeat {
  id: string;
  label: string;
  rowLabel: string;
  rowIndex: number;
  seatNumber: number;
  category: SeatCategory;
  priceInr: number;
  isAccessible: boolean;
}

export interface CategorySummaryLine {
  category: SeatCategory;
  label: string;
  count: number;
  unitPriceInr: number;
  subtotalInr: number;
}

export interface BookingTotals {
  seatCount: number;
  ticketSubtotalInr: number;
  demoFeeInr: number;
  totalInr: number;
  categoryBreakdown: CategorySummaryLine[];
}

export interface BookingDraft {
  version: number;
  showtimeId: string;
  selectedSeatIds: string[];
  seatPrices?: Record<string, number>;
  updatedAt: string;
  submissionToken?: string;
}

export type SeatToggleReason = 'selected' | 'deselected' | 'limit-reached' | 'unavailable';

export interface SeatToggleResult {
  nextIds: string[];
  reason: SeatToggleReason;
  seat: Seat;
}

export const MAX_BOOKING_SEATS = 6;
// DEMO checkout persists only the authoritative ticket subtotal (₹0 illustrative fee).
export const DEMO_FEE_PER_TICKET_INR = 0;

const ROW_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'] as const;

interface CinemaGeometry {
  rowCount: number;
  seatsPerRow: number;
  aisleAfterSeat: number;
  classicRows: number;
  premiumRows: number;
  accessibleRowIndex: number;
  accessibleSeatNumbers: number[];
}

const CINEMA_GEOMETRIES: Record<string, CinemaGeometry> = {
  'cin-lumiere': {
    rowCount: 8,
    seatsPerRow: 10,
    aisleAfterSeat: 5,
    classicRows: 3, // A-C
    premiumRows: 3, // D-F
    accessibleRowIndex: 0,
    accessibleSeatNumbers: [1, 10],
  },
  'cin-metro': {
    rowCount: 9,
    seatsPerRow: 12,
    aisleAfterSeat: 6,
    classicRows: 3, // A-C
    premiumRows: 4, // D-G
    accessibleRowIndex: 0,
    accessibleSeatNumbers: [1, 12],
  },
  'cin-arcade': {
    rowCount: 7,
    seatsPerRow: 8,
    aisleAfterSeat: 4,
    classicRows: 2, // A-B
    premiumRows: 3, // C-E
    accessibleRowIndex: 0,
    accessibleSeatNumbers: [1, 8],
  },
};

const DEFAULT_GEOMETRY: CinemaGeometry = {
  rowCount: 8,
  seatsPerRow: 10,
  aisleAfterSeat: 5,
  classicRows: 3,
  premiumRows: 3,
  accessibleRowIndex: 0,
  accessibleSeatNumbers: [1, 10],
};

function hashShowtimeId(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function createPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getCategoryLabel(category: SeatCategory): string {
  if (category === 'royal') return 'Royal';
  if (category === 'premium') return 'Premium';
  return 'Classic';
}

export function deriveCategoryPricing(basePriceInr: number): CategoryPricing[] {
  const safeBase = Math.max(0, Math.round(basePriceInr));
  return [
    {
      category: 'royal',
      label: 'Royal',
      priceInr: safeBase + 150,
      description: 'Elevated rear gallery with generous legroom',
    },
    {
      category: 'premium',
      label: 'Premium',
      priceInr: safeBase + 70,
      description: 'Acoustic sweet-spot center rows',
    },
    {
      category: 'classic',
      label: 'Classic',
      priceInr: safeBase,
      description: 'Closest to the big screen',
    },
  ];
}

export function isSeatSelectable(seat: Seat): boolean {
  return seat.availability === 'available' || seat.availability === 'accessible';
}

function resolveRowCategory(rowIndex: number, geometry: CinemaGeometry): SeatCategory {
  if (rowIndex < geometry.classicRows) return 'classic';
  if (rowIndex < geometry.classicRows + geometry.premiumRows) return 'premium';
  return 'royal';
}

export interface AuditoriumGeometryOverride {
  rowCount: number;
  seatsPerRow: number;
  aisleAfterSeat: number | null;
  auditoriumName?: string;
}

export function buildAuditoriumLayout(
  showtime: Pick<DemoShowtime, 'id' | 'auditorium' | 'startingPriceInr' | 'availability'>,
  cinema: Pick<DemoCinema, 'id' | 'screenSummary'>,
  geometryOverride?: AuditoriumGeometryOverride,
): AuditoriumLayout {
  const fallbackGeometry = CINEMA_GEOMETRIES[cinema.id] ?? DEFAULT_GEOMETRY;
  const geometry: CinemaGeometry = geometryOverride
    ? {
        rowCount: Math.max(1, geometryOverride.rowCount),
        seatsPerRow: Math.max(2, geometryOverride.seatsPerRow),
        aisleAfterSeat:
          geometryOverride.aisleAfterSeat !== null && geometryOverride.aisleAfterSeat > 0
            ? geometryOverride.aisleAfterSeat
            : Math.floor(Math.max(2, geometryOverride.seatsPerRow) / 2),
        classicRows: Math.max(1, Math.floor(geometryOverride.rowCount * 0.35)),
        premiumRows: Math.max(1, Math.floor(geometryOverride.rowCount * 0.42)),
        accessibleRowIndex: 0,
        accessibleSeatNumbers: [1, Math.max(2, geometryOverride.seatsPerRow)],
      }
    : fallbackGeometry;
  const pricing = deriveCategoryPricing(showtime.startingPriceInr);
  const priceByCategory: Record<SeatCategory, number> = {
    classic: pricing.find((c) => c.category === 'classic')?.priceInr ?? showtime.startingPriceInr,
    premium: pricing.find((c) => c.category === 'premium')?.priceInr ?? showtime.startingPriceInr + 70,
    royal: pricing.find((c) => c.category === 'royal')?.priceInr ?? showtime.startingPriceInr + 150,
  };

  const rand = createPrng(hashShowtimeId(showtime.id));
  const rows: SeatRow[] = [];
  const seatById: Record<string, Seat> = {};

  // Target realistic center-heavy occupancy depending on screening availability
  const targetUnavailableRatio =
    showtime.availability === 'sold-out'
      ? 1
      : showtime.availability === 'filling-fast'
        ? 0.58
        : 0.24;

  for (let rowIndex = 0; rowIndex < geometry.rowCount; rowIndex += 1) {
    const rowLabel = ROW_LABELS[rowIndex] ?? `R${rowIndex + 1}`;
    const category = resolveRowCategory(rowIndex, geometry);
    const priceInr = priceByCategory[category];
    const seats: Seat[] = [];

    const rowCenterWeight =
      rowIndex >= Math.floor(geometry.rowCount * 0.25) &&
      rowIndex <= Math.floor(geometry.rowCount * 0.8)
        ? 1.25
        : 0.72;

    for (let seatNumber = 1; seatNumber <= geometry.seatsPerRow; seatNumber += 1) {
      const id = `${rowLabel}${seatNumber}`;
      const isAccessibleSpot =
        rowIndex === geometry.accessibleRowIndex &&
        geometry.accessibleSeatNumbers.includes(seatNumber);

      let availability: SeatAvailability = 'available';

      if (showtime.availability === 'sold-out') {
        availability = 'unavailable';
      } else if (isAccessibleSpot) {
        // Reserve explicit accessible spots in non-sold-out shows unless rare deterministic fill
        availability =
          showtime.availability === 'filling-fast' && rand() < 0.25
            ? 'unavailable'
            : 'accessible';
      } else {
        const distFromAisle = Math.abs(seatNumber - (geometry.aisleAfterSeat + 0.5));
        const centerSeatFactor = distFromAisle <= 2.5 ? 1.25 : 0.78;
        const probability = Math.min(0.86, targetUnavailableRatio * rowCenterWeight * centerSeatFactor);
        availability = rand() < probability ? 'unavailable' : 'available';
      }

      const seat: Seat = {
        id,
        label: id,
        rowLabel,
        rowIndex,
        seatNumber,
        aisleAfter: seatNumber === geometry.aisleAfterSeat,
        category,
        priceInr,
        availability,
      };

      seats.push(seat);
      seatById[id] = seat;
    }

    rows.push({
      rowLabel,
      rowIndex,
      category,
      priceInr,
      seats,
    });
  }

  // Guarantee non-sold-out shows always retain bookable capacity (>= 8 selectable seats)
  if (showtime.availability !== 'sold-out') {
    const selectableNow = Object.values(seatById).filter(isSeatSelectable);
    if (selectableNow.length < 8) {
      const candidates = rows
        .flatMap((row) => row.seats)
        .filter((seat) => !isSeatSelectable(seat));
      let restored = selectableNow.length;
      for (const candidate of candidates) {
        if (restored >= 8) break;
        candidate.availability = 'available';
        restored += 1;
      }
    }
  }

  let totalSeats = 0;
  let availableSeats = 0;
  let accessibleSeats = 0;

  for (const row of rows) {
    for (const seat of row.seats) {
      totalSeats += 1;
      if (seat.availability === 'available') {
        availableSeats += 1;
      } else if (seat.availability === 'accessible') {
        availableSeats += 1;
        accessibleSeats += 1;
      }
    }
  }

  const auditoriumName = geometryOverride?.auditoriumName || showtime.auditorium || cinema.screenSummary;

  return {
    showtimeId: showtime.id,
    cinemaId: cinema.id,
    auditoriumName,
    rowsPerScreen: geometry.rowCount,
    seatsPerRow: geometry.seatsPerRow,
    totalSeats,
    availableSeats,
    accessibleSeats,
    categories: pricing,
    rows,
    seatById,
  };
}

export function sortSeatIdsForLayout(seatIds: string[], layout: AuditoriumLayout): string[] {
  const seen = new Set<string>();
  const validSeats: Seat[] = [];

  for (const id of seatIds) {
    if (seen.has(id)) continue;
    const seat = layout.seatById[id];
    if (!seat) continue;
    seen.add(id);
    validSeats.push(seat);
  }

  validSeats.sort((a, b) => {
    if (a.rowIndex !== b.rowIndex) return a.rowIndex - b.rowIndex;
    return a.seatNumber - b.seatNumber;
  });

  return validSeats.map((s) => s.id);
}

export function getSortedSelectedSeats(
  selectedSeatIds: string[],
  layout: AuditoriumLayout,
): SelectedSeat[] {
  return sortSeatIdsForLayout(selectedSeatIds, layout)
    .map((id) => layout.seatById[id])
    .filter((seat): seat is Seat => Boolean(seat) && isSeatSelectable(seat))
    .map((seat) => ({
      id: seat.id,
      label: seat.label,
      rowLabel: seat.rowLabel,
      rowIndex: seat.rowIndex,
      seatNumber: seat.seatNumber,
      category: seat.category,
      priceInr: seat.priceInr,
      isAccessible: seat.availability === 'accessible',
    }));
}

export function toggleSeatSelection(
  currentSelectedIds: string[],
  seat: Seat,
  layout: AuditoriumLayout,
): SeatToggleResult {
  if (!isSeatSelectable(seat)) {
    return {
      nextIds: sortSeatIdsForLayout(currentSelectedIds, layout),
      reason: 'unavailable',
      seat,
    };
  }

  const normalized = sortSeatIdsForLayout(currentSelectedIds, layout);
  if (normalized.includes(seat.id)) {
    return {
      nextIds: normalized.filter((id) => id !== seat.id),
      reason: 'deselected',
      seat,
    };
  }

  if (normalized.length >= MAX_BOOKING_SEATS) {
    return {
      nextIds: normalized,
      reason: 'limit-reached',
      seat,
    };
  }

  return {
    nextIds: sortSeatIdsForLayout([...normalized, seat.id], layout),
    reason: 'selected',
    seat,
  };
}

export function calculateBookingTotals(selectedSeats: SelectedSeat[]): BookingTotals {
  const order: SeatCategory[] = ['royal', 'premium', 'classic'];
  const grouped = new Map<SeatCategory, { count: number; unitPriceInr: number; subtotalInr: number }>();

  let ticketSubtotalInr = 0;

  for (const seat of selectedSeats) {
    const safePrice = Math.max(0, Math.round(seat.priceInr));
    ticketSubtotalInr += safePrice;

    const existing = grouped.get(seat.category);
    if (existing) {
      existing.count += 1;
      existing.subtotalInr += safePrice;
    } else {
      grouped.set(seat.category, {
        count: 1,
        unitPriceInr: safePrice,
        subtotalInr: safePrice,
      });
    }
  }

  const categoryBreakdown: CategorySummaryLine[] = [];
  for (const category of order) {
    const entry = grouped.get(category);
    if (!entry) continue;
    categoryBreakdown.push({
      category,
      label: getCategoryLabel(category),
      count: entry.count,
      unitPriceInr: entry.unitPriceInr,
      subtotalInr: entry.subtotalInr,
    });
  }

  const seatCount = selectedSeats.length;
  const demoFeeInr = seatCount > 0 ? seatCount * DEMO_FEE_PER_TICKET_INR : 0;
  const totalInr = ticketSubtotalInr + demoFeeInr;

  return {
    seatCount,
    ticketSubtotalInr,
    demoFeeInr,
    totalInr,
    categoryBreakdown,
  };
}
