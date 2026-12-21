import { Clock } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  COLD_START_NOTICE_COPY,
  DEFAULT_COLD_START_NOTICE_DELAY_MS,
  shouldShowColdStartNotice,
} from '../../lib/coldStartNotice';

interface ColdStartNoticeProps {
  active: boolean;
  delayMs?: number;
  className?: string;
}

/**
 * Displays a calm, non-intrusive notice only after an initial request remains
 * pending beyond `delayMs` (targeting free-tier idle wake-ups).
 * Never polls, suppresses errors, or flashes during fast responses.
 */
export function ColdStartNotice({
  active,
  delayMs = DEFAULT_COLD_START_NOTICE_DELAY_MS,
  className = '',
}: ColdStartNoticeProps) {
  const [hasElapsedDelay, setHasElapsedDelay] = useState(false);

  useEffect(() => {
    if (!active) {
      setHasElapsedDelay(false);
      return;
    }

    const timerId = window.setTimeout(() => {
      setHasElapsedDelay(true);
    }, delayMs);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [active, delayMs]);

  if (!shouldShowColdStartNotice(active, hasElapsedDelay)) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="cold-start-notice"
      className={`rounded-[14px] border border-[var(--border-strong)] bg-[var(--color-warm-cream)] px-4 py-3.5 shadow-[var(--shadow-paper-sm)] ${className}`.trim()}
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
        <span className="inline-flex items-center gap-1.5 self-start rounded bg-[var(--color-cinema-yellow)]/75 border border-[var(--color-ink-black)]/20 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.08em] text-[var(--color-ink-black)] whitespace-nowrap shrink-0">
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {COLD_START_NOTICE_COPY.badge}
        </span>
        <div className="space-y-0.5 min-w-0">
          <p className="text-xs sm:text-sm font-bold text-[var(--color-ink-black)]">
            {COLD_START_NOTICE_COPY.heading}
          </p>
          <p className="font-serif text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
            {COLD_START_NOTICE_COPY.body}
          </p>
        </div>
      </div>
    </div>
  );
}
