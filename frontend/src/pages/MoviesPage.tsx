import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Container } from '../components/ui/Container';
import { PaperTexture } from '../components/brand/PaperTexture';
import { MoviesHero } from '../components/movies/MoviesHero';
import { MoviesToolbar } from '../components/movies/MoviesToolbar';
import { MovieCatalogCard } from '../components/movies/MovieCatalogCard';
import { MoviesEmptyState } from '../components/movies/MoviesEmptyState';
import { DiscoveryErrorCard } from '../components/discovery/DiscoveryStatusCard';
import { MovieGridSkeleton } from '../components/discovery/DiscoverySkeletons';
import { useDiscoveryQuery } from '../hooks/useDiscovery';
import { deriveTabCatalogFromFullList } from '../lib/discoveryAdapters';
import { discoveryClient } from '../lib/discoveryClient';
import { usePageTitle } from '../lib/usePageTitle';
import type { MovieSortOption, ReleaseStatus } from '../types/discovery';

const VALID_SORTS = new Set<MovieSortOption>([
  'title-asc',
  'title-desc',
  'runtime-asc',
  'runtime-desc',
]);

export function MoviesPage() {
  usePageTitle('Movies — The FlickSeat Programme');
  const [searchParams, setSearchParams] = useSearchParams();

  const rawTab = searchParams.get('tab') ?? searchParams.get('status');
  const activeTab: ReleaseStatus =
    rawTab === 'coming-soon' ? 'coming-soon' : 'now-showing';
  const urlSearchQuery = searchParams.get('q') ?? '';
  const selectedGenre = searchParams.get('genre') ?? 'all';
  const selectedLanguage = searchParams.get('lang') ?? 'all';
  const rawSort = (searchParams.get('sort') ?? 'title-asc') as MovieSortOption;
  const sortBy: MovieSortOption = VALID_SORTS.has(rawSort) ? rawSort : 'title-asc';

  const [searchInput, setSearchInput] = useState(urlSearchQuery);
  const debounceTimerRef = useRef<number | null>(null);
  const searchParamsRef = useRef(searchParams);
  searchParamsRef.current = searchParams;

  // Keep local search input synchronized with browser Back/Forward or filter resets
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
  const effectiveGenre = selectedGenre !== 'all' ? selectedGenre : undefined;
  const effectiveLang = selectedLanguage !== 'all' ? selectedLanguage : undefined;
  const hasFacetOrSearchFilters =
    effectiveQuery.length > 0 || Boolean(effectiveGenre) || Boolean(effectiveLang);
  const needsFilteredFetch = hasFacetOrSearchFilters || sortBy !== 'title-asc';

  const {
    data: allCatalogData,
    isLoading: isAllCatalogLoading,
    isRefreshing: isAllCatalogRefreshing,
    error: allCatalogError,
    retry: retryAllCatalog,
  } = useDiscoveryQuery((signal) => discoveryClient.listMovies({}, signal), []);

  const {
    data: filteredCatalogData,
    isLoading: isFilteredLoading,
    isRefreshing: isFilteredRefreshing,
    error: filteredError,
    retry: retryFiltered,
  } = useDiscoveryQuery(
    (signal) =>
      discoveryClient.listMovies(
        {
          status: activeTab,
          q: effectiveQuery || undefined,
          genre: effectiveGenre,
          language: effectiveLang,
          sort: sortBy,
        },
        signal,
      ),
    [activeTab, effectiveQuery, effectiveGenre, effectiveLang, sortBy],
    { enabled: needsFilteredFetch },
  );

  const derivedTabData = useMemo(
    () =>
      !needsFilteredFetch && allCatalogData
        ? deriveTabCatalogFromFullList(allCatalogData, activeTab)
        : null,
    [needsFilteredFetch, allCatalogData, activeTab],
  );

  const catalogData = needsFilteredFetch ? filteredCatalogData : derivedTabData;
  const isLoading = needsFilteredFetch ? isFilteredLoading : isAllCatalogLoading;
  const isRefreshing = needsFilteredFetch ? isFilteredRefreshing : isAllCatalogRefreshing;
  const error = needsFilteredFetch ? filteredError : allCatalogError;

  const [tabTotals, setTabTotals] = useState<{
    'now-showing': number | null;
    'coming-soon': number | null;
  }>({ 'now-showing': null, 'coming-soon': null });

  // Track unfiltered tab total whenever loaded without resetting on filtered views
  useEffect(() => {
    if (catalogData && !hasFacetOrSearchFilters) {
      const nextCount = catalogData.count;
      setTabTotals((prev) =>
        prev[activeTab] === nextCount ? prev : { ...prev, [activeTab]: nextCount },
      );
    }
  }, [catalogData, activeTab, hasFacetOrSearchFilters]);

  // Query sibling tab match count only when the current filtered result set is empty
  const otherTab: ReleaseStatus = activeTab === 'now-showing' ? 'coming-soon' : 'now-showing';
  const shouldCheckOtherTab =
    Boolean(catalogData && catalogData.movies.length === 0 && !error && hasFacetOrSearchFilters);

  const { data: otherTabData } = useDiscoveryQuery(
    (signal) =>
      discoveryClient.listMovies(
        {
          status: otherTab,
          q: effectiveQuery || undefined,
          genre: effectiveGenre,
          language: effectiveLang,
          sort: sortBy,
        },
        signal,
      ),
    [otherTab, effectiveQuery, effectiveGenre, effectiveLang, sortBy],
    { enabled: shouldCheckOtherTab },
  );

  const updateParams = (updates: {
    tab?: ReleaseStatus;
    genre?: string;
    lang?: string;
    sort?: MovieSortOption;
  }) => {
    const next = new URLSearchParams(searchParams);

    const nextTab = updates.tab ?? activeTab;
    const nextGenre = updates.genre !== undefined ? updates.genre : selectedGenre;
    const nextLang = updates.lang !== undefined ? updates.lang : selectedLanguage;
    const nextSort = updates.sort !== undefined ? updates.sort : sortBy;

    if (nextTab === 'now-showing') next.delete('tab');
    else next.set('tab', nextTab);

    if (nextGenre === 'all') next.delete('genre');
    else next.set('genre', nextGenre);

    if (nextLang === 'all') next.delete('lang');
    else next.set('lang', nextLang);

    if (nextSort === 'title-asc') next.delete('sort');
    else next.set('sort', nextSort);

    setSearchParams(next);
  };

  const handleClearAll = () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setSearchInput('');
    const next = new URLSearchParams();
    if (activeTab !== 'now-showing') {
      next.set('tab', activeTab);
    }
    setSearchParams(next);
  };

  const genres = catalogData?.genres ?? [];
  const languages = catalogData?.languages ?? [];
  const safeGenreValue = genres.includes(selectedGenre) ? selectedGenre : 'all';
  const safeLangValue = languages.includes(selectedLanguage) ? selectedLanguage : 'all';

  const movies = catalogData?.movies ?? [];
  const hasActiveFilters =
    searchInput.trim().length > 0 ||
    effectiveQuery.length > 0 ||
    selectedGenre !== 'all' ||
    selectedLanguage !== 'all' ||
    sortBy !== 'title-asc';

  const initialNowShowingCount = allCatalogData
    ? allCatalogData.movies.filter((m) => m.releaseStatus === 'now-showing').length
    : null;
  const initialComingSoonCount = allCatalogData
    ? allCatalogData.movies.filter((m) => m.releaseStatus === 'coming-soon').length
    : null;

  const handleRetry = () => {
    if (needsFilteredFetch) {
      retryFiltered();
    }
    if (!needsFilteredFetch || allCatalogError) {
      retryAllCatalog();
    }
  };

  return (
    <div className="relative pb-16 sm:pb-20 overflow-hidden">
      <PaperTexture variant="cream" />

      <div className="relative z-10">
        <MoviesHero
          totalCount={allCatalogData?.count ?? null}
          isLoading={isAllCatalogLoading}
          hasError={Boolean(allCatalogError)}
        />

        <Container className="space-y-8">
          <MoviesToolbar
            activeTab={activeTab}
            nowShowingCount={tabTotals['now-showing'] ?? initialNowShowingCount}
            comingSoonCount={tabTotals['coming-soon'] ?? initialComingSoonCount}
            searchQuery={searchInput}
            selectedGenre={safeGenreValue}
            selectedLanguage={safeLangValue}
            sortBy={sortBy}
            genres={genres}
            languages={languages}
            resultCount={error ? null : catalogData ? catalogData.count : null}
            totalInTab={tabTotals[activeTab]}
            isLoading={isLoading}
            isRefreshing={isRefreshing}
            hasActiveFilters={hasActiveFilters}
            onTabChange={(tab) => updateParams({ tab })}
            onSearchChange={handleSearchChange}
            onGenreChange={(genre) => updateParams({ genre })}
            onLanguageChange={(lang) => updateParams({ lang })}
            onSortChange={(sort) => updateParams({ sort })}
            onClearAll={handleClearAll}
          />

          <div
            role="tabpanel"
            aria-labelledby={
              activeTab === 'now-showing' ? 'tab-now-showing' : 'tab-coming-soon'
            }
          >
            {error ? (
              <DiscoveryErrorCard
                error={error}
                contextLabel="Movie Catalog API"
                onRetry={handleRetry}
                secondaryAction={{ label: 'Return home', to: '/' }}
              />
            ) : isLoading && !catalogData ? (
              <MovieGridSkeleton count={4} />
            ) : movies.length > 0 ? (
              <div
                className={
                  isRefreshing
                    ? 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-6 items-stretch opacity-75 transition-opacity'
                    : 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-6 items-stretch transition-opacity'
                }
              >
                {movies.map((movie, index) => (
                  <MovieCatalogCard
                    key={movie.id}
                    movie={movie}
                    eagerImage={index < 4}
                  />
                ))}
              </div>
            ) : (
              <MoviesEmptyState
                activeTab={activeTab}
                searchQuery={effectiveQuery}
                selectedGenre={selectedGenre}
                selectedLanguage={selectedLanguage}
                otherTabMatchCount={otherTabData?.count ?? 0}
                onClearAll={handleClearAll}
                onSwitchTab={(tab) => updateParams({ tab })}
              />
            )}
          </div>
        </Container>
      </div>
    </div>
  );
}
