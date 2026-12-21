import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export type StickerTone = 'lavender' | 'lime' | 'yellow' | 'black' | 'white';
export type StickerShape = 'stamp' | 'ticket' | 'seal';

interface StickerProps {
  children: ReactNode;
  tone?: StickerTone;
  shape?: StickerShape;
  rotation?: number;
  className?: string;
}

const toneMap: Record<StickerTone, string> = {
  lavender: 'bg-[var(--color-lavender)] text-[var(--color-ink-black)]',
  lime: 'bg-[var(--color-lime-green)] text-[var(--color-ink-black)]',
  yellow: 'bg-[var(--color-cinema-yellow)] text-[var(--color-ink-black)]',
  black: 'bg-[var(--color-ink-black)] text-white',
  white: 'bg-white text-[var(--color-ink-black)]',
};

/**
 * Editorial paper sticker badge with tactile rotation and serrated/scalloped silhouette.
 */
export function Sticker({
  children,
  tone = 'lavender',
  shape = 'stamp',
  rotation = -3,
  className,
}: StickerProps) {
  const shapeClass =
    shape === 'stamp'
      ? 'perforated-mask-vertical px-5 py-4'
      : shape === 'ticket'
        ? 'ticket-mask-corners ticket-mask-corners-sm px-6 py-4'
        : 'rounded-full px-5 py-5 aspect-square inline-flex items-center justify-center border-2 border-dashed border-[var(--color-ink-black)]/25';

  return (
    <div
      style={{ transform: `rotate(${rotation}deg)` }}
      className={cn(
        'inline-block ticket-shadow-wrap select-none',
        'transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.03]',
        className,
      )}
    >
      <div
        className={cn(
          'font-bold leading-snug tracking-[-0.015em] text-center',
          shapeClass,
          toneMap[tone],
        )}
      >
        {children}
      </div>
    </div>
  );
}
