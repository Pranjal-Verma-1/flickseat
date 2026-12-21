import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';
import { TicketPerforation } from '../brand/TicketShapeSvg';

export type TicketCutoutVariant = 'corners' | 'sides' | 'arch';
export type TicketTone = 'white' | 'cream' | 'beige' | 'yellow' | 'black' | 'lavender';

interface TicketCardProps {
  children: ReactNode;
  stub?: ReactNode;
  variant?: TicketCutoutVariant;
  notchSize?: 'sm' | 'md' | 'lg';
  tone?: TicketTone;
  interactive?: boolean;
  elevated?: boolean;
  className?: string;
  innerClassName?: string;
}

const toneStyles: Record<TicketTone, string> = {
  white: 'bg-white text-[var(--color-ink-black)]',
  cream: 'bg-[var(--color-warm-cream)] text-[var(--color-ink-black)]',
  beige: 'bg-[var(--color-paper-beige)] text-[var(--color-ink-black)]',
  yellow: 'bg-[var(--color-cinema-yellow)] text-[var(--color-ink-black)]',
  black: 'bg-[var(--color-ink-black)] text-white',
  lavender: 'bg-[var(--color-lavender)] text-[var(--color-ink-black)]',
};

const cutoutClassMap: Record<TicketCutoutVariant, string> = {
  corners: 'ticket-mask-corners',
  sides: 'ticket-mask-sides',
  arch: 'ticket-mask-arch-top',
};

const notchSizeMap = {
  sm: 'ticket-mask-corners-sm',
  md: '',
  lg: 'ticket-mask-corners-lg',
};

/**
 * Editorial ticket card using CSS radial-gradient concave cutout masks
 * and drop-shadow wrapper so shadows hug the notched silhouette.
 */
export function TicketCard({
  children,
  stub,
  variant = 'corners',
  notchSize = 'md',
  tone = 'white',
  interactive = false,
  elevated = false,
  className,
  innerClassName,
}: TicketCardProps) {
  return (
    <div
      className={cn(
        elevated ? 'ticket-shadow-wrap--elevated' : 'ticket-shadow-wrap',
        interactive &&
          'transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1',
        className,
      )}
    >
      <div
        className={cn(
          'relative overflow-hidden',
          cutoutClassMap[variant],
          variant === 'corners' && notchSizeMap[notchSize],
          toneStyles[tone],
          innerClassName,
        )}
      >
        <div className={cn(stub ? 'p-6 sm:p-8 pb-5' : 'p-6 sm:p-8')}>
          {children}
        </div>

        {stub && (
          <>
            <div className="px-6 sm:px-8">
              <TicketPerforation
                className={cn(
                  tone === 'black' ? 'border-white/25' : 'border-[var(--border-strong)]',
                )}
              />
            </div>
            <div className="px-6 sm:px-8 py-4 sm:py-5">{stub}</div>
          </>
        )}
      </div>
    </div>
  );
}
