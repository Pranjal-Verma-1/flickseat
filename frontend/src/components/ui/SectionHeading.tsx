import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

interface SectionHeadingProps {
  title: string;
  description?: ReactNode;
  as?: 'h1' | 'h2' | 'h3';
  size?: 'display' | 'h1' | 'h2' | 'h3';
  align?: 'left' | 'center';
  className?: string;
  id?: string;
  tabIndex?: number;
}

const headingSizeMap = {
  display: 'text-[length:var(--text-display)] leading-[1.02] font-extrabold tracking-[var(--tracking-display)]',
  h1: 'text-[length:var(--text-h1)] leading-[1.06] font-extrabold tracking-[var(--tracking-display)]',
  h2: 'text-[length:var(--text-h2)] leading-[1.1] font-bold tracking-[var(--tracking-heading)]',
  h3: 'text-[length:var(--text-h3)] leading-[1.18] font-bold tracking-[var(--tracking-heading)]',
};

export function SectionHeading({
  title,
  description,
  as: HeadingTag = 'h2',
  size = 'h2',
  align = 'left',
  className,
  id,
  tabIndex,
}: SectionHeadingProps) {
  const isCentered = align === 'center';

  return (
    <div
      className={cn(
        'flex flex-col gap-3.5',
        isCentered ? 'items-center text-center mx-auto max-w-2xl' : 'items-start text-left max-w-2xl',
        className,
      )}
    >
      <HeadingTag
        id={id}
        tabIndex={tabIndex}
        className={cn(
          headingSizeMap[size],
          'text-[var(--text-primary)]',
        )}
      >
        {title}
      </HeadingTag>

      {description && (
        <p className="font-serif text-[length:var(--text-lead)] leading-[1.55] text-[var(--text-secondary)] max-w-[58ch]">
          {description}
        </p>
      )}
    </div>
  );
}
