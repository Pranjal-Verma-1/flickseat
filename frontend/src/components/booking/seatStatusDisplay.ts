import type { Seat } from '../../data/seats.ts';

export type VisualSeatState =
  | 'selected'
  | 'accessible'
  | 'available'
  | 'held'
  | 'booked'
  | 'blocked';

export interface SeatVisualPresentation {
  state: VisualSeatState;
  selectable: boolean;
  stateLabel: string;
  dataSeatState: VisualSeatState;
}

/**
 * Resolves accessible, distinct visual semantics for each seat using authoritative
 * backend statuses (`AVAILABLE`, `HELD`, `BOOKED`, `BLOCKED`) without exposing any
 * private hold owner information.
 */
export function resolveSeatVisualPresentation(
  seat: Pick<Seat, 'availability' | 'inventoryStatus'>,
  isSelected: boolean,
): SeatVisualPresentation {
  if (seat.availability === 'unavailable') {
    const status = seat.inventoryStatus ?? 'blocked';
    if (status === 'held') {
      return {
        state: 'held',
        selectable: false,
        stateLabel: 'Held temporarily by another patron',
        dataSeatState: 'held',
      };
    }
    if (status === 'booked') {
      return {
        state: 'booked',
        selectable: false,
        stateLabel: 'Booked',
        dataSeatState: 'booked',
      };
    }
    return {
      state: 'blocked',
      selectable: false,
      stateLabel: 'Blocked / unavailable',
      dataSeatState: 'blocked',
    };
  }

  if (isSelected) {
    return {
      state: 'selected',
      selectable: true,
      stateLabel: 'Selected',
      dataSeatState: 'selected',
    };
  }

  if (seat.availability === 'accessible') {
    return {
      state: 'accessible',
      selectable: true,
      stateLabel: 'Available wheelchair accessible space',
      dataSeatState: 'accessible',
    };
  }

  return {
    state: 'available',
    selectable: true,
    stateLabel: 'Available',
    dataSeatState: 'available',
  };
}
