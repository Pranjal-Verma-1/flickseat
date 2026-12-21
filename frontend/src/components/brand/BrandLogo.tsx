import { cn } from '../../lib/cn';

export interface BrandLogoProps {
  /** 'full' renders icon + wordmark; 'icon' renders standalone ticket mark; 'wordmark' renders text only */
  variant?: 'full' | 'icon' | 'wordmark';
  /** 'dark' uses ink-black on light backgrounds; 'light' uses white + cinema-yellow on dark backgrounds */
  theme?: 'dark' | 'light';
  /** 'sm' | 'md' | 'lg' controls scale */
  size?: 'sm' | 'md' | 'lg';
  /** Optional tagline rendered below or beside */
  showTagline?: boolean;
  className?: string;
}

const iconSizeMap = {
  sm: 'w-7 h-7',
  md: 'w-9 h-9',
  lg: 'w-12 h-12',
};

const wordmarkSizeMap = {
  sm: 'text-base leading-none',
  md: 'text-[1.15rem] leading-none',
  lg: 'text-2xl leading-none',
};

/**
 * Original FlickSeat SVG ticket-play mark.
 * Combines a horizontal notched cinema stub, subtle stub perforation dots,
 * and a centered cinema play triangle.
 */
export function BrandIcon({
  theme = 'dark',
  className,
}: {
  theme?: 'dark' | 'light';
  className?: string;
}) {
  const bodyFill = theme === 'dark' ? '#202020' : '#FFFFFF';
  const playFill = theme === 'dark' ? '#FFF43B' : '#202020';
  const perfFill = theme === 'dark' ? '#F5F1E9' : '#202020';

  return (
    <svg
      viewBox="0 0 40 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('shrink-0', className)}
      aria-hidden="true"
    >
      {/* Ticket silhouette with concave semicircular left/right notches */}
      <path
        d="M4 4C4 2.89543 4.89543 2 6 2H34C35.1046 2 36 2.89543 36 4V11.25C33.6528 11.25 31.75 13.1528 31.75 15.5C31.75 17.8472 33.6528 19.75 36 19.75V28C36 29.1046 35.1046 30 34 30H6C4.89543 30 4 29.1046 4 28V19.75C6.34721 19.75 8.25 17.8472 8.25 15.5C8.25 13.1528 6.34721 11.25 4 11.25V4Z"
        fill={bodyFill}
      />
      {/* Left stub perforation dots */}
      <circle cx="12.5" cy="8.5" r="1.15" fill={perfFill} opacity="0.55" />
      <circle cx="12.5" cy="16" r="1.15" fill={perfFill} opacity="0.55" />
      <circle cx="12.5" cy="23.5" r="1.15" fill={perfFill} opacity="0.55" />
      {/* Cinema play triangle */}
      <path
        d="M18.2 10.65C18.2 9.96 18.96 9.54 19.54 9.91L27.45 14.96C27.99 15.3 27.99 16.09 27.45 16.44L19.54 21.49C18.96 21.86 18.2 21.44 18.2 20.75V10.65Z"
        fill={playFill}
      />
    </svg>
  );
}

export function BrandLogo({
  variant = 'full',
  theme = 'dark',
  size = 'md',
  showTagline = false,
  className,
}: BrandLogoProps) {
  const isLight = theme === 'light';

  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      {variant !== 'wordmark' && (
        <BrandIcon theme={theme} className={iconSizeMap[size]} />
      )}
      {variant !== 'icon' && (
        <span className="flex flex-col">
          <span
            className={cn(
              'font-extrabold tracking-[-0.03em] inline-flex items-baseline',
              wordmarkSizeMap[size],
              isLight ? 'text-white' : 'text-[var(--color-ink-black)]',
            )}
          >
            <span>Flick</span>
            <span className={isLight ? 'text-[var(--color-cinema-yellow)]' : 'text-[var(--color-ink-black)]'}>
              Seat
            </span>
            <span
              aria-hidden="true"
              className={cn(
                'ml-0.5 inline-block h-1.5 w-1.5 rounded-full',
                isLight ? 'bg-[var(--color-cinema-yellow)]' : 'bg-[var(--color-ink-black)]',
              )}
            />
          </span>
          {showTagline && (
            <span
              className={cn(
                'font-serif text-[0.72rem] italic tracking-normal mt-0.5',
                isLight ? 'text-white/75' : 'text-[var(--text-muted)]',
              )}
            >
              Your seat. Your story.
            </span>
          )}
        </span>
      )}
    </span>
  );
}
