import { RotateCcw, Search, X } from 'lucide-react';
import type { CinemaSortOption, ScreeningFormat } from '../../types/discovery';

export type { CinemaSortOption };

interface CinemasToolbarProps {
  searchQuery: string;
  selectedArea: string;
  selectedFormat: string;
  sortBy: CinemaSortOption;
  areas: readonly string[];
  formats: readonly ScreeningFormat[];
  resultCount: number | null;
  totalCount: number | null;
  isLoading?: boolean;
  isRefreshing?: boolean;
  hasActiveFilters: boolean;
  onSearchChange: (value: string) => void;
  onAreaChange: (value: string) => void;
  onFormatChange: (value: string) => void;
  onSortChange: (value: CinemaSortOption) => void;
  onClearAll: () => void;
}

export function CinemasToolbar({
  searchQuery,
  selectedArea,
  selectedFormat,
  sortBy,
  areas,
  formats,
  resultCount,
  totalCount,
  isLoading = false,
  isRefreshing = false,
  hasActiveFilters,
  onSearchChange,
  onAreaChange,
  onFormatChange,
  onSortChange,
  onClearAll,
}: CinemasToolbarProps) {
  return (
    <div className="rounded-[16px] border border-[var(--border-subtle)] bg-white p-4 sm:p-5 shadow-[var(--shadow-paper-sm)] space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-dashed border-[var(--border-strong)]">
        <p
          role="status"
          aria-live="polite"
          className="text-xs sm:text-sm font-semibold text-[var(--text-secondary)]"
        >
          {isLoading && resultCount === null ? (
            'Loading cinemas…'
          ) : resultCount !== null ? (
            <>
              Showing <span className="font-extrabold text-[var(--color-ink-black)]">{resultCount}</span>
              {totalCount !== null ? ` of ${totalCount}` : ''}{' '}
              {(totalCount ?? resultCount) === 1 ? 'cinema' : 'cinemas'}
              {isRefreshing ? ' · Updating…' : ''}
            </>
          ) : (
            'Directory unavailable'
          )}
        </p>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex min-h-9 self-start sm:self-auto items-center gap-1.5 rounded-[8px] border border-[var(--border-strong)] bg-[var(--color-warm-cream)] px-3 py-1.5 text-xs font-bold text-[var(--color-ink-black)] hover:bg-[var(--color-paper-beige)] transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear all filters</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-6 lg:grid-cols-12 gap-2.5 sm:gap-3">
        {/* Cinema Name Search */}
        <div className="col-span-2 sm:col-span-6 lg:col-span-5">
          <label
            htmlFor="cinema-search"
            className="block text-xs font-bold uppercase tracking-[0.06em] text-[var(--text-muted)] mb-1.5"
          >
            Search cinema
          </label>
          <div className="relative flex items-center">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--text-muted)]"
            />
            <input
              id="cinema-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search by venue name…"
              className="min-h-11 w-full rounded-[10px] border border-[var(--border-strong)] bg-[var(--color-warm-cream)]/45 pl-10 pr-10 py-2 text-sm text-[var(--color-ink-black)] placeholder:text-[var(--text-muted)] focus:bg-white transition-colors [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear cinema search"
                className="absolute right-2 inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--color-paper-beige)] hover:text-[var(--color-ink-black)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Area Filter */}
        <div className="col-span-1 sm:col-span-2 lg:col-span-3">
          <label
            htmlFor="cinema-area"
            className="block text-xs font-bold uppercase tracking-[0.06em] text-[var(--text-muted)] mb-1.5"
          >
            Area
          </label>
          <select
            id="cinema-area"
            value={selectedArea}
            onChange={(e) => onAreaChange(e.target.value)}
            className="min-h-11 w-full rounded-[10px] border border-[var(--border-strong)] bg-white px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-medium text-[var(--color-ink-black)] cursor-pointer"
          >
            <option value="all">All areas</option>
            {areas.map((area) => (
              <option key={area} value={area}>
                {area}
              </option>
            ))}
          </select>
        </div>

        {/* Format Filter */}
        <div className="col-span-1 sm:col-span-2 lg:col-span-2">
          <label
            htmlFor="cinema-format"
            className="block text-xs font-bold uppercase tracking-[0.06em] text-[var(--text-muted)] mb-1.5"
          >
            Format
          </label>
          <select
            id="cinema-format"
            value={selectedFormat}
            onChange={(e) => onFormatChange(e.target.value)}
            className="min-h-11 w-full rounded-[10px] border border-[var(--border-strong)] bg-white px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-medium text-[var(--color-ink-black)] cursor-pointer"
          >
            <option value="all">All formats</option>
            {formats.map((format) => (
              <option key={format} value={format}>
                {format}
              </option>
            ))}
          </select>
        </div>

        {/* Alphabetical Sort */}
        <div className="col-span-2 sm:col-span-2 lg:col-span-2">
          <label
            htmlFor="cinema-sort"
            className="block text-xs font-bold uppercase tracking-[0.06em] text-[var(--text-muted)] mb-1.5"
          >
            Sort by
          </label>
          <select
            id="cinema-sort"
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as CinemaSortOption)}
            className="min-h-11 w-full rounded-[10px] border border-[var(--border-strong)] bg-white px-3 py-2 text-sm font-medium text-[var(--color-ink-black)] cursor-pointer"
          >
            <option value="name-asc">Name (A–Z)</option>
            <option value="name-desc">Name (Z–A)</option>
          </select>
        </div>
      </div>
    </div>
  );
}
