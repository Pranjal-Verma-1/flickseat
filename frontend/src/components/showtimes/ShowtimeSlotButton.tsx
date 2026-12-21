import { Link } from 'react-router-dom';
import { Ticket } from 'lucide-react';
import { cn } from '../../lib/cn';
import type { PublicShowtime } from '../../types/discovery';

interface ShowtimeSlotButtonProps {
  show: PublicShowtime;
  contextLabel: string;
}

/**
 * Shared accessible showtime control used across both Movie Details and Cinema Details.
 * Relies authoritatively on backend `elapsed`, `availability`, and `bookable` flags.
 */
export function ShowtimeSlotButton({ show, contextLabel }: ShowtimeSlotButtonProps) {
  const elapsed = show.elapsed;
  const soldOut = show.availability === 'sold-out';
  const fillingFast = show.availability === 'filling-fast';
  const displayPriceInr = show.startingAvailablePriceInr ?? show.startingPriceInr;

  if (elapsed) {
    return (
      <button
        type="button"
        disabled
        aria-label={`${show.timeLabel}, ${show.format} (${show.auditorium}) at ${contextLabel}, Elapsed`}
        className="min-h-12 min-w-[134px] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--color-warm-cream)]/75 px-3.5 py-2 text-left text-[var(--text-secondary)] cursor-not-allowed opacity-85"
      >
        <span className="block text-sm font-extrabold">{show.timeLabel}</span>
        <span className="mt-0.5 block text-[0.6875rem] font-bold uppercase tracking-[0.04em] text-[var(--text-muted)]">
          {show.format} · {show.auditorium} · Elapsed
        </span>
      </button>
    );
  }

  if (soldOut || !show.bookable) {
    return (
      <button
        type="button"
        disabled
        aria-label={`${show.timeLabel}, ${show.format} (${show.auditorium}) at ${contextLabel}, Sold out`}
        className="min-h-12 min-w-[134px] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--color-paper-beige)]/65 px-3.5 py-2 text-left text-[var(--text-muted)] cursor-not-allowed opacity-75"
      >
        <span className="block text-sm font-extrabold line-through">{show.timeLabel}</span>
        <span className="mt-0.5 block text-[0.6875rem] font-bold uppercase tracking-[0.04em]">
          {show.format} · {show.auditorium} · {soldOut ? 'Sold out' : 'Unavailable'}
        </span>
      </button>
    );
  }

  return (
    <Link
      to={`/booking/${show.id}`}
      data-showtime-id={show.id}
      aria-label={`Select ${show.timeLabel} ${show.format} in ${show.auditorium} (${contextLabel}), ${displayPriceInr !== null ? `₹${displayPriceInr}` : 'Open'}, ${fillingFast ? 'Filling fast' : 'Available'}`}
      className={cn(
        'group min-h-12 min-w-[144px] rounded-[10px] border px-3.5 py-2 text-left transition-[transform,background-color,border-color] duration-150 hover:-translate-y-0.5',
        fillingFast
          ? 'border-[var(--color-ink-black)]/40 bg-[var(--color-cinema-yellow)]/35 hover:bg-[var(--color-cinema-yellow)] hover:border-[var(--color-ink-black)]'
          : 'border-[var(--border-strong)] bg-[var(--color-warm-cream)]/60 hover:bg-[var(--color-cinema-yellow)] hover:border-[var(--color-ink-black)]',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-extrabold text-[var(--color-ink-black)]">
          {show.timeLabel}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          {fillingFast ? (
            <span className="rounded bg-[#FFF43B] border border-[#202020]/30 px-1.5 py-0.5 text-[10px] font-extrabold text-[#202020]">
              Filling fast
            </span>
          ) : null}
          <Ticket
            className="h-3.5 w-3.5 text-[var(--color-ink-black)]/65 group-hover:text-[var(--color-ink-black)]"
            aria-hidden="true"
          />
        </div>
      </div>

      <div className="mt-0.5 flex items-center justify-between gap-2 text-[0.6875rem] font-bold">
        <span className="text-[var(--text-secondary)]">
          {displayPriceInr !== null ? `${show.format} · ₹${displayPriceInr}` : show.format}
        </span>
        <span className="text-[var(--text-muted)] truncate max-w-[140px]">
          {show.auditorium}
        </span>
      </div>
    </Link>
  );
}
