import { Link } from 'react-router-dom';
import { Film, Ticket } from 'lucide-react';
import { Container } from '../ui/Container';

export function AnnouncementBar() {
  return (
    <div className="print-hidden bg-[var(--color-ink-black)] text-white text-[0.8125rem] leading-tight">
      <Container className="flex min-h-10 items-center justify-between gap-4 py-2">
        {/* Left subtle brand marker */}
        <div className="hidden md:flex items-center gap-2 text-white/75 font-medium shrink-0">
          <Film className="h-3.5 w-3.5 text-[var(--color-cinema-yellow)]" aria-hidden="true" />
          <span>Your seat. Your story.</span>
        </div>

        {/* Center announcement */}
        <p className="mx-auto md:mx-0 text-center text-white/95 text-[0.75rem] sm:text-[0.8125rem] leading-snug">
          <span className="font-serif italic text-white/85 mr-1.5">
            Good stories deserve the big screen.
          </span>
          <Link
            to="/movies"
            className="font-semibold text-[var(--color-cinema-yellow)] underline underline-offset-4 decoration-white/40 hover:decoration-[var(--color-cinema-yellow)] transition-colors whitespace-nowrap"
          >
            Explore movies
          </Link>
        </p>

        {/* Right utility links (shown on >= sm; mobile accesses via menu drawer) */}
        <div className="hidden sm:flex items-center gap-4 shrink-0">
          <Link
            to="/my-bookings"
            className="inline-flex items-center gap-1.5 font-medium text-white/90 hover:text-[var(--color-cinema-yellow)] transition-colors"
          >
            <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
            <span>My Bookings</span>
          </Link>
        </div>
      </Container>
    </div>
  );
}
