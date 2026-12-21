import type { ElementType, ReactNode } from 'react';
import { cn } from '../../lib/cn';

interface ContainerProps {
  children: ReactNode;
  size?: 'narrow' | 'default' | 'wide';
  as?: ElementType;
  className?: string;
}

const maxWidthMap = {
  narrow: 'max-w-[920px]',
  default: 'max-w-[1280px]',
  wide: 'max-w-[1400px]',
};

export function Container({
  children,
  size = 'default',
  as: Component = 'div',
  className,
}: ContainerProps) {
  return (
    <Component
      className={cn(
        'mx-auto w-full px-4 sm:px-6 lg:px-8',
        maxWidthMap[size],
        className,
      )}
    >
      {children}
    </Component>
  );
}
