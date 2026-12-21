import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, MapPin, RotateCcw } from 'lucide-react';
import { cn } from '../../lib/cn';
import { useDiscoveryQuery } from '../../hooks/useDiscovery';
import { getUpcomingIstDates } from '../../lib/discoveryAdapters';
import { discoveryClient } from '../../lib/discoveryClient';
import { DiscoveryErrorCard } from '../discovery/DiscoveryStatusCard';
import { ShowtimesSkeleton } from '../discovery/DiscoverySkeletons';
import { ShowtimeSlotButton } from '../showtimes/ShowtimeSlotButton';
import { TicketCard } from '../ui/TicketCard';
import { Sticker } from '../ui/Sticker';
import { Button } from '../ui/Button';
import type {
  CinemaSummary,
  MovieDetail,
  PublicShowtime,
  ScreeningFormat,
} from '../../types/discovery';

interface ShowtimeDiscoverySectionProps {
  movie: MovieDetail;
}

export function ShowtimeDiscoverySection({ movie }: ShowtimeDiscoverySectionProps) {
  const [searchParams, setSearchParams] = useSearchParams();

  const dates = useMemo(() => getUpcomingIstDates(), []);
  const defaultDateKey = dates[0]?.dateKey ?? '';
  const validDateKeys = useMemo(() => new Set(dates.map((d) => d.dateKey)), [dates]);
  const validFormats = useMemo(() => new Set<string>(movie.formats), [movie.formats]);

  const { data: cinemaCatalog } = useDiscoveryQuery(
    (signal) => discoveryClient.listCinemas({}, signal),
    [],
  );

  const cinemas = useMemo(() => cinemaCatalog?.cinemas ?? [], [cinemaCatalog]);

  const rawDate = searchParams.get('date') ?? '';
  const selectedDate = validDateKeys.has(rawDate) ? rawDate : defaultDateKey;

  const rawCinema = searchParams.get('cinema') ?? 'all';
  // Match by slug or publicId so bookmarked links from earlier phases stay resilient
  const matchedCinema = cinemas.find(
    (c) => c.slug === rawCinema || c.id === rawCinema,
  );
  const selectedCinema =
    rawCinema === 'all' ? 'all' : matchedCinema ? matchedCinema.slug : rawCinema;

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
          movie: movie.slug,
          cinema: selectedCinema !== 'all' ? selectedCinema : undefined,
          format: selectedFormat !== 'all' ? selectedFormat : undefined,
        },
        signal,
      ),
    [movie.slug, selectedDate, selectedCinema, selectedFormat],
    { resetKey: `${movie.slug}:${selectedDate}:${selectedCinema}:${selectedFormat}` },
  );

  const updateFilters = (
    updates: Partial<{
      date: string;
      cinema: string;
      format: string;
    }>,
  ) => {
    const next = new URLSearchParams(searchParams);

    const nextDate = updates.date ?? selectedDate;
    const nextCinema = updates.cinema ?? selectedCinema;
    const nextFormat = updates.format ?? selectedFormat;

    if (!nextDate || nextDate === defaultDateKey) next.delete('date');
    else next.set('date', nextDate);

    if (nextCinema === 'all') next.delete('cinema');
    else next.set('cinema', nextCinema);

    if (nextFormat === 'all') next.delete('format');
    else next.set('format', nextFormat);

    setSearchParams(next);
  };

  const handleResetFilters = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('date');
    next.delete('cinema');
    next.delete('format');
    setSearchParams(next);
  };

  const groupedByCinema = useMemo(() => {
    const shows = showtimeResult?.showtimes ?? [];
    if (shows.length === 0) return [];

    const cinemaById = new Map<string, CinemaSummary>(cinemas.map((c) => [c.id, c]));
    const groupsMap = new Map<
      string,
      {
        cinemaId: string;
        cinemaSlug: string;
        cinemaName: string;
        cinemaLocation: string;
        cinemaScreenSummary: string;
        shows: PublicShowtime[];
      }
    >();

    for (const show of shows) {
      const existing = groupsMap.get(show.cinemaId);
      if (existing) {
        existing.shows.push(show);
      } else {
        const meta = cinemaById.get(show.cinemaId);
        groupsMap.set(show.cinemaId, {
          cinemaId: show.cinemaId,
          cinemaSlug: show.cinemaSlug,
          cinemaName: meta?.name ?? show.cinemaName,
          cinemaLocation: meta?.location ?? show.cinemaArea,
          cinemaScreenSummary: meta?.screenSummary ?? 'Screening Rooms',
          shows: [show],
        });
      }
    }

    return Array.from(groupsMap.values())
      .sort((a, b) => a.cinemaName.localeCompare(b.cinemaName))
      .map((group) => {
        let minPrice: number | null = null;
        for (const s of group.shows) {
          const p = s.startingAvailablePriceInr;
          if (s.bookable && p !== null && (minPrice === null || p < minPrice)) {
            minPrice = p;
          }
        }
        const allElapsed = group.shows.every((s) => s.elapsed);
        return {
          ...group,
          minPrice,
          allElapsed,
        };
      });
  }, [showtimeResult, cinemas]);

  const hasCustomFilters =
    selectedDate !== defaultDateKey || selectedCinema !== 'all' || selectedFormat !== 'all';

  const activeDateOption = dates.find((d) => d.dateKey === selectedDate) ?? dates[0];

  return (
    <section
      id="showtimes"
      aria-labelledby="showtimes-heading"
      className="pt-8 sm:pt-10 scroll-mt-32 space-y-6"
    >
      {/* Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-t border-dashed border-[var(--border-strong)] pt-8 sm:pt-10">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.12em] text-[var(--text-muted)]">
            SHOWTIME DISCOVERY · ASIA/KOLKATA (IST)
          </p>
          <h2
            id="showtimes-heading"
            className="mt-2 text-[length:var(--text-h2)] font-extrabold leading-[1.08] tracking-[var(--tracking-heading)] text-[var(--color-ink-black)]"
          >
            Select a cinema &amp; showtime.
          </h2>
        </div>

        <p
          role="status"
          aria-live="polite"
          className="text-xs sm:text-sm font-semibold text-[var(--text-secondary)]"
        >
          {error ? (
            'Showtime schedule unavailable'
          ) : isLoading && !showtimeResult ? (
            'Checking showtime schedule…'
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

      {/* Controls Container: Date Strip + Cinema/Format Filters */}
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
                htmlFor="showtime-cinema-filter"
                className="block text-[0.6875rem] font-extrabold uppercase tracking-[0.06em] text-[var(--text-muted)] mb-1"
              >
                Cinema
              </label>
              <select
                id="showtime-cinema-filter"
                value={matchedCinema ? matchedCinema.slug : selectedCinema === 'all' ? 'all' : 'all'}
                onChange={(e) => updateFilters({ cinema: e.target.value })}
                className="min-h-11 w-full rounded-[10px] border border-[var(--border-strong)] bg-white px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-medium text-[var(--color-ink-black)] cursor-pointer"
              >
                <option value="all">All cinemas</option>
                {cinemas.map((cinema) => (
                  <option key={cinema.id} value={cinema.slug}>
                    {cinema.name}
                  </option>
                ))}
              </select>
            </div>

            {movie.formats.length > 1 && (
              <div className="col-span-1 sm:min-w-[130px]">
                <label
                  htmlFor="showtime-format-filter"
                  className="block text-[0.6875rem] font-extrabold uppercase tracking-[0.06em] text-[var(--text-muted)] mb-1"
                >
                  Format
                </label>
                <select
                  id="showtime-format-filter"
                  value={selectedFormat}
                  onChange={(e) => updateFilters({ format: e.target.value })}
                  className="min-h-11 w-full rounded-[10px] border border-[var(--border-strong)] bg-white px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-medium text-[var(--color-ink-black)] cursor-pointer"
                >
                  <option value="all">All formats</option>
                  {movie.formats.map((fmt) => (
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

      {/* Results, Loading, Error, or Empty State */}
      {error ? (
        <DiscoveryErrorCard
          error={error}
          contextLabel="Showtime Discovery API"
          onRetry={retry}
        />
      ) : isLoading && !showtimeResult ? (
        <ShowtimesSkeleton />
      ) : groupedByCinema.length > 0 ? (
        <div className={isRefreshing ? 'space-y-4 opacity-75 transition-opacity' : 'space-y-4'}>
          {groupedByCinema.map((group) => {
            const cinemaQuery = new URLSearchParams();
            if (selectedDate !== defaultDateKey) cinemaQuery.set('date', selectedDate);
            cinemaQuery.set('movie', movie.slug);
            const cinemaUrl = `/cinemas/${group.cinemaSlug}?${cinemaQuery.toString()}#screenings`;

            return (
              <article
                key={group.cinemaId}
                className="rounded-[14px] border border-[var(--border-subtle)] bg-white p-5 sm:p-6 shadow-[var(--shadow-paper-sm)]"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-dashed border-[var(--border-strong)]">
                  <div>
                    <h3 className="text-lg sm:text-xl font-extrabold tracking-[-0.02em] text-[var(--color-ink-black)]">
                      <Link to={cinemaUrl} className="hover:underline underline-offset-4">
                        {group.cinemaName}
                      </Link>
                    </h3>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {group.cinemaLocation}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-serif italic">{group.cinemaScreenSummary}</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="rounded border border-[var(--border-subtle)] bg-[var(--color-warm-cream)] px-2.5 py-1 text-xs font-bold text-[var(--color-ink-black)]">
                      {movie.language}
                    </span>
                    {group.minPrice !== null ? (
                      <span className="rounded border border-[var(--color-ink-black)]/15 bg-[var(--color-lime-green)]/45 px-2.5 py-1 text-xs font-extrabold text-[var(--color-ink-black)]">
                        From ₹{group.minPrice}
                      </span>
                    ) : (
                      <span className="rounded border border-[var(--border-strong)] bg-[var(--color-paper-beige)] px-2.5 py-1 text-xs font-bold text-[var(--color-ink-black)]">
                        {group.allElapsed ? 'Today’s slots elapsed' : 'All matching sold out'}
                      </span>
                    )}
                    <Link
                      to={cinemaUrl}
                      className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[var(--color-ink-black)] underline underline-offset-4 hover:opacity-75"
                    >
                      <span>View venue</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-3">
                  {group.shows.map((show) => (
                    <ShowtimeSlotButton
                      key={show.id}
                      show={show}
                      contextLabel={`${movie.title} · ${group.cinemaName}`}
                    />
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="mx-auto max-w-2xl py-4">
          <TicketCard
            variant="sides"
            tone="white"
            elevated
            stub={
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-bold text-[var(--text-muted)]">
                <span>Schedule · 0 Matching Screenings</span>
                <span className="font-serif italic">Try another date or cinema</span>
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
                No showtimes match these filters.
              </h3>
              <p className="mt-2 font-serif text-sm sm:text-base text-[var(--text-secondary)] max-w-md">
                {movie.title} has no scheduled slots for the selected date, cinema, and format
                combination.
              </p>

              <div className="mt-6">
                <Button
                  type="button"
                  variant="yellow"
                  size="md"
                  leftIcon={<RotateCcw className="h-4 w-4" />}
                  onClick={handleResetFilters}
                >
                  Reset filters
                </Button>
              </div>
            </div>
          </TicketCard>
        </div>
      )}
    </section>
  );
}
