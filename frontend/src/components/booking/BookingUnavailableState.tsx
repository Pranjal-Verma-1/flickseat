import { ArrowRight, RotateCcw } from 'lucide-react';
import { Button } from '../ui/Button';
import { Sticker } from '../ui/Sticker';
import { TicketCard } from '../ui/TicketCard';
import type { BackendIneligibleReason } from '../../data/bookingBackendBridge';
import type { DemoCinema } from '../../data/cinemas';
import type { MovieListing } from '../../data/movies';
import type { DemoShowtime } from '../../data/showtimes';

interface BookingUnavailableStateProps {
  reason: BackendIneligibleReason;
  showId?: string;
  detailMessage?: string;
  movie?: MovieListing;
  cinema?: DemoCinema;
  showtime?: DemoShowtime;
  onRetry?: () => void;
}

const STATE_COPY: Record<
  BackendIneligibleReason,
  {
    sticker: string;
    tone: 'yellow' | 'lavender' | 'lime' | 'black';
    title: string;
    description: string;
  }
> = {
  'not-found': {
    sticker: 'Missing reel',
    tone: 'lavender',
    title: 'This screening could not be found.',
    description:
      'The screening identifier may be outdated or invalid. Pick an active screening from a movie or cinema programme page.',
  },
  'legacy-alias': {
    sticker: 'Retired link',
    tone: 'lavender',
    title: 'This legacy sample link has been retired.',
    description:
      'FlickSeat resolves screenings strictly by live canonical showtime ID rather than substituting another showtime. Choose an active slot from Movies or Cinemas.',
  },
  'missing-inventory': {
    sticker: 'Inventory missing',
    tone: 'lavender',
    title: 'Seat inventory is unavailable for this screening.',
    description:
      'Authoritative database seat inventory has not been initialized or completed for this screening yet. Retry or choose another screening.',
  },
  elapsed: {
    sticker: 'Reel started',
    tone: 'yellow',
    title: 'This showtime has already started.',
    description:
      'Same-day screenings close once their scheduled Asia/Kolkata start time passes. Choose a later screening or tomorrow’s programme.',
  },
  'sold-out': {
    sticker: 'Full house',
    tone: 'black',
    title: 'This screening is sold out.',
    description:
      'All inventory for this screening is marked sold out. Explore another screening time or venue.',
  },
  'no-available-seats': {
    sticker: 'No open seats',
    tone: 'black',
    title: 'No selectable seats remain for this screening.',
    description:
      'Every seat in live database inventory for this screening is currently blocked. Explore another screening time or venue.',
  },
  unreleased: {
    sticker: 'Coming soon',
    tone: 'lime',
    title: 'Advance booking is not open yet.',
    description:
      'This film is part of our upcoming programme. Explore currently screening films to preview seat selection.',
  },
  'unsupported-format': {
    sticker: 'Format unavailable',
    tone: 'lavender',
    title: 'This format is unavailable at this venue.',
    description:
      'The requested screening format does not match the auditorium setup. Choose a compatible screening from our schedule.',
  },
};

export function BookingUnavailableState({
  reason,
  showId,
  detailMessage,
  movie,
  cinema,
  showtime,
  onRetry,
}: BookingUnavailableStateProps) {
  const copy = STATE_COPY[reason];

  return (
    <div className="max-w-2xl mx-auto py-6 sm:py-10" role="status">
      <TicketCard
        variant="arch"
        notchSize="lg"
        tone="white"
        elevated
        className="border border-[#202020]/15"
      >
        <div className="p-2 sm:p-4 text-center space-y-5">
          <div className="flex justify-center">
            <Sticker tone={copy.tone} shape="stamp" rotation={-1.5}>
              {copy.sticker}
            </Sticker>
          </div>

          <h1 className="text-[length:var(--text-3xl)] font-medium tracking-[-0.03em] leading-[1.1] text-[#202020]">
            {copy.title}
          </h1>

          <p className="font-serif text-base sm:text-lg text-[var(--text-secondary)] max-w-lg mx-auto leading-relaxed">
            {detailMessage || copy.description}
          </p>

          {movie && showtime && cinema ? (
            <div className="inline-block text-left rounded-xl bg-[#F5F1E9] border border-[#202020]/15 px-4 py-3 text-xs sm:text-sm text-[#202020]">
              <p className="font-bold">{movie.title}</p>
              <p className="text-[var(--text-secondary)] mt-0.5">
                {cinema.name} · {showtime.dateKey} · {showtime.timeLabel} IST · {showtime.format}
              </p>
            </div>
          ) : showId ? (
            <p className="text-xs font-mono text-[var(--text-secondary)] break-all">
              Requested ID: {showId}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {reason === 'missing-inventory' && onRetry ? (
              <Button
                type="button"
                variant="yellow"
                size="md"
                leftIcon={<RotateCcw className="w-4 h-4" aria-hidden="true" />}
                onClick={onRetry}
              >
                Retry seat map
              </Button>
            ) : movie && movie.releaseStatus === 'now-showing' ? (
              <Button
                to={`/movies/${movie.slug}#showtimes`}
                variant="yellow"
                size="md"
                rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
              >
                Other showtimes for {movie.title}
              </Button>
            ) : (
              <Button
                to="/movies"
                variant="yellow"
                size="md"
                rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
              >
                Browse Now Showing
              </Button>
            )}

            {reason === 'missing-inventory' ? (
              <Button to="/movies" variant="outline" size="md">
                Back to Movies
              </Button>
            ) : (
              <Button to="/cinemas" variant="outline" size="md">
                Explore cinemas
              </Button>
            )}
          </div>
        </div>
      </TicketCard>
    </div>
  );
}
