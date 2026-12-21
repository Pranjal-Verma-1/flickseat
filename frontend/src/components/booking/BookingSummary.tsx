import { ArrowRight, RotateCcw, Ticket, X } from 'lucide-react';
import { Button } from '../ui/Button';
import { TicketCard } from '../ui/TicketCard';
import type { DemoCinema } from '../../data/cinemas';
import type { MovieListing } from '../../data/movies';
import {
  DEMO_FEE_PER_TICKET_INR,
  MAX_BOOKING_SEATS,
  type BookingTotals,
  type SelectedSeat,
} from '../../data/seats';
import type { IstDateOption } from '../../types/discovery';
import type { DemoShowtime } from '../../data/showtimes';

interface BookingSummaryProps {
  movie: MovieListing;
  cinema: DemoCinema;
  showtime: DemoShowtime;
  dateMeta?: IstDateOption;
  auditoriumName: string;
  selectedSeats: SelectedSeat[];
  totals: BookingTotals;
  isCheckingContinue?: boolean;
  disableContinue?: boolean;
  ctaLabel?: string;
  pendingLabel?: string;
  onRemoveSeat: (seatId: string) => void;
  onClearSelection: () => void;
  onContinue: () => void;
}

export function BookingSummary({
  movie,
  cinema,
  showtime,
  dateMeta,
  auditoriumName,
  selectedSeats,
  totals,
  isCheckingContinue = false,
  disableContinue = false,
  ctaLabel,
  pendingLabel,
  onRemoveSeat,
  onClearSelection,
  onContinue,
}: BookingSummaryProps) {
  const hasSeats = totals.seatCount > 0;
  const dateDisplay = dateMeta
    ? `${dateMeta.relativeLabel ? `${dateMeta.relativeLabel}, ` : ''}${dateMeta.fullLabel}`
    : showtime.dateKey;

  return (
    <aside aria-label="Booking summary" className="lg:sticky lg:top-28">
      <TicketCard
        variant="sides"
        notchSize="md"
        tone="white"
        elevated
        className="border border-[#202020]/15"
        stub={
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-[var(--text-secondary)]">Estimated total</span>
              <span
                data-testid="booking-total"
                className="text-2xl font-extrabold tracking-tight text-[#202020]"
              >
                ₹{totals.totalInr}
              </span>
            </div>

            <Button
              variant="yellow"
              size="lg"
              fullWidth
              disabled={!hasSeats || isCheckingContinue || disableContinue}
              onClick={onContinue}
              rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
            >
              {isCheckingContinue
                ? (pendingLabel ?? 'Holding seats…')
                : hasSeats
                  ? (ctaLabel ?? `Continue (${totals.seatCount} ${totals.seatCount === 1 ? 'seat' : 'seats'})`)
                  : 'Select seats to continue'}
            </Button>

            <p className="text-[11px] leading-relaxed text-[var(--text-secondary)] text-center">
              Seats are only reserved once confirmed by the server. Demo checkout — no payment collected.
            </p>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                Ticket Summary
              </p>
              <h2 className="text-lg font-bold tracking-tight text-[#202020] mt-0.5">
                {movie.title}
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {cinema.name} · {auditoriumName}
              </p>
              <p className="text-xs font-medium text-[#202020] mt-1">
                {dateDisplay} · {showtime.timeLabel} IST · {showtime.format}
              </p>
            </div>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#F5F1E9] border border-[#202020]/15 shrink-0">
              <Ticket className="w-4 h-4 text-[#202020]" aria-hidden="true" />
            </span>
          </div>

          <div className="border-t border-dashed border-[#202020]/20 pt-3.5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-bold uppercase tracking-[0.08em] text-[#202020]">
                Selected Seats ({totals.seatCount}/{MAX_BOOKING_SEATS})
              </span>
              {hasSeats ? (
                <button
                  type="button"
                  onClick={onClearSelection}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)] hover:text-[#202020] underline underline-offset-4 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  Clear
                </button>
              ) : null}
            </div>

            {hasSeats ? (
              <div className="flex flex-wrap gap-1.5" data-testid="selected-seat-chips">
                {selectedSeats.map((seat) => (
                  <button
                    key={seat.id}
                    type="button"
                    onClick={() => onRemoveSeat(seat.id)}
                    aria-label={`Remove seat ${seat.label} (${seat.category}, ₹${seat.priceInr})`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[34px] rounded-md bg-[#FFF43B] border border-[#202020] text-xs font-extrabold text-[#202020] hover:bg-[#f6ea2b] transition-colors cursor-pointer"
                  >
                    <span>{seat.label}</span>
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--text-secondary)] bg-[#F5F1E9]/80 rounded-lg px-3 py-2.5 border border-[#202020]/10">
                Tap available seats on the seating chart to add up to {MAX_BOOKING_SEATS} seats.
              </p>
            )}
          </div>

          <div className="border-t border-dashed border-[#202020]/20 pt-3.5 space-y-2 text-xs sm:text-sm">
            {totals.categoryBreakdown.map((line) => (
              <div key={line.category} className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)]">
                  {line.count} × {line.label} (₹{line.unitPriceInr})
                </span>
                <span className="font-semibold text-[#202020]">₹{line.subtotalInr}</span>
              </div>
            ))}

            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--text-secondary)]">Ticket subtotal</span>
              <span className="font-semibold text-[#202020]" data-testid="ticket-subtotal">
                ₹{totals.ticketSubtotalInr}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[var(--text-secondary)]">
                Illustrative demo fee ({totals.seatCount > 0 ? `₹${DEMO_FEE_PER_TICKET_INR}/seat` : '₹0'})
              </span>
              <span className="font-semibold text-[#202020]">₹{totals.demoFeeInr}</span>
            </div>
          </div>
        </div>
      </TicketCard>
    </aside>
  );
}

