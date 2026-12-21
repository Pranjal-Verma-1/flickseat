import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export type PerforatedTone =
  | 'white'
  | 'cream'
  | 'beige'
  | 'lavender'
  | 'lime'
  | 'yellow'
  | 'black';

interface PerforatedCardProps {
  children: ReactNode;
  orientation?: 'vertical' | 'horizontal';
  tone?: PerforatedTone;
  className?: string;
  innerClassName?: string;
}

const toneMap: Record<PerforatedTone, string> = {
  white: 'bg-white text-[var(--color-ink-black)]',
  cream: 'bg-[var(--color-warm-cream)] text-[var(--color-ink-black)]',
  beige: 'bg-[var(--color-paper-beige)] text-[var(--color-ink-black)]',
  lavender: 'bg-[var(--color-lavender)] text-[var(--color-ink-black)]',
  lime: 'bg-[var(--color-lime-green)] text-[var(--color-ink-black)]',
  yellow: 'bg-[var(--color-cinema-yellow)] text-[var(--color-ink-black)]',
  black: 'bg-[var(--color-ink-black)] text-white',
};

/**
 * Tactile postage-stamp / perforated paper stub surface.
 */
export function PerforatedCard({
  children,
  orientation = 'vertical',
  tone = 'white',
  className,
  innerClassName,
}: PerforatedCardProps) {
  return (
    <div className={cn('ticket-shadow-wrap', className)}>
      <div
        className={cn(
          orientation === 'vertical'
            ? 'perforated-mask-vertical px-6 py-7'
            : 'perforated-mask-horizontal px-7 py-6',
          toneMap[tone],
          innerClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}
