import { useEffect, useMemo, useRef } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowRight, Clock, RotateCcw } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useDiscoveryQuery } from '../../hooks/useDiscovery';
import { getUpcomingIstDates } from '../../lib/discoveryAdapters';
import { discoveryClient } from '../../lib/discoveryClient';
import { DiscoveryErrorCard } from '../discovery/DiscoveryStatusCard';
import { ShowtimesSkeleton } from '../discovery/DiscoverySkeletons';
import { ShowtimeSlotButton } from '../showtimes/ShowtimeSlotButton';
import { MoviePoster } from '../movies/MoviePoster';
import { TicketCard } from '../ui/TicketCard';
import { Sticker } from '../ui/Sticker';
import { Button } from '../ui/Button';
import type {
  CinemaDetail,
  MovieSummary,
  PublicShowtime,
  ScreeningFormat,
} from '../../types/discovery';

interface CinemaScreeningsSectionProps {
  cinema: CinemaDetail;
}

export function CinemaScreeningsSection({ cinema }: CinemaScreeningsSectionProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { hash } = useLocation();
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (hash === '#screenings' && sectionRef.current) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      sectionRef.current.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    }
  }, [hash]);

  const dates = useMemo(() => getUpcomingIstDates(), []);
  const defaultDateKey = dates[0]?.dateKey ?? '';
  const validDateKeys = useMemo(() => new Set(dates.map((d) => d.dateKey)), [dates]);
  const validFormats = useMemo(
    () => new Set<string>(cinema.supportedFormats),
    [cinema.supportedFormats],
  );

  const { data: movieCatalog } = useDiscoveryQuery(
    (signal) => discoveryClient.listMovies({ status: 'now-showing' }, signal),
    [],
  );

  const nowShowingMovies = useMemo(() => movieCatalog?.movies ?? [], [movieCatalog]);

  const rawDate = searchParams.get('date') ?? '';
  const selectedDate = validDateKeys.has(rawDate) ? rawDate : defaultDateKey;

  const rawMovie = searchParams.get('movie') ?? 'all';
  const matchedMovie = nowShowingMovies.find(
    (m) => m.slug === rawMovie || m.id === rawMovie,
  );
  const selectedMovieSlug =
    rawMovie === 'all' ? 'all' : matchedMovie ? matchedMovie.slug : rawMovie;

  const rawFormat = searchParams.get('format') ?? 'all';
  const selectedFormat = validFormats.has(rawFormat) ? (rawFormat as ScreeningFormat) : 'all';

  const {
    data: showtimeResult,
    isLoading,
    isRefreshing,
    error,
    retry,
  } = useDiscoveryQuery(
    (signal) =>
      discoveryClient.listShowtimes(
        {
          date: selectedDate,
          cinema: cinema.slug,
          movie: selectedMovieSlug !== 'all' ? selectedMovieSlug : undefined,
          format: selectedFormat !== 'all' ? selectedFormat : undefined,
        },
        signal,
      ),
    [cinema.slug, selectedDate, selectedMovieSlug, selectedFormat],
    { resetKey: `${cinema.slug}:${selectedDate}:${selectedMovieSlug}:${selectedFormat}` },
  );

  const updateFilters = (
    updates: Partial<{
      date: string;
      movie: string;
      format: string;
    }>,
  ) => {
    const next = new URLSearchParams(searchParams);

    const nextDate = updates.date ?? selectedDate;
    const nextMovie = updates.movie ?? selectedMovieSlug;
    const nextFormat = updates.format ?? selectedFormat;

    if (!nextDate || nextDate === defaultDateKey) next.delete('date');
    else next.set('date', nextDate);

    if (nextMovie === 'all') next.delete('movie');
    else next.set('movie', nextMovie);

    if (nextFormat === 'all') next.delete('format');
    else next.set('format', nextFormat);

    setSearchParams(next);
  };

  const handleResetFilters = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('date');
    next.delete('movie');
    next.delete('format');
    setSearchParams(next);
  };

  const groupedByMovie = useMemo(() => {
    const shows = showtimeResult?.showtimes ?? [];
    if (shows.length === 0) return [];

    const movieById = new Map<string, MovieSummary>(nowShowingMovies.map((m) => [m.id, m]));
    const groupsMap = new Map<
      string,
      {
        movieId: string;
        movieSlug: string;
        movieTitle: string;
        posterUrl: string;
        posterAlt: string;
        ageRating: string;
        genre: string;
        durationMinutes: number;
        language: string;
        shows: PublicShowtime[];
      }
    >();

    for (const show of shows) {
      const existing = groupsMap.get(show.movieId);
      if (existing) {
        existing.shows.push(show);
      } else {
        const meta = movieById.get(show.movieId);
        groupsMap.set(show.movieId, {
          movieId: show.movieId,
          movieSlug: show.movieSlug,
          movieTitle: meta?.title ?? show.movieTitle,
          posterUrl: meta?.posterUrl ?? show.moviePosterUrl,
          posterAlt: meta?.posterAlt ?? `${show.movieTitle} poster`,
          ageRating: meta?.ageRating ?? show.movieAgeRating,
          genre: meta?.genre ?? 'Feature Film',
          durationMinutes: meta?.durationMinutes ?? show.movieDurationMinutes,
          language: meta?.language ?? show.language,
          shows: [show],
        });
      }
    }

    return Array.from(groupsMap.values())
      .sort((a, b) => a.movieTitle.localeCompare(b.movieTitle))
      .map((group) => {
        let startingPrice: number | null = null;
        for (const s of group.shows) {
          if (s.bookable && (startingPrice === null || s.startingPriceInr < startingPrice)) {
            startingPrice = s.startingPriceInr;
          }
        }
        const allElapsed = group.shows.every((s) => s.elapsed);
        const allSoldOut = !allElapsed && group.shows.every((s) => !s.bookable);
        return {
          ...group,
          startingPrice,
          allElapsed,
          allSoldOut,
        };
      });
  }, [showtimeResult, nowShowingMovies]);

  const hasCustomFilters =
    selectedDate !== defaultDateKey ||
    selectedMovieSlug !== 'all' ||
    selectedFormat !== 'all';

  const activeDateOption = dates.find((d) => d.dateKey === selectedDate) ?? dates[0];

  const isDateOnlyEmpty =
    !hasCustomFilters || (selectedMovieSlug === 'all' && selectedFormat === 'all');

  const emptyHeadline = isDateOnlyEmpty
    ? 'No screenings scheduled on this date.'
    : 'No screenings match these filters.';

  const emptyDescription = isDateOnlyEmpty
    ? `${cinema.name} has no slots programmed for ${activeDateOption?.fullLabel ?? 'this date'}.`
    : `No screenings at ${cinema.name} matched your movie and format selection.`;

  return (
    <section
      ref={sectionRef}
      id="screenings"
      aria-labelledby="cinema-screenings-heading"
      className="pt-8 sm:pt-10 scroll-mt-32 space-y-6"
    >
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-t border-dashed border-[var(--border-strong)] pt-8 sm:pt-10">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-[var(--text-muted)]">
            SHOWTIMES AT {cinema.name.toUpperCase()} · ASIA/KOLKATA (IST)
          </p>
          <h2
            id="cinema-screenings-heading"
            className="mt-2 text-[length:var(--text-h2)] font-extrabold leading-[1.08] tracking-[var(--tracking-heading)] text-[var(--color-ink-black)]"
          >
            Find your next screening.
          </h2>
        </div>

        <p
          role="status"
          aria-live="polite"
          className="text-xs sm:text-sm font-semibold text-[var(--text-secondary)]"
        >
          {error ? (
            'Screenings unavailable'
          ) : isLoading && !showtimeResult ? (
            'Loading cinema schedule…'
          ) : (
            <>
              Showing{' '}
              <span className="font-extrabold text-[var(--color-ink-black)]">
                {showtimeResult?.count ?? 0}
              </span>{' '}
              {(showtimeResult?.count ?? 0) === 1 ? 'screening' : 'screenings'} (
              {showtimeResult?.bookableCount ?? 0} open) for{' '}
              <span className="font-bold text-[var(--color-ink-black)]">
                {activeDateOption?.relativeLabel ?? activeDateOption?.fullLabel}
              </span>
              {isRefreshing ? ' · Updating…' : ''}
            </>
          )}
        </p>
      </div>

      {/* Date Selector + Movie/Format Filters */}
      <div className="rounded-[16px] border border-[var(--border-subtle)] bg-white p-4 sm:p-5 shadow-[var(--shadow-paper-sm)] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div
            role="group"
            aria-label="Screening date (Asia/Kolkata)"
            className="grid grid-cols-2 sm:flex sm:items-center gap-2 sm:overflow-x-auto pb-1 overscroll-x-contain touch-manipulation"
          >
            {dates.map((dateOpt) => {
              const isSelected = dateOpt.dateKey === selectedDate;
              return (
                <button
                  key={dateOpt.dateKey}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => updateFilters({ date: dateOpt.dateKey })}
                  className={cn(
                    'relative sm:shrink-0 sm:min-w-[92px] min-h-14 px-3.5 py-2 rounded-[10px] border text-left transition-colors cursor-pointer',
                    isSelected
                      ? 'border-[var(--color-ink-black)] bg-[var(--color-cinema-yellow)] text-[var(--color-ink-black)] shadow-[0_2px_0_var(--color-ink-black)]'
                      : 'border-[var(--border-subtle)] bg-[var(--color-warm-cream)]/65 text-[var(--color-ink-black)] hover:bg-[var(--color-warm-cream)] hover:border-[var(--border-strong)]',
                  )}
                >
                  <span className="block text-[0.65rem] font-extrabold uppercase tracking-[0.08em] text-[var(--color-ink-black)]/75">
                    {dateOpt.relativeLabel ?? dateOpt.weekdayShort}
                  </span>
                  <span className="mt-0.5 block text-sm font-extrabold tracking-[-0.015em]">
                    {dateOpt.dayNumber} {dateOpt.monthShort}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-end gap-2.5 sm:gap-3">
            <div className="col-span-1 sm:min-w-[180px]">
              <label
                htmlFor="cinema-movie-filter"
                className="block text-[0.6875rem] font-extrabold uppercase tracking-[0.06em] text-[var(--text-muted)] mb-1"
              >
                Movie
              </label>
              <select
                id="cinema-movie-filter"
                value={matchedMovie ? matchedMovie.slug : 'all'}
                onChange={(e) => updateFilters({ movie: e.target.value })}
                className="min-h-11 w-full rounded-[10px] border border-[var(--border-strong)] bg-white px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-medium text-[var(--color-ink-black)] cursor-pointer"
              >
                <option value="all">All Now Showing</option>
                {nowShowingMovies.map((m) => (
                  <option key={m.id} value={m.slug}>
                    {m.title}
                  </option>
                ))}
              </select>
            </div>

            {cinema.supportedFormats.length > 1 && (
              <div className="col-span-1 sm:min-w-[130px]">
                <label
                  htmlFor="cinema-format-filter"
                  className="block text-[0.6875rem] font-extrabold uppercase tracking-[0.06em] text-[var(--text-muted)] mb-1"
                >
                  Format
                </label>
                <select
                  id="cinema-format-filter"
                  value={selectedFormat}
                  onChange={(e) => updateFilters({ format: e.target.value })}
                  className="min-h-11 w-full rounded-[10px] border border-[var(--border-strong)] bg-white px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-medium text-[var(--color-ink-black)] cursor-pointer"
                >
                  <option value="all">All formats</option>
                  {cinema.supportedFormats.map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {fmt}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {hasCustomFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="col-span-2 sm:col-span-1 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[10px] border border-[var(--border-strong)] bg-[var(--color-warm-cream)] px-3.5 py-2 text-xs font-bold text-[var(--color-ink-black)] hover:bg-[var(--color-paper-beige)] transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset filters</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {error ? (
        <DiscoveryErrorCard
          error={error}
          contextLabel="Cinema Showtime API"
          onRetry={retry}
        />
      ) : isLoading && !showtimeResult ? (
        <ShowtimesSkeleton />
      ) : groupedByMovie.length > 0 ? (
        <div className={isRefreshing ? 'space-y-4 opacity-75 transition-opacity' : 'space-y-4'}>
          {groupedByMovie.map((group) => (
            <article
              key={group.movieId}
              className="rounded-[14px] border border-[var(--border-subtle)] bg-white p-4 sm:p-6 shadow-[var(--shadow-paper-sm)]"
            >
              <div className="flex flex-col sm:flex-row gap-4 sm:gap-5 pb-4 border-b border-dashed border-[var(--border-strong)]">
                <Link
                  to={`/movies/${group.movieSlug}`}
                  className="shrink-0 w-20 sm:w-24 overflow-hidden rounded-[10px] border border-[var(--color-ink-black)]/20 bg-[var(--color-ink-black)] self-start"
                >
                  <MoviePoster
                    slug={group.movieSlug}
                    src={group.posterUrl}
                    alt={group.posterAlt}
                    title={group.movieTitle}
                    compact
                  />
                </Link>

                <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg sm:text-xl font-extrabold tracking-[-0.02em] text-[var(--color-ink-black)]">
                          <Link
                            to={`/movies/${group.movieSlug}`}
                            className="hover:underline underline-offset-4"
                          >
                            {group.movieTitle}
                          </Link>
                        </h3>
                        <span className="rounded border border-[var(--border-strong)] bg-[var(--color-warm-cream)] px-1.5 py-0.5 text-[0.6875rem] font-extrabold text-[var(--color-ink-black)]">
                          {group.ageRating}
                        </span>
                      </div>

                      <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-[var(--text-secondary)]">
                        <span className="font-serif">{group.genre}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          {group.durationMinutes} min
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{group.language}</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {group.startingPrice !== null ? (
                        <span className="rounded border border-[var(--color-ink-black)]/15 bg-[var(--color-lime-green)]/45 px-2.5 py-1 text-xs font-extrabold text-[var(--color-ink-black)]">
                          From ₹{group.startingPrice}
                        </span>
                      ) : (
                        <span className="rounded border border-[var(--border-strong)] bg-[var(--color-paper-beige)] px-2.5 py-1 text-xs font-bold text-[var(--color-ink-black)]">
                          {group.allElapsed ? 'Today’s slots elapsed' : 'All matching sold out'}
                        </span>
                      )}

                      <Link
                        to={`/movies/${group.movieSlug}`}
                        className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[var(--color-ink-black)] underline underline-offset-4 hover:opacity-75"
                      >
                        <span>Movie details</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>

                  {(group.allSoldOut || group.allElapsed) && (
                    <p className="text-xs font-serif italic text-[var(--text-muted)]">
                      {group.allElapsed
                        ? 'Earlier matinees for this date have already started in IST. Pick Tomorrow or another date above.'
                        : 'Every matching slot for this filter is marked sold out.'}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-3">
                {group.shows.map((show) => (
                  <ShowtimeSlotButton
                    key={show.id}
                    show={show}
                    contextLabel={`${group.movieTitle} · ${cinema.name}`}
                  />
                ))}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="mx-auto max-w-2xl py-4">
          <TicketCard
            variant="sides"
            tone="white"
            elevated
            stub={
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-bold text-[var(--text-muted)]">
                <span>{cinema.name} · 0 Matching Screenings</span>
                <span className="font-serif italic">Try another date or movie</span>
              </div>
            }
          >
            <div className="flex flex-col items-center text-center py-2">
              <Sticker tone="lavender" shape="stamp" rotation={-2}>
                <span className="text-xs font-extrabold uppercase tracking-[0.05em]">
                  No Screenings
                </span>
              </Sticker>

              <h3 className="mt-4 text-xl sm:text-2xl font-extrabold tracking-[-0.02em] text-[var(--color-ink-black)]">
                {emptyHeadline}
              </h3>
              <p className="mt-2 font-serif text-sm sm:text-base text-[var(--text-secondary)] max-w-md">
                {emptyDescription}
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <Button
                  type="button"
                  variant="yellow"
                  size="md"
                  leftIcon={<RotateCcw className="h-4 w-4" />}
                  onClick={handleResetFilters}
                >
                  Reset filters
                </Button>
                <Button to="/movies" variant="outline" size="md">
                  Browse all movies
                </Button>
              </div>
            </div>
          </TicketCard>
        </div>
      )}
    </section>
  );
}
