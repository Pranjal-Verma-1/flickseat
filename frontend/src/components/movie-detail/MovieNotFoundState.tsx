import { ArrowLeft, Film } from 'lucide-react';
import { TicketCard } from '../ui/TicketCard';
import { Sticker } from '../ui/Sticker';
import { Button } from '../ui/Button';

interface MovieNotFoundStateProps {
  slug?: string;
}

export function MovieNotFoundState({ slug }: MovieNotFoundStateProps) {
  return (
    <div className="mx-auto max-w-2xl py-10 sm:py-16">
      <TicketCard
        variant="sides"
        tone="white"
        elevated
        stub={
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-bold text-[var(--text-muted)]">
            <span>Programme Lookup · Not Found</span>
            <span className="font-serif italic">Try exploring our 9 demo reels</span>
          </div>
        }
      >
        <div className="flex flex-col items-center text-center py-4">
          <Sticker tone="yellow" shape="ticket" rotation={-2}>
            <span className="text-xs font-extrabold uppercase tracking-[0.06em]">
              Reel Not Found
            </span>
          </Sticker>

          <h1 className="mt-6 text-[length:var(--text-h2)] font-extrabold leading-[1.08] tracking-[var(--tracking-heading)] text-[var(--color-ink-black)]">
            That title isn&apos;t in our programme.
          </h1>

          <p className="mt-3 font-serif text-base sm:text-lg text-[var(--text-secondary)] max-w-md">
            We couldn&apos;t locate a screening matching{' '}
            <code className="rounded bg-[var(--color-warm-cream)] px-2 py-0.5 font-sans text-sm font-bold text-[var(--color-ink-black)]">
              {slug ?? 'this reel'}
            </code>
            .
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Button
              to="/movies"
              variant="yellow"
              size="md"
              leftIcon={<Film className="h-4 w-4" />}
            >
              Browse all movies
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
