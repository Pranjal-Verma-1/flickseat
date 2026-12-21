import { RotateCcw } from 'lucide-react';
import { TicketCard } from '../ui/TicketCard';
import { Sticker } from '../ui/Sticker';
import { Button } from '../ui/Button';
import type { ReleaseStatus } from '../../types/discovery';

interface MoviesEmptyStateProps {
  activeTab: ReleaseStatus;
  searchQuery: string;
  selectedGenre: string;
  selectedLanguage: string;
  otherTabMatchCount: number;
  onClearAll: () => void;
  onSwitchTab: (tab: ReleaseStatus) => void;
}

export function MoviesEmptyState({
  activeTab,
  searchQuery,
  selectedGenre,
  selectedLanguage,
  otherTabMatchCount,
  onClearAll,
  onSwitchTab,
}: MoviesEmptyStateProps) {
  const otherTabLabel = activeTab === 'now-showing' ? 'Coming Soon' : 'Now Showing';
  const otherTabValue: ReleaseStatus = activeTab === 'now-showing' ? 'coming-soon' : 'now-showing';

  const activeDescriptions = [
    searchQuery.trim() ? `Title: “${searchQuery.trim()}”` : null,
    selectedGenre !== 'all' ? `Genre: ${selectedGenre}` : null,
    selectedLanguage !== 'all' ? `Language: ${selectedLanguage}` : null,
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-2xl py-6 sm:py-10">
      <TicketCard
        variant="sides"
        tone="white"
        elevated
        stub={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-extrabold uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Programme Check · 0 Matches
            </span>
            <span className="font-serif italic text-xs text-[var(--text-secondary)]">
              Try widening your filters
            </span>
          </div>
        }
      >
        <div className="flex flex-col items-center text-center py-2">
          <Sticker tone="lavender" shape="stamp" rotation={-3}>
            <span className="text-xs font-extrabold uppercase tracking-[0.05em]">
              Empty Reel
            </span>
          </Sticker>

          <h2 className="mt-5 text-2xl sm:text-3xl font-extrabold tracking-[-0.025em] text-[var(--color-ink-black)]">
            No films match those filters.
          </h2>

          <p className="mt-2.5 font-serif text-base text-[var(--text-secondary)] max-w-md">
            We checked the {activeTab === 'now-showing' ? 'Now Showing' : 'Coming Soon'} slate
            and came up empty.
          </p>

          {activeDescriptions.length > 0 && (
            <p className="mt-2 text-xs font-semibold text-[var(--text-muted)]">
              Active filters: {activeDescriptions.join(' · ')}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button
              type="button"
              variant="yellow"
              size="md"
              leftIcon={<RotateCcw className="h-4 w-4" />}
              onClick={onClearAll}
            >
              Clear all filters
            </Button>

            {otherTabMatchCount > 0 && (
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={() => onSwitchTab(otherTabValue)}
              >
                View {otherTabMatchCount} in {otherTabLabel}
              </Button>
            )}
          </div>
        </div>
      </TicketCard>
    </div>
  );
}
