import { cn } from '../../lib/cn';

interface TicketPerforationProps {
  orientation?: 'horizontal' | 'vertical';
  className?: string;
}

/**
 * Dashed perforation tear line used inside TicketCard and split layouts.
 */
export function TicketPerforation({
  orientation = 'horizontal',
  className,
}: TicketPerforationProps) {
  if (orientation === 'vertical') {
    return (
      <div
        aria-hidden="true"
        className={cn(
          'h-full w-px border-l-2 border-dashed border-[var(--border-strong)]',
          className,
        )}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={cn(
        'w-full border-t-2 border-dashed border-[var(--border-strong)]',
        className,
      )}
    />
  );
}
