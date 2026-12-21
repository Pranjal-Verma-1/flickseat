import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';

export type BookingProgressStep = 'seats' | 'review' | 'confirmation';

interface BookingProgressProps {
  currentStep?: BookingProgressStep;
  bookingShowId?: string;
}

const STEPS: ReadonlyArray<{
  id: BookingProgressStep;
  number: string;
  shortLabel: string;
  label: string;
}> = [
  { id: 'seats', number: '01', shortLabel: 'Seats', label: 'Select seats' },
  { id: 'review', number: '02', shortLabel: 'Review', label: 'Review booking' },
  { id: 'confirmation', number: '03', shortLabel: 'Confirm', label: 'Confirmation' },
];

const STEP_INDEX: Record<BookingProgressStep, number> = {
  seats: 0,
  review: 1,
  confirmation: 2,
};

export function BookingProgress({
  currentStep = 'seats',
  bookingShowId,
}: BookingProgressProps) {
  const activeIndex = STEP_INDEX[currentStep];

  return (
    <nav aria-label="Booking steps" className="mb-4 sm:mb-6 print-hidden">
      <ol className="grid grid-cols-3 gap-2 sm:gap-3">
        {STEPS.map((step, index) => {
          const isCurrent = index === activeIndex;
          const isCompleted = index < activeIndex;

          // Allow navigating back only from Review -> Seats while the draft is still editable
          const canNavigateToSeats =
            currentStep === 'review' && step.id === 'seats' && Boolean(bookingShowId);

          const cardClass = isCurrent
            ? 'bg-[#FFF43B] border-[#202020] shadow-[2px_2px_0px_#202020]'
            : isCompleted
              ? 'bg-[#C5F34B]/45 border-[#202020]/35 text-[#202020]'
              : 'bg-[#F5F1E9]/90 border-[#202020]/15 text-[#202020]/55';

          const inner = (
            <>
              <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                <span
                  className={`inline-flex items-center justify-center w-5 h-5 sm:w-6 sm:h-6 rounded-full text-[10px] sm:text-[11px] font-extrabold border shrink-0 ${
                    isCurrent
                      ? 'bg-[#202020] text-[#FFF43B] border-[#202020]'
                      : isCompleted
                        ? 'bg-[#202020] text-[#C5F34B] border-[#202020]'
                        : 'bg-white/70 text-[#202020]/50 border-[#202020]/15'
                  }`}
                >
                  {isCompleted ? <Check className="w-3 h-3" aria-hidden="true" /> : step.number}
                </span>
                <span
                  className={`text-[11px] sm:text-sm font-bold tracking-tight truncate ${
                    isCurrent || isCompleted ? 'text-[#202020]' : 'text-[#202020]/55'
                  }`}
                >
                  <span className="sm:hidden">{step.shortLabel}</span>
                  <span className="hidden sm:inline">{step.label}</span>
                </span>
              </div>
              <span
                className={`hidden md:inline text-[10px] font-bold uppercase tracking-[0.08em] shrink-0 ${
                  isCurrent
                    ? 'text-[#202020]'
                    : isCompleted
                      ? 'text-[#202020]/80'
                      : 'text-[#202020]/40'
                }`}
              >
                {isCurrent ? 'Active' : isCompleted ? 'Done' : 'Next'}
              </span>
            </>
          );

          return (
            <li
              key={step.number}
              aria-current={isCurrent ? 'step' : undefined}
              className="min-w-0"
            >
              {canNavigateToSeats ? (
                <Link
                  to={`/booking/${bookingShowId}`}
                  className={`flex items-center justify-between gap-2 px-2.5 sm:px-4 py-2 sm:py-2.5 rounded-xl border transition-colors hover:bg-[#C5F34B]/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#202020] ${cardClass}`}
                >
                  {inner}
                </Link>
              ) : (
                <div
                  className={`flex items-center justify-between gap-2 px-2.5 sm:px-4 py-2 sm:py-2.5 rounded-xl border ${cardClass}`}
                >
                  {inner}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
