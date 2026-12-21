import type { DemoBookingRecord } from '../data/demoBookings.ts';
import { isPersistentBookingId, type PersistentBookingDto } from './checkoutClient.ts';

export type ScreeningTiming = 'upcoming' | 'past';

export const ACCOUNT_BOOKINGS_PAGE_SIZE = 10;

/**
 * Merges a newly fetched page of account bookings into the existing list,
 * deduplicating by `bookingId` while preserving deterministic newest-first order.
 */
export function mergeBookingsById(
  existing: readonly PersistentBookingDto[],
  incoming: readonly PersistentBookingDto[],
): PersistentBookingDto[] {
  const seen = new Set<string>();
  const merged: PersistentBookingDto[] = [];

  for (const item of existing) {
    if (!seen.has(item.bookingId)) {
      seen.add(item.bookingId);
      merged.push(item);
    }
  }

  for (const item of incoming) {
    if (!seen.has(item.bookingId)) {
      seen.add(item.bookingId);
      merged.push(item);
    }
  }

  return sortBookingsNewestFirst(merged);
}

/**
 * Defensive deterministic newest-first ordering matching the backend contract:
 * `confirmedAt DESC, bookingId DESC`.
 */
export function sortBookingsNewestFirst(
  bookings: readonly PersistentBookingDto[],
): PersistentBookingDto[] {
  return [...bookings].sort((a, b) => {
    const aMs = Date.parse(a.confirmedAt);
    const bMs = Date.parse(b.confirmedAt);
    const validA = Number.isFinite(aMs);
    const validB = Number.isFinite(bMs);

    if (validA && validB && aMs !== bMs) {
      return bMs - aMs;
    }
    if (validA !== validB) {
      return validB ? 1 : -1;
    }
    return b.bookingId.localeCompare(a.bookingId);
  });
}

/**
 * Classifies whether a booking's screening start time is still in the future
 * relative to `nowMs` (defaults to `Date.now()`).
 */
export function classifyScreeningTiming(
  showtimeStartsAtIso: string,
  nowMs: number = Date.now(),
): ScreeningTiming {
  const startMs = Date.parse(showtimeStartsAtIso);
  if (!Number.isFinite(startMs)) {
    return 'past';
  }
  return startMs > nowMs ? 'upcoming' : 'past';
}

/**
 * Filters legacy `sessionStorage` demo records to ensure persistent backend IDs
 * (`bkg-*`) are never mixed into the legacy section and duplicate IDs are removed.
 */
export function filterLegacyDemoRecords(
  records: readonly DemoBookingRecord[],
): DemoBookingRecord[] {
  const seen = new Set<string>();
  const filtered: DemoBookingRecord[] = [];
  for (const record of records) {
    if (isPersistentBookingId(record.bookingId)) continue;
    if (seen.has(record.bookingId)) continue;
    seen.add(record.bookingId);
    filtered.push(record);
  }
  return filtered;
}

/**
 * Formats an ISO timestamp in `Asia/Kolkata` (IST) for human-readable confirmation times.
 */
export function formatBookingConfirmedAtIst(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return iso;
  }
}

/**
 * Formats a seat category enum value (`CLASSIC` / `PREMIUM` / `ROYAL`) for display.
 */
export function formatSeatCategoryLabel(category: string): string {
  switch (category.toUpperCase()) {
    case 'CLASSIC':
      return 'Classic';
    case 'PREMIUM':
      return 'Premium';
    case 'ROYAL':
      return 'Royal';
    default:
      return category;
  }
}
