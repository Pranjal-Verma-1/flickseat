import { ArrowRight, Calendar } from 'lucide-react';
import { TicketCard } from '../ui/TicketCard';
import { Sticker } from '../ui/Sticker';
import { Button } from '../ui/Button';
import type { MovieDetail } from '../../types/discovery';

interface ComingSoonPanelProps {
  movie: MovieDetail;
}

export function ComingSoonPanel({ movie }: ComingSoonPanelProps) {
  return (
    <section aria-labelledby="upcoming-status-heading" className="pt-4">
      <TicketCard
        variant="sides"
        tone="white"
        elevated
        stub={
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[var(--text-secondary)]">
              <span>Planned formats:</span>
              {movie.formats.map((format) => (
                <span
                  key={format}
                  className="rounded border border-[var(--border-strong)] bg-[var(--color-warm-cream)] px-2 py-0.5 text-[var(--color-ink-black)]"
                >
                  {format}
                </span>
              ))}
            </div>

            <Button
              to="/movies"
              variant="primary"
              size="md"
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              Explore Now Showing movies
            </Button>
          </div>
        }
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.08em] text-[var(--text-muted)]">
              <Calendar className="h-4 w-4 text-[var(--color-ink-black)]" aria-hidden="true" />
              <span>Upcoming Programme · Fictional Demo Slate</span>
            </div>

            <h2
              id="upcoming-status-heading"
              className="text-[length:var(--text-h2)] font-extrabold leading-[1.1] tracking-[var(--tracking-heading)] text-[var(--color-ink-black)]"
            >
              Screenings haven&apos;t opened yet.
            </h2>

            <p className="font-serif text-base sm:text-lg leading-relaxed text-[var(--text-secondary)]">
              <strong className="font-sans font-bold text-[var(--color-ink-black)]">
                {movie.title}
              </strong>{' '}
              is part of our <span className="italic">{movie.releaseWindow}</span>. Seat bookings
              and showtimes are intentionally unavailable until the title moves into Now Showing.
            </p>
          </div>

          <Sticker tone="lavender" shape="stamp" rotation={3} className="self-start md:self-center shrink-0">
            <div className="px-1">
              <p className="text-[0.65rem] font-extrabold uppercase tracking-[0.08em]">
                Release Window
              </p>
              <p className="mt-0.5 text-sm font-extrabold">{movie.releaseLabel}</p>
            </div>
          </Sticker>
        </div>
      </TicketCard>
    </section>
  );
}
