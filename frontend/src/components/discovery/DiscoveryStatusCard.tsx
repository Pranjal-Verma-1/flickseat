import { RotateCcw, WifiOff } from 'lucide-react';
import { Button } from '../ui/Button';
import { Sticker } from '../ui/Sticker';
import { TicketCard } from '../ui/TicketCard';
import type { DiscoveryApiError } from '../../types/discovery';

interface DiscoveryErrorCardProps {
  error: DiscoveryApiError;
  title?: string;
  contextLabel?: string;
  onRetry?: () => void;
  secondaryAction?: {
    label: string;
    to: string;
  };
}

export function DiscoveryErrorCard({
  error,
  title,
  contextLabel = 'Discovery Service',
  onRetry,
  secondaryAction,
}: DiscoveryErrorCardProps) {
  const isNetwork = error.code === 'NETWORK_ERROR';
  const isConflict = error.code === 'CONFLICT';
  const isBadRequest = error.code === 'BAD_REQUEST';
  const isInvalid = error.code === 'INVALID_RESPONSE';

  const badge = isNetwork
    ? 'Backend Offline'
    : isConflict
      ? 'Inventory Unavailable'
      : isBadRequest
        ? 'Invalid Filters'
        : isInvalid
          ? 'Schema Mismatch'
          : 'Server Error';

  const heading =
    title ??
    (isNetwork
      ? 'Unable to load live FlickSeat listings.'
      : isConflict
        ? 'Seat inventory is not ready for this screening.'
        : isBadRequest
          ? 'Some filter parameters were rejected.'
          : 'Live listings are temporarily unavailable.');

  return (
    <div className="mx-auto max-w-2xl py-4 sm:py-8" role="alert">
      <TicketCard
        variant="sides"
        tone="white"
        elevated
        stub={
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <WifiOff className="h-3.5 w-3.5 text-[#202020]" aria-hidden="true" />
              {contextLabel} · HTTP {error.status || 'OFFLINE'}
            </span>
            <span className="font-serif italic">No fallback fake inventory shown</span>
          </div>
        }
      >
        <div className="flex flex-col items-center text-center py-2 space-y-4">
          <Sticker tone={isNetwork ? 'yellow' : 'lavender'} shape="stamp" rotation={-2}>
            <span className="text-xs font-extrabold uppercase tracking-[0.05em]">
              {badge}
            </span>
          </Sticker>

          <h2 className="text-xl sm:text-2xl font-extrabold tracking-[-0.02em] text-[#202020]">
            {heading}
          </h2>

          <p className="font-serif text-sm sm:text-base text-[var(--text-secondary)] max-w-md leading-relaxed">
            {error.message}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {onRetry && (
              <Button
                type="button"
                variant="yellow"
                size="md"
                leftIcon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
                onClick={onRetry}
              >
                Retry request
              </Button>
            )}
            {secondaryAction && (
              <Button to={secondaryAction.to} variant="outline" size="md">
                {secondaryAction.label}
              </Button>
            )}
          </div>
        </div>
      </TicketCard>
    </div>
  );
}
