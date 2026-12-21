import { ArrowLeft, MapPin } from 'lucide-react';
import { TicketCard } from '../ui/TicketCard';
import { Sticker } from '../ui/Sticker';
import { Button } from '../ui/Button';

interface CinemaNotFoundStateProps {
  slug?: string;
}

export function CinemaNotFoundState({ slug }: CinemaNotFoundStateProps) {
  return (
    <div className="mx-auto max-w-2xl py-10 sm:py-16">
      <TicketCard
        variant="sides"
        tone="white"
        elevated
        stub={
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-bold text-[var(--text-muted)]">
            <span>Venue Lookup · Not Found</span>
            <span className="font-serif italic">Try exploring our 3 demo houses</span>
          </div>
        }
      >
        <div className="flex flex-col items-center text-center py-4">
          <Sticker tone="lavender" shape="ticket" rotation={-2}>
            <span className="text-xs font-extrabold uppercase tracking-[0.06em]">
              Venue Not Found
            </span>
          </Sticker>

          <h1 className="mt-6 text-[length:var(--text-h2)] font-extrabold leading-[1.08] tracking-[var(--tracking-heading)] text-[var(--color-ink-black)]">
            We couldn&apos;t find that screening room.
          </h1>

          <p className="mt-3 font-serif text-base sm:text-lg text-[var(--text-secondary)] max-w-md">
            There is no venue matching{' '}
            <code className="rounded bg-[var(--color-warm-cream)] px-2 py-0.5 font-sans text-sm font-bold text-[var(--color-ink-black)]">
              {slug ?? 'this cinema'}
            </code>{' '}
            in the FlickSeat directory.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Button
              to="/cinemas"
              variant="yellow"
              size="md"
              leftIcon={<MapPin className="h-4 w-4" />}
            >
              Browse all cinemas
            </Button>
            <Button
              to="/"
              variant="outline"
              size="md"
              leftIcon={<ArrowLeft className="h-4 w-4" />}
            >
              Back to lobby
            </Button>
          </div>
        </div>
      </TicketCard>
    </div>
  );
}
