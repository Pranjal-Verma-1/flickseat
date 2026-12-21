import { useRef, type KeyboardEvent } from 'react';
import { RotateCcw, Search, X } from 'lucide-react';
import { cn } from '../../lib/cn';
import type { MovieSortOption, ReleaseStatus } from '../../types/discovery';

export type { MovieSortOption };

interface MoviesToolbarProps {
  activeTab: ReleaseStatus;
  nowShowingCount: number | null;
  comingSoonCount: number | null;
  searchQuery: string;
  selectedGenre: string;
  selectedLanguage: string;
  sortBy: MovieSortOption;
  genres: readonly string[];
  languages: readonly string[];
  resultCount: number | null;
  totalInTab: number | null;
  isLoading?: boolean;
  isRefreshing?: boolean;
  hasActiveFilters: boolean;
  onTabChange: (tab: ReleaseStatus) => void;
  onSearchChange: (value: string) => void;
  onGenreChange: (value: string) => void;
  onLanguageChange: (value: string) => void;
  onSortChange: (value: MovieSortOption) => void;
  onClearAll: () => void;
}

export function MoviesToolbar({
  activeTab,
  nowShowingCount,
  comingSoonCount,
  searchQuery,
  selectedGenre,
  selectedLanguage,
  sortBy,
  genres,
  languages,
  resultCount,
  totalInTab,
  isLoading = false,
  isRefreshing = false,
  hasActiveFilters,
  onTabChange,
  onSearchChange,
  onGenreChange,
  onLanguageChange,
  onSortChange,
  onClearAll,
}: MoviesToolbarProps) {
  const nowTabRef = useRef<HTMLButtonElement>(null);
  const soonTabRef = useRef<HTMLButtonElement>(null);

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, current: ReleaseStatus) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      if (current === 'now-showing') {
        soonTabRef.current?.focus();
      } else {
        nowTabRef.current?.focus();
      }
    }
  };

  return (
    <div className="rounded-[16px] border border-[var(--border-subtle)] bg-white p-4 sm:p-5 shadow-[var(--shadow-paper-sm)] space-y-4">
      {/* Top Row: Release Status Tabs + Result Count & Clear All */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 pb-4 border-b border-dashed border-[var(--border-strong)]">
        <div
          role="tablist"
          aria-label="Film release status"
          className="inline-flex items-center gap-1.5 rounded-[10px] bg-[var(--color-warm-cream)] p-1 border border-[var(--border-subtle)] self-start"
        >
          <button
            ref={nowTabRef}
            id="tab-now-showing"
            type="button"
            role="tab"
            aria-selected={activeTab === 'now-showing'}
            onClick={() => onTabChange('now-showing')}
            onKeyDown={(e) => handleTabKeyDown(e, 'now-showing')}
            className={cn(
              'relative min-h-11 px-3.5 sm:px-4 py-2 rounded-[8px] text-sm font-bold tracking-[-0.01em] transition-colors cursor-pointer whitespace-nowrap',
              activeTab === 'now-showing'
                ? 'bg-[var(--color-ink-black)] text-white after:absolute after:inset-x-3 after:bottom-1 after:border-b-2 after:border-[var(--color-cinema-yellow)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--color-ink-black)] hover:bg-white/70',
            )}
          >
            Now Showing{nowShowingCount !== null ? ` (${nowShowingCount})` : ''}
          </button>

          <button
            ref={soonTabRef}
            id="tab-coming-soon"
            type="button"
            role="tab"
            aria-selected={activeTab === 'coming-soon'}
            onClick={() => onTabChange('coming-soon')}
            onKeyDown={(e) => handleTabKeyDown(e, 'coming-soon')}
            className={cn(
              'relative min-h-11 px-3.5 sm:px-4 py-2 rounded-[8px] text-sm font-bold tracking-[-0.01em] transition-colors cursor-pointer whitespace-nowrap',
              activeTab === 'coming-soon'
                ? 'bg-[var(--color-ink-black)] text-white after:absolute after:inset-x-3 after:bottom-1 after:border-b-2 after:border-[var(--color-cinema-yellow)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--color-ink-black)] hover:bg-white/70',
            )}
          >
            Coming Soon{comingSoonCount !== null ? ` (${comingSoonCount})` : ''}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
          <p
            role="status"
            aria-live="polite"
            className="text-xs sm:text-sm font-semibold text-[var(--text-secondary)]"
          >
            {isLoading && resultCount === null ? (
              'Loading programme…'
            ) : resultCount !== null ? (
              <>
                Showing <span className="font-extrabold text-[var(--color-ink-black)]">{resultCount}</span>
                {totalInTab !== null ? ` of ${totalInTab}` : ''}{' '}
                {activeTab === 'now-showing' ? 'Now Showing' : 'Coming Soon'}{' '}
                {(totalInTab ?? resultCount) === 1 ? 'film' : 'films'}
                {isRefreshing ? ' · Updating…' : ''}
              </>
            ) : (
              'Programme unavailable'
            )}
          </p>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--color-warm-cream)] px-3.5 py-2 text-xs font-bold text-[var(--color-ink-black)] hover:bg-[var(--color-paper-beige)] transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear all filters</span>
            </button>
          )}
        </div>
      </div>

      {/* Bottom Row: Search + Genre + Language + Sort */}
      <div className="grid grid-cols-2 sm:grid-cols-6 lg:grid-cols-12 gap-2.5 sm:gap-3">
        {/* Title Search */}
        <div className="col-span-2 sm:col-span-6 lg:col-span-5">
          <label htmlFor="movie-search" className="block text-xs font-bold uppercase tracking-[0.06em] text-[var(--text-muted)] mb-1.5">
            Search title
          </label>
          <div className="relative flex items-center">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--text-muted)]"
            />
            <input
              id="movie-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search by movie title…"
              className="min-h-11 w-full rounded-[10px] border border-[var(--border-strong)] bg-[var(--color-warm-cream)]/45 pl-10 pr-10 py-2 text-sm text-[var(--color-ink-black)] placeholder:text-[var(--text-muted)] focus:bg-white transition-colors [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search query"
                className="absolute right-0.5 inline-flex h-10 w-10 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--color-paper-beige)] hover:text-[var(--color-ink-black)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Genre Filter */}
        <div className="col-span-1 sm:col-span-2 lg:col-span-2">
          <label htmlFor="movie-genre" className="block text-xs font-bold uppercase tracking-[0.06em] text-[var(--text-muted)] mb-1.5">
            Genre
          </label>
          <select
            id="movie-genre"
            value={selectedGenre}
            onChange={(e) => onGenreChange(e.target.value)}
            className="min-h-11 w-full rounded-[10px] border border-[var(--border-strong)] bg-white px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-medium text-[var(--color-ink-black)] cursor-pointer"
          >
            <option value="all">All genres</option>
            {genres.map((genre) => (
              <option key={genre} value={genre}>
                {genre}
              </option>
            ))}
          </select>
        </div>

        {/* Language Filter */}
        <div className="col-span-1 sm:col-span-2 lg:col-span-3">
          <label htmlFor="movie-language" className="block text-xs font-bold uppercase tracking-[0.06em] text-[var(--text-muted)] mb-1.5">
            Language
          </label>
          <select
            id="movie-language"
            value={selectedLanguage}
            onChange={(e) => onLanguageChange(e.target.value)}
            className="min-h-11 w-full rounded-[10px] border border-[var(--border-strong)] bg-white px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-medium text-[var(--color-ink-black)] cursor-pointer"
          >
            <option value="all">All languages</option>
            {languages.map((lang) => (
              <option key={lang} value={lang}>
                {lang}
              </option>
            ))}
          </select>
        </div>

        {/* Sort */}
        <div className="col-span-2 sm:col-span-2 lg:col-span-2">
          <label htmlFor="movie-sort" className="block text-xs font-bold uppercase tracking-[0.06em] text-[var(--text-muted)] mb-1.5">
            Sort by
          </label>
          <select
            id="movie-sort"
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as MovieSortOption)}
            className="min-h-11 w-full rounded-[10px] border border-[var(--border-strong)] bg-white px-3 py-2 text-sm font-medium text-[var(--color-ink-black)] cursor-pointer"
          >
            <option value="title-asc">Title (A–Z)</option>
            <option value="title-desc">Title (Z–A)</option>
            <option value="runtime-asc">Runtime (Shortest)</option>
            <option value="runtime-desc">Runtime (Longest)</option>
          </select>
        </div>
      </div>
    </div>
  );
}
