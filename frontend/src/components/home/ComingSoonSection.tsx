import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Container } from '../ui/Container';
import { SectionHeading } from '../ui/SectionHeading';
import { MoviePoster } from '../movies/MoviePoster';
import { DiscoveryErrorCard } from '../discovery/DiscoveryStatusCard';
import { MovieGridSkeleton } from '../discovery/DiscoverySkeletons';
import type { DiscoveryApiError, MovieSummary } from '../../types/discovery';

interface ComingSoonSectionProps {
  movies: readonly MovieSummary[];
  isLoading: boolean;
  error: DiscoveryApiError | null;
  onRetry: () => void;
}

export function ComingSoonSection({
  movies,
  isLoading,
  error,
  onRetry,
}: ComingSoonSectionProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const prevBtnRef = useRef<HTMLButtonElement>(null);
  const nextBtnRef = useRef<HTMLButtonElement>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const updateScrollBounds = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    setCanScrollPrev(track.scrollLeft > 4);
    setCanScrollNext(track.scrollLeft < maxScroll - 4);
  }, []);

  useEffect(() => {
    updateScrollBounds();
    window.addEventListener('resize', updateScrollBounds);
    return () => window.removeEventListener('resize', updateScrollBounds);
  }, [updateScrollBounds, movies.length]);

  const scrollByStep = (direction: 'prev' | 'next') => {
    const track = trackRef.current;
    if (!track || movies.length === 0) return;
    const firstCard = track.querySelector<HTMLElement>('[data-slide]');
    const stepWidth = firstCard
      ? firstCard.offsetWidth + 20
      : Math.min(340, track.clientWidth * 0.8);
    const delta = direction === 'next' ? stepWidth : -stepWidth;

    track.scrollBy({ left: delta });

    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    const projected = Math.max(0, Math.min(maxScroll, track.scrollLeft + delta));
    const approxIndex = Math.min(
      movies.length,
      Math.max(1, Math.round(projected / stepWidth) + 1),
    );
    setStatusMessage(`Showing upcoming movie ${approxIndex} of ${movies.length}`);

    window.setTimeout(() => {
      updateScrollBounds();
      if (direction === 'prev' && track.scrollLeft <= 4 && document.activeElement === prevBtnRef.current) {
        nextBtnRef.current?.focus();
      } else if (
        direction === 'next' &&
        track.scrollLeft >= maxScroll - 4 &&
        document.activeElement === nextBtnRef.current
      ) {
        prevBtnRef.current?.focus();
      }
    }, 320);
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Coming soon movies"
      className="py-12 sm:py-16 lg:py-20"
    >
      <Container>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <SectionHeading
            title="Something worth waiting for."
            description="Upcoming titles scheduled for future screening slates."
          />

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              ref={prevBtnRef}
              type="button"
              onClick={() => scrollByStep('prev')}
              disabled={!canScrollPrev || movies.length === 0}
              aria-label="Previous upcoming movie"
              className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-[var(--border-strong)] bg-white text-[var(--color-ink-black)] transition-colors hover:bg-[var(--color-warm-cream)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer touch-manipulation"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              ref={nextBtnRef}
              type="button"
              onClick={() => scrollByStep('next')}
              disabled={!canScrollNext || movies.length === 0}
              aria-label="Next upcoming movie"
              className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-[var(--border-strong)] bg-white text-[var(--color-ink-black)] transition-colors hover:bg-[var(--color-warm-cream)] disabled:opacity-40 disabled:pointer-events-none cursor-pointer touch-manipulation"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="mt-8">
          {error ? (
            <DiscoveryErrorCard
              error={error}
              title="Unable to load Coming Soon slate."
              contextLabel="Upcoming Programme API"
              onRetry={onRetry}
            />
          ) : isLoading ? (
            <MovieGridSkeleton count={4} showColdStartNotice={false} />
          ) : (
            <div
              ref={trackRef}
              onScroll={updateScrollBounds}
              tabIndex={0}
              role="group"
              aria-label="Upcoming movie posters"
              className="carousel-smooth flex gap-5 overflow-x-auto pb-4 snap-x snap-mandatory overscroll-x-contain touch-manipulation"
            >
              {movies.map((movie, idx) => (
                <article
                  key={movie.id}
                  data-slide
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${idx + 1} of ${movies.length}: ${movie.title}`}
                  className="group shrink-0 w-[68vw] max-w-[260px] sm:w-[240px] md:w-[250px] snap-start rounded-[14px] border border-[var(--border-subtle)] bg-white p-3 shadow-[var(--shadow-paper-sm)] transition-[transform,box-shadow] duration-200 hover:-translate-y-1 hover:shadow-[var(--shadow-paper-md)]"
                >
                  <Link
                    to={`/movies/${movie.slug}`}
                    className="block overflow-hidden rounded-[10px] bg-[var(--color-ink-black)]"
                  >
                    <MoviePoster
                      slug={movie.slug}
                      src={movie.posterUrl}
                      alt={movie.posterAlt}
                      title={movie.title}
                      className="transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                    />
                  </Link>

                  <div className="mt-3 px-0.5">
                    <span className="inline-block rounded bg-[var(--color-warm-cream)] px-2 py-0.5 text-[0.6875rem] font-extrabold uppercase tracking-[0.06em] text-[var(--color-ink-black)]">
                      {movie.releaseLabel}
                    </span>

                    <h3 className="mt-2 text-base font-extrabold tracking-[-0.02em] text-[var(--color-ink-black)]">
                      <Link
                        to={`/movies/${movie.slug}`}
                        className="hover:underline underline-offset-4"
                      >
                        {movie.title}
                      </Link>
                    </h3>

                    <p className="mt-0.5 font-serif text-xs text-[var(--text-secondary)]">
                      {movie.genre} · {movie.durationMinutes} min
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        <p className="sr-only" role="status" aria-live="polite">
          {statusMessage}
        </p>
      </Container>
    </section>
  );
}
