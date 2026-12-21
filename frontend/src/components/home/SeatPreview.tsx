import { useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '../../lib/cn';

const ROWS = ['A', 'B', 'C', 'D', 'E'] as const;
const COLS = [1, 2, 3, 4, 5, 6] as const;
const INITIAL_SELECTED = ['C3', 'C4'] as const;
const UNAVAILABLE_SEATS = new Set(['A1', 'A2', 'B5', 'C1', 'C6', 'D4', 'E2', 'E3']);
const MAX_SEATS = 4;

export function SeatPreview() {
  const [selectedSeats, setSelectedSeats] = useState<string[]>([...INITIAL_SELECTED]);
  const [limitNotice, setLimitNotice] = useState(false);

  const toggleSeat = (seatId: string) => {
    if (UNAVAILABLE_SEATS.has(seatId)) return;

    setSelectedSeats((prev) => {
      if (prev.includes(seatId)) {
        setLimitNotice(false);
        return prev.filter((id) => id !== seatId);
      }
      if (prev.length >= MAX_SEATS) {
        setLimitNotice(true);
        return prev;
      }
      setLimitNotice(false);
      return [...prev, seatId].sort();
    });
  };

  const handleReset = () => {
    setSelectedSeats([...INITIAL_SELECTED]);
    setLimitNotice(false);
  };

  const isDefaultState =
    selectedSeats.length === INITIAL_SELECTED.length &&
    INITIAL_SELECTED.every((seat) => selectedSeats.includes(seat));

  return (
    <div
      id="seat-preview"
      className="rounded-[14px] border border-[var(--border-subtle)] bg-white p-4 sm:p-6 shadow-[var(--shadow-paper-lg)]"
    >
      {/* Top Demo Header */}
      <div className="flex items-start justify-between gap-2.5 border-b border-dashed border-[var(--border-strong)] pb-3.5">
        <div className="min-w-0">
          <p className="text-[0.65rem] sm:text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-[var(--text-muted)]">
            Interactive Preview · Demo
          </p>
          <p className="text-sm sm:text-base font-extrabold text-[var(--color-ink-black)] truncate">
            Last Matinee · Hall 04
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          disabled={isDefaultState && !limitNotice}
          aria-label="Reset preview"
          className="inline-flex shrink-0 min-h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--color-warm-cream)] px-2.5 sm:px-3 py-1.5 text-xs font-bold text-[var(--color-ink-black)] transition-colors hover:bg-[var(--color-paper-beige)] disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Reset preview</span>
          <span className="sm:hidden">Reset</span>
        </button>
      </div>

      {/* Screen Indicator */}
      <div className="mt-4 mb-5 flex flex-col items-center">
        <div
          aria-hidden="true"
          className="h-2 w-4/5 max-w-[260px] rounded-t-full bg-[var(--color-ink-black)]"
        />
        <span className="mt-1.5 text-[0.6875rem] font-extrabold uppercase tracking-[0.14em] text-[var(--text-muted)]">
          Screen · 70mm Projector
        </span>
      </div>

      {/* 5-Row Seat Matrix */}
      <div
        role="group"
        aria-label="Interactive cinema seating map preview"
        className="flex flex-col items-center gap-2"
      >
        {ROWS.map((row) => (
          <div key={row} className="flex items-center gap-1.5 sm:gap-2">
            <span
              aria-hidden="true"
              className="w-4 text-right text-[0.7rem] font-extrabold text-[var(--text-muted)] select-none"
            >
              {row}
            </span>

            <div className="flex items-center gap-1.5 sm:gap-2">
              {COLS.map((col) => {
                const seatId = `${row}${col}`;
                const isUnavailable = UNAVAILABLE_SEATS.has(seatId);
                const isSelected = selectedSeats.includes(seatId);
                const statusLabel = isUnavailable
                  ? 'Unavailable'
                  : isSelected
                    ? 'Selected'
                    : 'Available';

                return (
                  <motion.button
                    key={seatId}
                    type="button"
                    disabled={isUnavailable}
                    aria-pressed={!isUnavailable ? isSelected : undefined}
                    aria-label={`Row ${row} Seat ${col}, ${statusLabel}`}
                    onClick={() => toggleSeat(seatId)}
                    whileTap={!isUnavailable ? { scale: 0.92 } : undefined}
                    transition={{ duration: 0.14 }}
                    className={cn(
                      'inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-[7px] text-[0.6875rem] font-extrabold transition-[background-color,border-color,transform] duration-150 select-none',
                      col === 3 && 'mr-2 sm:mr-3',
                      isUnavailable &&
                        'bg-[#EAE4D8] border border-[rgba(32,32,32,0.22)] text-[#5C5852] cursor-not-allowed',
                      !isUnavailable &&
                        !isSelected &&
                        'bg-[var(--color-warm-cream)] border border-[var(--border-strong)] text-[var(--color-ink-black)] hover:border-[var(--color-ink-black)] hover:bg-white cursor-pointer',
                      isSelected &&
                        'bg-[var(--color-cinema-yellow)] border-2 border-[var(--color-ink-black)] text-[var(--color-ink-black)] shadow-[0_2px_0_var(--color-ink-black)] cursor-pointer',
                    )}
                  >
                    {isUnavailable ? (
                      <X className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <span>{seatId}</span>
                    )}
                  </motion.button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Legend */}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-xs text-[var(--text-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-block h-3.5 w-3.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--color-warm-cream)]"
          />
          Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-block h-3.5 w-3.5 rounded-[4px] border-2 border-[var(--color-ink-black)] bg-[var(--color-cinema-yellow)]"
          />
          Selected
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-[4px] border border-[rgba(32,32,32,0.22)] bg-[#EAE4D8]"
          >
            <X className="h-2.5 w-2.5 text-[#5C5852]" />
          </span>
          Unavailable
        </span>
      </div>

      {/* Instant Selection Status & Limit Notice */}
      <div
        aria-live="polite"
        className="mt-4 rounded-[10px] bg-[var(--color-warm-cream)] px-3.5 py-2.5 border border-[var(--border-subtle)] flex flex-col gap-1"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
          <span className="font-extrabold text-[var(--color-ink-black)]">
            {selectedSeats.length} of {MAX_SEATS} seats selected
          </span>
          <span className="font-serif italic text-[var(--text-secondary)]">
            {selectedSeats.length > 0 ? selectedSeats.join(', ') : 'Tap any available seat'}
          </span>
        </div>

        {limitNotice && (
          <p className="text-xs font-semibold text-[#991B1B]">
            Demo preview allows up to 4 seats at once. Deselect a seat or reset preview.
          </p>
        )}
      </div>
    </div>
  );
}
