import { Accessibility, Ban, Clock, RefreshCw, RotateCcw, X } from 'lucide-react';
import {
  isSeatSelectable,
  MAX_BOOKING_SEATS,
  type AuditoriumLayout,
  type Seat,
} from '../../data/seats';
import { resolveSeatVisualPresentation } from './seatStatusDisplay';

interface SeatMapProps {
  layout: AuditoriumLayout;
  selectedSeatIds: string[];
  statusMessage: string;
  limitWarning: boolean;
  isRefreshing?: boolean;
  onRefreshSeats?: () => void;
  onToggleSeat: (seat: Seat) => void;
  onClearSelection: () => void;
}

export function SeatMap({
  layout,
  selectedSeatIds,
  statusMessage,
  limitWarning,
  isRefreshing = false,
  onRefreshSeats,
  onToggleSeat,
  onClearSelection,
}: SeatMapProps) {
  const selectedSet = new Set(selectedSeatIds);

  return (
    <section
      aria-labelledby="seat-map-heading"
      className="scroll-mt-28 bg-white border border-[#202020]/15 rounded-2xl p-4 sm:p-6 shadow-[0_8px_24px_rgba(32,32,32,0.05)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h2
            id="seat-map-heading"
            className="text-base sm:text-lg font-bold tracking-tight text-[#202020]"
          >
            Auditorium Seating — {layout.auditoriumName}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
            Select up to {MAX_BOOKING_SEATS} seats. Screen is at the top of the chart.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onRefreshSeats ? (
            <button
              type="button"
              disabled={isRefreshing}
              onClick={onRefreshSeats}
              className="scroll-mt-28 inline-flex items-center gap-1.5 px-3.5 py-2 min-h-11 rounded-lg border border-[#202020]/20 bg-white text-xs font-bold text-[#202020] hover:bg-[#F5F1E9] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              {isRefreshing ? 'Refreshing…' : 'Refresh seats'}
            </button>
          ) : null}

          {selectedSeatIds.length > 0 ? (
            <button
              type="button"
              onClick={onClearSelection}
              className="scroll-mt-28 inline-flex items-center gap-1.5 px-3.5 py-2 min-h-11 rounded-lg border border-[#202020]/20 bg-[#F5F1E9] text-xs font-bold text-[#202020] hover:bg-[#E5DDCF] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Clear selection ({selectedSeatIds.length})
            </button>
          ) : null}
        </div>
      </div>

      {/* Live status & 6-seat cap feedback */}
      <div className="mb-4 min-h-[1.5rem]">
        <p
          aria-live="polite"
          role="status"
          className={`text-xs sm:text-sm font-medium px-3 py-2 rounded-lg border transition-colors ${
            limitWarning
              ? 'bg-[#FFF43B]/45 border-[#202020] text-[#202020] font-semibold'
              : 'bg-[#F5F1E9]/80 border-[#202020]/10 text-[var(--text-secondary)]'
          }`}
        >
          {statusMessage}
        </p>
      </div>

      {/* Curved Screen Indicator with subtle projection depth */}
      <div className="mb-7 px-2" aria-hidden="true">
        <div className="max-w-lg mx-auto text-center">
          <div className="relative pt-2">
            <svg
              viewBox="0 0 400 32"
              className="w-full h-7 overflow-visible"
              fill="none"
            >
              <defs>
                <linearGradient id="fs-screen-glow" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#B6A2F5" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#B6A2F5" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d="M18 16 Q200 2 382 16 L362 31 Q200 19 38 31 Z"
                fill="url(#fs-screen-glow)"
              />
              <path
                d="M12 16 Q200 0 388 16"
                stroke="#202020"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <path
                d="M28 19 Q200 6 372 19"
                stroke="#FFF43B"
                strokeWidth="2"
                strokeLinecap="round"
                opacity="0.9"
              />
            </svg>
          </div>
          <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#202020]/70 mt-1">
            All Eyes This Way · Screen
          </p>
        </div>
      </div>

      {/* Contained horizontal scroll region so narrow viewports never break page width or shrink touch targets */}
      {layout.seatsPerRow >= 10 ? (
        <p className="sm:hidden text-[11px] font-medium text-[var(--text-secondary)] mb-2 text-center">
          Swipe or scroll the chart sideways to view all seats
        </p>
      ) : null}
      <div className="relative">
        {layout.seatsPerRow >= 10 ? (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none sm:hidden absolute inset-y-0 left-0 w-4 z-10 bg-gradient-to-r from-white/90 to-transparent rounded-l-xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none sm:hidden absolute inset-y-0 right-0 w-4 z-10 bg-gradient-to-l from-white/90 to-transparent rounded-r-xl"
            />
          </>
        ) : null}
        <div
          role="region"
          aria-label="Interactive cinema auditorium seat map"
          tabIndex={0}
          className="overflow-x-auto overscroll-x-contain pb-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#202020] rounded-xl"
        >
        <div className="min-w-max mx-auto flex flex-col gap-5 px-1">
          {(['classic', 'premium', 'royal'] as const).map((tierKey) => {
            const tierRows = layout.rows.filter((row) => row.category === tierKey);
            if (tierRows.length === 0) return null;
            const tierPricing = layout.categories.find((c) => c.category === tierKey);

            return (
              <div key={tierKey} className="space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-4 border-b border-dashed border-[#202020]/18 pb-1.5 px-1">
                  <span className="text-xs font-extrabold uppercase tracking-[0.1em] text-[#202020]">
                    {tierPricing?.label ?? tierKey} · ₹{tierPricing?.priceInr ?? tierRows[0].priceInr}
                  </span>
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                    {tierPricing?.description}
                  </span>
                </div>

                <div className="space-y-2" role="group" aria-label={`${tierPricing?.label ?? tierKey} seating rows`}>
                  {tierRows.map((row) => (
                    <div
                      key={row.rowLabel}
                      className="flex items-center justify-center gap-1.5 sm:gap-2"
                    >
                      <span
                        className="w-6 text-center text-[11px] font-extrabold text-[var(--text-secondary)] select-none shrink-0"
                        aria-hidden="true"
                      >
                        {row.rowLabel}
                      </span>

                      <div className="flex items-center gap-1.5 sm:gap-2">
                        {row.seats.map((seat) => {
                          const selectable = isSeatSelectable(seat);
                          const isSelected = selectedSet.has(seat.id);
                          const visual = resolveSeatVisualPresentation(seat, isSelected);

                          const accessibleName = `Row ${seat.rowLabel} Seat ${seat.seatNumber}, ${tierPricing?.label ?? seat.category}, ₹${seat.priceInr}, ${visual.stateLabel}`;

                          const seatStyleClass =
                            visual.state === 'held'
                              ? 'bg-[#EFEAFF]/75 border-[1.5px] border-dashed border-[#6D4AFF]/60 text-[#4C1D95] cursor-not-allowed'
                              : visual.state === 'booked'
                                ? 'bg-[#D8D0C2] border border-[#202020]/30 text-[#202020]/55 cursor-not-allowed'
                                : visual.state === 'blocked'
                                  ? 'bg-[#E5DDCF] border border-[#202020]/18 text-[#202020]/40 cursor-not-allowed'
                                  : visual.state === 'selected'
                                    ? 'bg-[#FFF43B] border-2 border-[#202020] text-[#202020] font-extrabold shadow-[2px_2px_0px_#202020] -translate-y-0.5 cursor-pointer'
                                    : visual.state === 'accessible'
                                      ? 'bg-[#EFEAFF] border-[1.5px] border-[#202020]/45 text-[#202020] hover:border-[#202020] hover:bg-[#E4DBFF] cursor-pointer'
                                      : 'bg-[#FAF8F4] border-[1.5px] border-[#202020]/30 text-[#202020] hover:border-[#202020] hover:bg-[#FFFDF4] cursor-pointer';

                          return (
                            <div
                              key={seat.id}
                              className={seat.aisleAfter ? 'mr-3.5 sm:mr-6' : undefined}
                            >
                              <button
                                type="button"
                                disabled={!selectable}
                                aria-pressed={selectable ? isSelected : undefined}
                                aria-label={accessibleName}
                                data-seat-id={seat.id}
                                data-seat-code={seat.label}
                                data-seat-state={visual.dataSeatState}
                                onClick={() => onToggleSeat(seat)}
                                className={`relative inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-lg text-[11px] font-bold scroll-mt-28 scroll-mb-24 lg:scroll-mb-0 transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#202020] ${seatStyleClass}`}
                              >
                                {visual.state === 'held' ? (
                                  <Clock className="w-3.5 h-3.5 text-[#4C1D95]" aria-hidden="true" />
                                ) : visual.state === 'booked' ? (
                                  <X className="w-3.5 h-3.5 text-[#202020]/60" aria-hidden="true" />
                                ) : visual.state === 'blocked' ? (
                                  <Ban className="w-3.5 h-3.5 text-[#202020]/45" aria-hidden="true" />
                                ) : visual.state === 'accessible' ? (
                                  <span className="flex flex-col items-center leading-none">
                                    <Accessibility className="w-3 h-3 mb-0.5" aria-hidden="true" />
                                    <span className="text-[9px] font-extrabold">{seat.seatNumber}</span>
                                  </span>
                                ) : (
                                  <span>{seat.seatNumber}</span>
                                )}
                                {isSelected ? (
                                  <span
                                    aria-hidden="true"
                                    className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#202020] border border-[#FFF43B]"
                                  />
                                ) : null}
                              </button>
                            </div>
                          );
                        })}
                      </div>

                      <span
                        className="w-6 text-center text-[11px] font-extrabold text-[var(--text-secondary)] select-none shrink-0"
                        aria-hidden="true"
                      >
                        {row.rowLabel}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        </div>
      </div>

      {/* Availability Legend */}
      <div
        aria-label="Seat availability legend"
        className="mt-5 pt-4 border-t border-[#202020]/12 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--text-secondary)]"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="inline-flex items-center gap-2">
            <span className="w-5 h-5 rounded border-[1.5px] border-[#202020]/30 bg-[#FAF8F4] inline-block" aria-hidden="true" />
            Available
          </span>
          <span className="inline-flex items-center gap-2 font-semibold text-[#202020]">
            <span className="relative w-5 h-5 rounded border-2 border-[#202020] bg-[#FFF43B] inline-block shadow-[1px_1px_0px_#202020]" aria-hidden="true" />
            Selected
          </span>
          {layout.accessibleSeats > 0 ? (
            <span className="inline-flex items-center gap-2">
              <span className="w-5 h-5 rounded border-[1.5px] border-[#202020]/45 bg-[#EFEAFF] inline-flex items-center justify-center" aria-hidden="true">
                <Accessibility className="w-3 h-3 text-[#202020]" />
              </span>
              Accessible
            </span>
          ) : null}
          <span className="inline-flex items-center gap-2">
            <span className="w-5 h-5 rounded border-[1.5px] border-dashed border-[#6D4AFF]/60 bg-[#EFEAFF]/75 inline-flex items-center justify-center" aria-hidden="true">
              <Clock className="w-3 h-3 text-[#4C1D95]" />
            </span>
            Held
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-5 h-5 rounded border border-[#202020]/30 bg-[#D8D0C2] inline-flex items-center justify-center" aria-hidden="true">
              <X className="w-3 h-3 text-[#202020]/60" />
            </span>
            Booked
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-5 h-5 rounded border border-[#202020]/18 bg-[#E5DDCF] inline-flex items-center justify-center" aria-hidden="true">
              <Ban className="w-3 h-3 text-[#202020]/45" />
            </span>
            Blocked
          </span>
        </div>

        <span className="text-[11px] font-medium">
          Live database availability · Max {MAX_BOOKING_SEATS} seats per hold
        </span>
      </div>
    </section>
  );
}
