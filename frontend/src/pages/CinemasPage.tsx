import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Container } from '../components/ui/Container';
import { PaperTexture } from '../components/brand/PaperTexture';
import { CinemasHero } from '../components/cinemas/CinemasHero';
import { CinemasToolbar } from '../components/cinemas/CinemasToolbar';
import { CinemaCatalogCard } from '../components/cinemas/CinemaCatalogCard';
import { CinemasEmptyState } from '../components/cinemas/CinemasEmptyState';
import { DiscoveryErrorCard } from '../components/discovery/DiscoveryStatusCard';
import { CinemaGridSkeleton } from '../components/discovery/DiscoverySkeletons';
import { useDiscoveryQuery } from '../hooks/useDiscovery';
import { discoveryClient } from '../lib/discoveryClient';
import { usePageTitle } from '../lib/usePageTitle';
import type { CinemaSortOption, ScreeningFormat } from '../types/discovery';

const VALID_SORTS = new Set<CinemaSortOption>(['name-asc', 'name-desc']);
const VALID_FORMATS = new Set<ScreeningFormat>(['70mm', '35mm', 'IMAX', '2D']);

export function CinemasPage() {
  usePageTitle('Cinemas — The FlickSeat Venues');
  const [searchParams, setSearchParams] = useSearchParams();

  const urlSearchQuery = searchParams.get('q') ?? '';
  const selectedArea = searchParams.get('area') ?? 'all';
  const rawFormat = searchParams.get('format') ?? 'all';
  const selectedFormat: ScreeningFormat | 'all' = VALID_FORMATS.has(rawFormat as ScreeningFormat)
    ? (rawFormat as ScreeningFormat)
    : 'all';
  const rawSort = (searchParams.get('sort') ?? 'name-asc') as CinemaSortOption;
  const sortBy: CinemaSortOption = VALID_SORTS.has(rawSort) ? rawSort : 'name-asc';

  const [searchInput, setSearchInput] = useState(urlSearchQuery);
  const debounceTimerRef = useRef<number | null>(null);
  const searchParamsRef = useRef(searchParams);
  searchParamsRef.current = searchParams;

  useEffect(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setSearchInput(urlSearchQuery);
  }, [urlSearchQuery]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const handleSearchChange = (nextValue: string) => {
    setSearchInput(nextValue);
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    const prevTrimmed = (searchParamsRef.current.get('q') ?? '').trim();
    const delayMs = nextValue.trim().length === 0 ? 0 : 250;

    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      const trimmed = nextValue.trim();
      const next = new URLSearchParams(searchParamsRef.current);
      if (trimmed.length === 0) {
        next.delete('q');
      } else {
        next.set('q', trimmed);
      }
      setSearchParams(next, { replace: prevTrimmed.length > 0 && trimmed.length > 0 });
    }, delayMs);
  };

  const effectiveQuery = urlSearchQuery.trim();
  const effectiveArea = selectedArea !== 'all' ? selectedArea : undefined;
  const effectiveFormat = selectedFormat !== 'all' ? selectedFormat : undefined;

  const {
    data: cinemaData,
    isLoading,
    isRefreshing,
    error,
    retry,
  } = useDiscoveryQuery(
    (signal) =>
      discoveryClient.listCinemas(
        {
          q: effectiveQuery || undefined,
          area: effectiveArea,
          format: effectiveFormat,
          sort: sortBy,
        },
        signal,
      ),
    [effectiveQuery, effectiveArea, effectiveFormat, sortBy],
  );

  const [unfilteredTotal, setUnfilteredTotal] = useState<number | null>(null);
  const hasFilters = Boolean(effectiveQuery || effectiveArea || effectiveFormat);

  useEffect(() => {
    if (cinemaData && !hasFilters) {
      setUnfilteredTotal(cinemaData.count);
    }
  }, [cinemaData, hasFilters]);

  const updateParams = (updates: {
    area?: string;
    format?: string;
    sort?: CinemaSortOption;
  }) => {
    const next = new URLSearchParams(searchParams);

    const nextArea = updates.area !== undefined ? updates.area : selectedArea;
    const nextFormat = updates.format !== undefined ? updates.format : selectedFormat;
    const nextSort = updates.sort !== undefined ? updates.sort : sortBy;

    if (nextArea === 'all') next.delete('area');
    else next.set('area', nextArea);

    if (nextFormat === 'all') next.delete('format');
    else next.set('format', nextFormat);

    if (nextSort === 'name-asc') next.delete('sort');
    else next.set('sort', nextSort);

    setSearchParams(next);
  };

  const handleClearAll = () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setSearchInput('');
    setSearchParams(new URLSearchParams());
  };

  const areas = cinemaData?.areas ?? [];
  const formats = cinemaData?.formats ?? [];
  const safeArea = areas.includes(selectedArea) ? selectedArea : 'all';
  const safeFormat =
    selectedFormat !== 'all' && formats.includes(selectedFormat) ? selectedFormat : 'all';

  const cinemas = cinemaData?.cinemas ?? [];
  const hasActiveFilters =
    searchInput.trim().length > 0 ||
    effectiveQuery.length > 0 ||
    selectedArea !== 'all' ||
    selectedFormat !== 'all' ||
    sortBy !== 'name-asc';

  return (
    <div className="relative pb-16 sm:pb-20 overflow-hidden">
      <PaperTexture variant="cream" />

      <div className="relative z-10">
        <CinemasHero />

        <Container className="space-y-8">
          <CinemasToolbar
            searchQuery={searchInput}
            selectedArea={safeArea}
            selectedFormat={safeFormat}
            sortBy={sortBy}
            areas={areas}
            formats={formats}
            resultCount={error ? null : cinemaData ? cinemaData.count : null}
            totalCount={unfilteredTotal}
            isLoading={isLoading}
            isRefreshing={isRefreshing}
            hasActiveFilters={hasActiveFilters}
            onSearchChange={handleSearchChange}
            onAreaChange={(area) => updateParams({ area })}
            onFormatChange={(format) => updateParams({ format })}
            onSortChange={(sort) => updateParams({ sort })}
            onClearAll={handleClearAll}
          />

          {error ? (
            <DiscoveryErrorCard
              error={error}
              contextLabel="Cinema Directory API"
              onRetry={retry}
              secondaryAction={{ label: 'Return home', to: '/' }}
            />
          ) : isLoading && !cinemaData ? (
            <CinemaGridSkeleton count={3} />
          ) : cinemas.length > 0 ? (
            <div
              className={
                isRefreshing
                  ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6 items-stretch opacity-75 transition-opacity'
                  : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6 items-stretch transition-opacity'
              }
            >
              {cinemas.map((cinema) => (
                <CinemaCatalogCard key={cinema.id} cinema={cinema} />
              ))}
            </div>
          ) : (
            <CinemasEmptyState
              searchQuery={effectiveQuery}
              selectedArea={selectedArea}
              selectedFormat={selectedFormat}
              onClearAll={handleClearAll}
            />
          )}

          <p className="pt-2 text-center font-serif italic text-xs sm:text-sm text-[var(--text-muted)]">
            Cinema venues, auditorium geometries, and daily screening counts are served from the FlickSeat API.
          </p>
        </Container>
      </div>
    </div>
  );
}
