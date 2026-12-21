import { Link } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { motion } from 'motion/react';
import { Button } from '../ui/Button';
import { MoviePoster } from './MoviePoster';
import type { MovieSummary } from '../../types/discovery';
import { EDITORIAL_EASE } from '../../lib/motion';

interface MovieCatalogCardProps {
  movie: MovieSummary;
  eagerImage?: boolean;
  headingLevel?: 'h2' | 'h3';
}

export function MovieCatalogCard({
  movie,
  eagerImage = false,
  headingLevel = 'h2',
}: MovieCatalogCardProps) {
  const Heading = headingLevel;
  const isNowShowing = movie.releaseStatus === 'now-showing';
  const hasBookableShowtime =
    isNowShowing &&
    movie.bookableShowtimeCount > 0 &&
    movie.firstBookableShowtimeId !== null;

  return (
    <motion.article
      initial={{ opacity: 0.96, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: EDITORIAL_EASE }}
      className="group h-full flex flex-col justify-between rounded-[14px] border border-[var(--border-subtle)] bg-white p-2.5 sm:p-3.5 shadow-[var(--shadow-paper-sm)] transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-1 hover:shadow-[var(--shadow-paper-md)] hover:border-[var(--color-ink-black)]/35"
    >
      <div>
        <Link
          to={`/movies/${movie.slug}`}
          className="relative block overflow-hidden rounded-[10px] bg-[var(--color-ink-black)]"
        >
          <MoviePoster
            slug={movie.slug}
            src={movie.posterUrl}
            alt={movie.posterAlt}
            title={movie.title}
            eager={eagerImage}
            className="transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.025]"
          />
        </Link>

        <div className="mt-3 px-0.5">
          {/* Release Status + Age Classification */}
          <div className="flex items-center justify-between gap-1.5">
            <span
              className={
                isNowShowing
                  ? 'inline-block rounded border border-[var(--color-ink-black)]/20 bg-[var(--color-cinema-yellow)] px-1.5 sm:px-2 py-0.5 text-[0.58rem] sm:text-[0.6875rem] font-extrabold uppercase tracking-[0.03em] sm:tracking-[0.05em] text-[var(--color-ink-black)] whitespace-nowrap'
                  : 'inline-block rounded border border-[var(--color-ink-black)]/15 bg-[var(--color-lavender)]/45 px-1.5 sm:px-2 py-0.5 text-[0.58rem] sm:text-[0.6875rem] font-extrabold uppercase tracking-[0.03em] sm:tracking-[0.05em] text-[var(--color-ink-black)] whitespace-nowrap'
              }
            >
              {isNowShowing ? 'Now Showing' : 'Coming Soon'}
            </span>

            {movie.ageRating && (
              <span className="shrink-0 rounded border border-[var(--border-strong)] bg-[var(--color-warm-cream)] px-1.5 py-0.5 text-[0.58rem] sm:text-[0.6875rem] font-extrabold text-[var(--color-ink-black)] whitespace-nowrap">
                {movie.ageRating}
              </span>
            )}
          </div>

          <Heading className="mt-2.5 text-base sm:text-lg font-extrabold leading-tight tracking-[-0.02em] text-[var(--color-ink-black)] truncate">
            <Link to={`/movies/${movie.slug}`} className="hover:underline underline-offset-4">
              {movie.title}
            </Link>
          </Heading>

          <p className="mt-1 font-serif text-xs sm:text-sm text-[var(--text-secondary)] truncate">
            {movie.genre}
          </p>

          <p className="mt-0.5 flex items-center gap-1.5 text-[0.6875rem] sm:text-xs font-medium text-[var(--text-muted)] min-w-0">
            <span className="inline-flex items-center gap-0.5 shrink-0">
              <Clock className="inline h-3 w-3" aria-hidden="true" />
              {movie.durationMinutes} min
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{movie.language}</span>
          </p>

          {isNowShowing && (
            <p className="mt-1.5 text-[0.6875rem] sm:text-xs font-bold text-[#202020]">
              {movie.startingPriceInr !== null ? (
                <span>
                  From ₹{movie.startingPriceInr}{' '}
                  <span className="font-normal text-[var(--text-muted)]">
                    · {movie.bookableShowtimeCount}{' '}
                    {movie.bookableShowtimeCount === 1 ? 'screening' : 'screenings'}
                  </span>
                </span>
              ) : (
                <span className="text-[var(--text-muted)] font-semibold">
                  No bookable screenings open
                </span>
              )}
            </p>
          )}

          <p className="mt-2 hidden sm:line-clamp-2 font-serif text-xs leading-relaxed text-[var(--text-secondary)]">
            {movie.synopsis}
          </p>
        </div>
      </div>

      {/* Card Footer Actions */}
      <div className="mt-3.5 pt-3 border-t border-dashed border-[var(--border-subtle)] flex flex-col gap-2">
        {isNowShowing ? (
          <>
            {hasBookableShowtime ? (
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
              <span
                aria-disabled="true"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--color-warm-cream)] px-3 py-2 text-xs font-bold text-[var(--text-muted)]"
              >
                Screenings unavailable
              </span>
            )}
            <Button
              to={`/movies/${movie.slug}`}
              variant="outline"
              size="sm"
              fullWidth
              className="min-h-11 text-xs sm:text-sm"
            >
              View details
            </Button>
          </>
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
    </motion.article>
  );
}
