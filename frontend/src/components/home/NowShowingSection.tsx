import { Link } from 'react-router-dom';
import { ArrowRight, Clock } from 'lucide-react';
import { motion } from 'motion/react';
import { Container } from '../ui/Container';
import { Button } from '../ui/Button';
import { MoviePoster } from '../movies/MoviePoster';
import { DiscoveryErrorCard } from '../discovery/DiscoveryStatusCard';
import { MovieGridSkeleton } from '../discovery/DiscoverySkeletons';
import { EDITORIAL_EASE } from '../../lib/motion';
import type { DiscoveryApiError, MovieSummary } from '../../types/discovery';

interface NowShowingSectionProps {
  movies: readonly MovieSummary[];
  isLoading: boolean;
  error: DiscoveryApiError | null;
  onRetry: () => void;
}

export function NowShowingSection({
  movies,
  isLoading,
  error,
  onRetry,
}: NowShowingSectionProps) {
  return (
    <section aria-labelledby="now-showing-heading" className="py-12 sm:py-16 lg:py-20">
      <Container>
        {/* Header Row */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-[var(--text-muted)]">
              NOW SHOWING
            </p>
            <h2
              id="now-showing-heading"
              className="mt-2 text-[length:var(--text-h2)] font-extrabold leading-[1.08] tracking-[var(--tracking-heading)] text-[var(--color-ink-black)]"
            >
              Your next movie starts here.
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="font-serif italic text-sm text-[var(--text-muted)]">
              Live FlickSeat programme
            </span>
            <Link
              to="/movies"
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-[var(--color-ink-black)] underline underline-offset-4 hover:opacity-75 transition-opacity"
            >
              <span>All movies</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="mt-8 sm:mt-10">
          {error ? (
            <DiscoveryErrorCard
              error={error}
              title="Unable to load Now Showing movies."
              contextLabel="Home Programme API"
              onRetry={onRetry}
            />
          ) : isLoading ? (
            <MovieGridSkeleton count={4} />
          ) : movies.length === 0 ? (
            <div className="rounded-[14px] border border-dashed border-[var(--border-strong)] bg-white p-8 text-center">
              <p className="font-serif text-base text-[var(--text-secondary)]">
                No Now Showing films are currently scheduled.
              </p>
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0.94, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.45, ease: EDITORIAL_EASE }}
              className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-6"
            >
              {movies.map((movie) => {
                const canBook =
                  movie.bookableShowtimeCount > 0 && movie.firstBookableShowtimeId !== null;
                return (
                  <article
                    key={movie.id}
                    className="group flex flex-col justify-between rounded-[14px] border border-[var(--border-subtle)] bg-white p-2.5 sm:p-3.5 shadow-[var(--shadow-paper-sm)] transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-1 hover:shadow-[var(--shadow-paper-md)] hover:border-[var(--color-ink-black)]/35"
                  >
                    <div>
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
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm sm:text-lg font-extrabold leading-tight tracking-[-0.02em] text-[var(--color-ink-black)]">
                            <Link
                              to={`/movies/${movie.slug}`}
                              className="hover:underline underline-offset-4"
                            >
                              {movie.title}
                            </Link>
                          </h3>
                          <span className="shrink-0 rounded border border-[var(--border-strong)] bg-[var(--color-warm-cream)] px-1.5 py-0.5 text-[0.65rem] font-extrabold text-[var(--color-ink-black)]">
                            {movie.ageRating}
                          </span>
                        </div>

                        <p className="mt-1 font-serif text-xs sm:text-sm text-[var(--text-secondary)]">
                          {movie.genre}
                        </p>

                        <div className="mt-2 flex items-center gap-1.5 text-[0.6875rem] sm:text-xs font-medium text-[var(--text-muted)] min-w-0">
                          <span className="inline-flex items-center gap-1 shrink-0">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {movie.durationMinutes}m
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{movie.language}</span>
                        </div>

                        {movie.startingPriceInr !== null ? (
                          <p className="mt-1.5 text-[0.6875rem] sm:text-xs font-bold text-[var(--color-ink-black)]">
                            From ₹{movie.startingPriceInr}
                          </p>
                        ) : (
                          <p className="mt-1.5 text-[0.6875rem] sm:text-xs font-semibold text-[var(--text-muted)]">
                            No open screenings
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-3.5 pt-3 border-t border-dashed border-[var(--border-subtle)]">
                      {canBook ? (
                        <Button
                          to={`/booking/${movie.firstBookableShowtimeId}`}
                          variant="yellow"
                          size="sm"
                          fullWidth
                          className="min-h-11 font-bold"
                        >
                          Book tickets
                        </Button>
                      ) : (
                        <Button
                          to={`/movies/${movie.slug}`}
                          variant="outline"
                          size="sm"
                          fullWidth
                          className="min-h-11 font-semibold"
                        >
                          View details
                        </Button>
                      )}
                    </div>
                  </article>
                );
              })}
            </motion.div>
          )}
        </div>
      </Container>
    </section>
  );
}
