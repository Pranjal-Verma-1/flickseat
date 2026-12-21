import { RotateCcw } from 'lucide-react';
import { TicketCard } from '../ui/TicketCard';
import { Sticker } from '../ui/Sticker';
import { Button } from '../ui/Button';

interface CinemasEmptyStateProps {
  searchQuery: string;
  selectedArea: string;
  selectedFormat: string;
  onClearAll: () => void;
}

export function CinemasEmptyState({
  searchQuery,
  selectedArea,
  selectedFormat,
  onClearAll,
}: CinemasEmptyStateProps) {
  const activeFilters = [
    searchQuery.trim() ? `Venue: “${searchQuery.trim()}”` : null,
    selectedArea !== 'all' ? `Area: ${selectedArea}` : null,
    selectedFormat !== 'all' ? `Format: ${selectedFormat}` : null,
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-2xl py-6 sm:py-10">
      <TicketCard
        variant="sides"
        tone="white"
        elevated
        stub={
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-bold text-[var(--text-muted)]">
            <span>Venue Directory · 0 Matches</span>
            <span className="font-serif italic">Try clearing one filter</span>
          </div>
        }
      >
        <div className="flex flex-col items-center text-center py-2">
          <Sticker tone="lavender" shape="stamp" rotation={-3}>
            <span className="text-xs font-extrabold uppercase tracking-[0.05em]">
              No Venues
            </span>
          </Sticker>

          <h2 className="mt-5 text-2xl sm:text-3xl font-extrabold tracking-[-0.025em] text-[var(--color-ink-black)]">
            No cinemas match those filters.
          </h2>

          <p className="mt-2.5 font-serif text-base text-[var(--text-secondary)] max-w-md">
            None of our fictional demo houses match that venue name, neighborhood, or format
            combination.
          </p>

          {activeFilters.length > 0 && (
            <p className="mt-2 text-xs font-semibold text-[var(--text-muted)]">
              Active filters: {activeFilters.join(' · ')}
            </p>
          )}

          <div className="mt-6">
            <Button
              type="button"
              variant="yellow"
              size="md"
              leftIcon={<RotateCcw className="h-4 w-4" />}
              onClick={onClearAll}
            >
              Clear all filters
            </Button>
          </div>
        </div>
      </TicketCard>
    </div>
  );
}
