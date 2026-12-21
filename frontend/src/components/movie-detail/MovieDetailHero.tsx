import { Calendar, Clock, Film, Globe, ArrowDown, ArrowRight } from 'lucide-react';
import { motion } from 'motion/react';
import { Button } from '../ui/Button';
import { Sticker } from '../ui/Sticker';
import type { MovieDetail } from '../../types/discovery';
import { EDITORIAL_EASE } from '../../lib/motion';

interface MovieDetailHeroProps {
  movie: MovieDetail;
}

export function MovieDetailHero({ movie }: MovieDetailHeroProps) {
  const isNowShowing = movie.releaseStatus === 'now-showing';

  return (
    <motion.section
      aria-labelledby="movie-detail-title"
      initial={{ y: 8 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.42, ease: EDITORIAL_EASE }}
      className="grid grid-cols-1 md:grid-cols-12 gap-7 md:gap-8 lg:gap-12 items-start"
    >
      {/* Left Poster Column */}
      <div className="md:col-span-4 max-w-[300px] sm:max-w-[320px] md:max-w-none mx-auto md:mx-0 w-full">
        <div className="relative">
          <div className="ticket-shadow-wrap--elevated overflow-hidden rounded-[16px] border-2 border-[var(--color-ink-black)] bg-[var(--color-ink-black)]">
            <img
              src={movie.posterUrl}
              alt={movie.posterAlt}
              width={600}
              height={840}
              loading="eager"
              className="block w-full aspect-[5/7] object-cover"
            />
          </div>

          <div className="hidden sm:block absolute -right-3 -bottom-3 z-10">
            <Sticker
              tone={isNowShowing ? 'yellow' : 'lavender'}
              shape="stamp"
              rotation={-4}
            >
              <span className="text-[0.6875rem] font-extrabold uppercase tracking-[0.05em]">
                {isNowShowing ? 'Now Showing' : 'Coming Soon'}
              </span>
            </Sticker>
          </div>
        </div>
      </div>

      {/* Right Editorial Information Column */}
      <div className="md:col-span-8 space-y-5 lg:space-y-6">
        {/* Status, Rating & Formats */}
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={
              isNowShowing
                ? 'inline-block rounded border border-[var(--color-ink-black)]/20 bg-[var(--color-cinema-yellow)] px-2.5 py-1 text-xs font-extrabold uppercase tracking-[0.06em] text-[var(--color-ink-black)]'
                : 'inline-block rounded border border-[var(--color-ink-black)]/15 bg-[var(--color-lavender)]/55 px-2.5 py-1 text-xs font-extrabold uppercase tracking-[0.06em] text-[var(--color-ink-black)]'
            }
          >
            {movie.releaseLabel}
          </span>

          <span className="inline-block rounded border border-[var(--border-strong)] bg-white px-2.5 py-1 text-xs font-extrabold text-[var(--color-ink-black)]">
            {movie.ageRating}
          </span>

          {movie.formats.map((format) => (
            <span
              key={format}
              className="inline-block rounded border border-[var(--border-subtle)] bg-[var(--color-paper-beige)]/80 px-2.5 py-1 text-xs font-bold text-[var(--color-ink-black)]"
            >
              {format}
            </span>
          ))}
        </div>

        {/* Title & Tagline */}
        <div>
          <h1
            id="movie-detail-title"
            className="text-[length:var(--text-h1)] font-extrabold leading-[1.03] tracking-[var(--tracking-display)] text-[var(--color-ink-black)]"
          >
            {movie.title}
          </h1>
          <p className="mt-2 font-serif italic text-lg sm:text-xl text-[var(--text-secondary)]">
            {movie.tagline ? `“${movie.tagline}”` : movie.releaseWindow}
          </p>
        </div>

        {/* Structured Metadata Strip */}
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-[12px] border border-[var(--border-subtle)] bg-white p-4 shadow-[var(--shadow-paper-sm)]">
          <div>
            <dt className="flex items-center gap-1.5 text-[0.6875rem] font-extrabold uppercase tracking-[0.07em] text-[var(--text-muted)]">
              <Film className="h-3.5 w-3.5" aria-hidden="true" />
              Genre
            </dt>
            <dd className="mt-1 text-sm font-bold text-[var(--color-ink-black)]">
              {movie.genre}
            </dd>
          </div>

          <div>
            <dt className="flex items-center gap-1.5 text-[0.6875rem] font-extrabold uppercase tracking-[0.07em] text-[var(--text-muted)]">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              Runtime
            </dt>
            <dd className="mt-1 text-sm font-bold text-[var(--color-ink-black)]">
              {movie.durationMinutes} min
            </dd>
          </div>

          <div>
            <dt className="flex items-center gap-1.5 text-[0.6875rem] font-extrabold uppercase tracking-[0.07em] text-[var(--text-muted)]">
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              Language
            </dt>
            <dd className="mt-1 text-sm font-bold text-[var(--color-ink-black)]">
              {movie.language}
            </dd>
          </div>

          <div>
            <dt className="flex items-center gap-1.5 text-[0.6875rem] font-extrabold uppercase tracking-[0.07em] text-[var(--text-muted)]">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              Programme
            </dt>
            <dd className="mt-1 text-sm font-bold text-[var(--color-ink-black)]">
              {isNowShowing ? 'Now Playing' : 'Upcoming Slate'}
            </dd>
          </div>
        </dl>

        {/* Expanded Synopsis */}
        <div className="space-y-2">
          <h2 className="text-xs font-extrabold uppercase tracking-[0.1em] text-[var(--text-muted)]">
            Programme Notes
          </h2>
          <p className="font-serif text-[length:var(--text-lead)] leading-[1.62] text-[var(--text-secondary)] max-w-[62ch]">
            {movie.expandedSynopsis}
          </p>
        </div>

        {/* Credits Card */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-[12px] border border-dashed border-[var(--border-strong)] bg-[var(--color-warm-cream)]/90 p-4 sm:p-5">
          <div>
            <p className="text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Directed by
            </p>
            <p className="mt-1 text-base font-bold text-[var(--color-ink-black)]">
              {movie.director}
            </p>
          </div>
          <div>
            <p className="text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Featuring
            </p>
            <p className="mt-1 font-serif text-sm sm:text-base text-[var(--color-ink-black)]">
              {movie.cast.length > 0 ? movie.cast.join(', ') : 'Ensemble cast'}
            </p>
          </div>
        </div>

        {/* Primary Action Row */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {isNowShowing ? (
            <>
              <a
                href="#showtimes"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[12px] border border-[var(--color-ink-black)]/15 bg-[var(--color-cinema-yellow)] px-6 py-3 text-base font-bold tracking-[-0.01em] text-[var(--color-ink-black)] transition-[background-color,border-color,transform] duration-150 hover:-translate-y-px hover:bg-[var(--color-cinema-yellow-hover)] hover:border-[var(--color-ink-black)]/35 active:translate-y-0"
              >
                <span>Choose a showtime</span>
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </a>

              {movie.firstBookableShowtimeId && movie.startingPriceInr !== null ? (
                <Button
                  to={`/booking/${movie.firstBookableShowtimeId}`}
                  variant="outline"
                  size="lg"
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Book earliest · From ₹{movie.startingPriceInr}
                </Button>
              ) : (
                <span className="font-serif italic text-sm text-[var(--text-muted)]">
                  No bookable screenings currently open
                </span>
              )}
            </>
          ) : (
            <>
              <Button
                to="/movies"
                variant="yellow"
                size="lg"
                rightIcon={<ArrowRight className="h-4 w-4" />}
              >
                Explore Now Showing movies
              </Button>
              <span className="font-serif italic text-sm text-[var(--text-muted)]">
                Showtimes open once scheduled ({movie.releaseWindow})
              </span>
            </>
          )}
        </div>
      </div>
    </motion.section>
  );
}