interface MobileBookingBarProps {
  selectedSeats: SelectedSeat[];
  totals: BookingTotals;
  isCheckingContinue?: boolean;
  disableContinue?: boolean;
  ctaLabel?: string;
  pendingLabel?: string;
  onContinue: () => void;
}

export function MobileBookingBar({
  selectedSeats,
  totals,
  isCheckingContinue = false,
  disableContinue = false,
  ctaLabel,
  pendingLabel,
  onContinue,
}: MobileBookingBarProps) {
  const hasSeats = totals.seatCount > 0;

  return (
    <div
      role="region"
      aria-label="Quick booking summary bar"
      className="lg:hidden sticky bottom-0 inset-x-0 z-30 mt-6 bg-[#FFFDF8] border-t-2 border-[#202020] shadow-[0_-6px_20px_rgba(32,32,32,0.12)]"
      style={{
        paddingTop: '0.75rem',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'max(1rem, env(safe-area-inset-left, 0px))',
        paddingRight: 'max(1rem, env(safe-area-inset-right, 0px))',
      }}
    >
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-secondary)] truncate">
            {hasSeats
              ? `${totals.seatCount} ${totals.seatCount === 1 ? 'seat' : 'seats'} · ${selectedSeats.map((s) => s.label).join(', ')}`
              : 'No seats selected'}
          </p>
          <p
            className="flex items-baseline gap-1.5 whitespace-nowrap"
            data-testid="mobile-booking-total"
          >
            <span className="text-lg font-extrabold tracking-tight text-[#202020]">
              ₹{totals.totalInr}
            </span>
            <span className="text-[11px] font-medium text-[var(--text-secondary)]">
              demo
            </span>
          </p>
        </div>

        <Button
          variant="yellow"
          size="md"
          disabled={!hasSeats || isCheckingContinue || disableContinue}
          onClick={onContinue}
          className="shrink-0"
          rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
        >
          {isCheckingContinue ? (pendingLabel ?? 'Holding…') : (ctaLabel ?? 'Continue')}
        </Button>
      </div>
    </div>
  );
}
