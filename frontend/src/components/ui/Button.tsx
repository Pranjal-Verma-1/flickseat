import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { cn } from '../../lib/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'yellow';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface SharedButtonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
  className?: string;
  children: ReactNode;
}

type ButtonAsButton = SharedButtonProps &
  ButtonHTMLAttributes<HTMLButtonElement> & {
    to?: undefined;
  };

type ButtonAsLink = SharedButtonProps &
  Omit<LinkProps, 'className' | 'children'> & {
    to: string;
  };

export type ButtonProps = ButtonAsButton | ButtonAsLink;

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--color-ink-black)] text-white border border-[var(--color-ink-black)] hover:bg-[#33322F] active:bg-[#141414]',
  secondary:
    'bg-[var(--color-paper-beige)] text-[var(--color-ink-black)] border border-[var(--color-paper-beige-deep)] hover:bg-[#DDD3C1] active:bg-[#D3C7B3]',
  outline:
    'bg-white text-[var(--color-ink-black)] border border-[var(--border-strong)] hover:border-[var(--color-ink-black)] hover:bg-[var(--color-warm-cream)] active:bg-[var(--color-paper-beige)]',
  yellow:
    'bg-[var(--color-cinema-yellow)] text-[var(--color-ink-black)] border border-[var(--color-ink-black)]/15 hover:bg-[var(--color-cinema-yellow-hover)] hover:border-[var(--color-ink-black)]/35 active:bg-[#EBE012]',
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3.5 py-1.5 text-[0.875rem] gap-1.5 rounded-[8px]',
  md: 'min-h-11 px-5 py-2.5 text-[0.9375rem] gap-2 rounded-[10px]',
  lg: 'min-h-12 px-6 py-3 text-base gap-2.5 rounded-[12px]',
};

export function Button({
  variant = 'primary',
  size = 'md',
  leftIcon,
  rightIcon,
  fullWidth = false,
  className,
  children,
  ...rest
}: ButtonProps) {
  const classes = cn(
    'inline-flex items-center justify-center font-semibold tracking-[-0.01em] select-none cursor-pointer',
    'transition-[background-color,border-color,transform,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]',
    'hover:-translate-y-px active:translate-y-0',
    'disabled:opacity-50 disabled:pointer-events-none',
    variantStyles[variant],
    sizeStyles[size],
    fullWidth && 'w-full',
    className,
  );

  if ('to' in rest && typeof rest.to === 'string') {
    const { to, ...linkProps } = rest;
    return (
      <Link to={to} className={classes} {...linkProps}>
        {leftIcon && <span className="shrink-0" aria-hidden="true">{leftIcon}</span>}
        <span>{children}</span>
        {rightIcon && <span className="shrink-0" aria-hidden="true">{rightIcon}</span>}
      </Link>
    );
  }

  const { type = 'button', ...buttonProps } = rest as ButtonAsButton;
  return (
    <button type={type} className={classes} {...buttonProps}>
      {leftIcon && <span className="shrink-0" aria-hidden="true">{leftIcon}</span>}
      <span>{children}</span>
      {rightIcon && <span className="shrink-0" aria-hidden="true">{rightIcon}</span>}
    </button>
  );
}
