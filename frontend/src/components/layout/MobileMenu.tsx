import { useEffect, useRef } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { AlertCircle, ArrowUpRight, LogOut, UserCheck, X } from 'lucide-react';
import { cn } from '../../lib/cn';
import { canShowAdminNav } from '../../lib/adminClient';
import { useAuth } from '../../contexts/AuthContext';
import { BrandLogo } from '../brand/BrandLogo';
import { Button } from '../ui/Button';
import { PRIMARY_NAV_LINKS } from './Navbar';

interface MobileMenuProps {
  open: boolean;
  onClose: () => void;
}

const BASE_SECONDARY_LINKS: ReadonlyArray<{ label: string; to: string }> = [
  ...(import.meta.env.DEV ? [{ label: 'Design System', to: '/design-system' }] : []),
];

export function MobileMenu({ open, onClose }: MobileMenuProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);
  const {
    status,
    user,
    sessionError,
    logoutError,
    isLoggingOut,
    logout,
    dismissLogoutError,
  } = useAuth();
  const isSignedIn = status === 'signed-in' && user !== null;
  const secondaryLinks = canShowAdminNav(status, user)
    ? [...BASE_SECONDARY_LINKS, { label: 'Admin', to: '/admin' }]
    : BASE_SECONDARY_LINKS;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      if (open) onClose();
    };

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    const handlePointerDown = (e: PointerEvent) => {
      pressedOutsideRef.current = isOutside(e);
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutsideRef.current && isOutside(e)) {
        dialog.close();
      }
      pressedOutsideRef.current = false;
    };

    dialog.addEventListener('close', handleClose);
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      dialog.addEventListener('pointerdown', handlePointerDown);
      dialog.addEventListener('pointerup', handlePointerUp);
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, [open, onClose]);

  const handleSignOut = async () => {
    if (isLoggingOut) return;
    const ok = await logout();
    if (ok) onClose();
  };

  return (
    <dialog
      id="mobile-nav-drawer"
      ref={dialogRef}
      aria-label="Mobile navigation"
      {...({ closedby: 'any' } as Record<string, string>)}
      className="flickseat-dialog pointer-events-auto w-full max-w-md"
    >
      <div className="ticket-shadow-wrap--elevated">
        <div className="ticket-mask-corners ticket-mask-corners-sm bg-white p-6 text-[var(--text-primary)]">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-dashed border-[var(--border-strong)]">
            <Link to="/" onClick={onClose} aria-label="FlickSeat home" className="inline-flex min-h-11 items-center">
              <BrandLogo size="sm" theme="dark" />
            </Link>
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="Close navigation menu"
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--color-warm-cream)] text-[var(--color-ink-black)] hover:bg-[var(--color-paper-beige)] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <nav aria-label="Mobile primary" className="mt-5">
            <ul className="flex flex-col gap-1.5">
              {PRIMARY_NAV_LINKS.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    onClick={onClose}
                    className={({ isActive }) =>
                      cn(
                        'flex min-h-11 items-center justify-between rounded-[10px] px-3.5 py-3 text-base font-bold transition-colors',
                        isActive
                          ? 'bg-[var(--color-cinema-yellow)] text-[var(--color-ink-black)]'
                          : 'text-[var(--color-ink-black)] hover:bg-[var(--color-warm-cream)]',
                      )
                    }
                  >
                    <span>{item.label}</span>
                    <ArrowUpRight className="h-4 w-4 opacity-60" aria-hidden="true" />
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          {secondaryLinks.length > 0 && (
            <div className="mt-5 pt-4 border-t border-dashed border-[var(--border-strong)]">
              <ul className="grid grid-cols-2 gap-2">
                {secondaryLinks.map((item) => (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      onClick={onClose}
                      className="flex min-h-11 items-center rounded-[8px] px-3 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--color-warm-cream)] hover:text-[var(--color-ink-black)] transition-colors"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-5 pt-4 border-t border-dashed border-[var(--border-strong)] space-y-3">
            {isSignedIn ? (
              <div
                className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--color-warm-cream)] p-3.5"
                data-testid="mobile-menu-user-account"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-[#3F6212]">
                    <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Signed in
                  </span>
                  {user.role === 'ADMIN' && (
                    <span className="rounded bg-[#202020] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-[#FFF43B]">
                      Admin
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm font-semibold text-[#202020] break-all">{user.email}</p>
              </div>
            ) : status === 'error' && sessionError ? (
              <div
                role="status"
                className="rounded-[10px] border border-[#202020]/15 bg-[var(--color-warm-cream)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)]"
              >
                Account service is temporarily unreachable. Public movie and cinema browsing remains available.
              </div>
            ) : null}

            {logoutError && (
              <div
                role="alert"
                className="rounded-[10px] border border-[#b91c1c]/35 bg-[#FEF2F2] p-3 text-xs text-[#7f1d1d]"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 text-[#b91c1c] mt-0.5" aria-hidden="true" />
                  <span>{logoutError}</span>
                </div>
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isLoggingOut}
                    onClick={() => void handleSignOut()}
                    className="min-h-11 rounded-md bg-[#202020] px-3 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
                  >
                    {isLoggingOut ? 'Retrying…' : 'Retry sign out'}
                  </button>
                  <button
                    type="button"
                    onClick={dismissLogoutError}
                    className="min-h-11 rounded-md border border-[#202020]/20 bg-white px-3 py-2 text-xs font-semibold text-[#202020] cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {isSignedIn ? (
              <div className="grid grid-cols-2 gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  fullWidth
                  disabled={isLoggingOut}
                  leftIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
                  className="whitespace-nowrap"
                  onClick={() => void handleSignOut()}
                >
                  {isLoggingOut ? 'Signing out…' : 'Sign out'}
                </Button>
                <Button to="/movies" variant="yellow" size="md" fullWidth onClick={onClose}>
                  Book now
                </Button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-3">
                  <Button to="/login" variant="outline" size="md" fullWidth onClick={onClose}>
                    Login
                  </Button>
                  <Button to="/register" variant="outline" size="md" fullWidth onClick={onClose}>
                    Register
                  </Button>
                </div>
                <Button to="/movies" variant="yellow" size="md" fullWidth onClick={onClose}>
                  Book now
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
