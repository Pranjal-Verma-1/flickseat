import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { AlertCircle, LogOut, Menu, UserCheck } from 'lucide-react';
import { cn } from '../../lib/cn';
import { canShowAdminNav } from '../../lib/adminClient';
import { useAuth } from '../../contexts/AuthContext';
import { BrandLogo } from '../brand/BrandLogo';
import { Button } from '../ui/Button';
import { Container } from '../ui/Container';
import { MobileMenu } from './MobileMenu';

export const PRIMARY_NAV_LINKS = [
  { label: 'Movies', to: '/movies' },
  { label: 'Cinemas', to: '/cinemas' },
  { label: 'My Bookings', to: '/my-bookings' },
  { label: 'How it works', to: '/how-it-works' },
] as const;

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { status, user, isLoggingOut, logoutError, logout, dismissLogoutError } = useAuth();
  const isSignedIn = status === 'signed-in' && user !== null;
  const showAdminLink = canShowAdminNav(status, user);

  return (
    <>
      <header className="sticky top-0 z-40 pt-3 pb-2 bg-gradient-to-b from-[var(--surface-page)] via-[var(--surface-page)]/90 to-transparent pointer-events-none">
      <Container className="pointer-events-auto">
        <div className="flex items-center justify-between gap-4 rounded-[14px] bg-white px-4 py-2.5 sm:px-6 sm:py-3 shadow-[var(--shadow-paper-md)] border border-[var(--border-subtle)]">
          {/* Left: Brand Logo + Inline Navigation */}
          <div className="flex items-center gap-4 xl:gap-8 min-w-0">
            <Link
              to="/"
              aria-label="FlickSeat home"
              className="shrink-0 rounded-md py-0.5 inline-flex min-h-11 items-center"
            >
              <BrandLogo size="md" theme="dark" />
            </Link>

            <nav aria-label="Primary" className="hidden lg:block">
              <ul className="flex items-center gap-1.5">
                {PRIMARY_NAV_LINKS.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      className={({ isActive }) =>
                        cn(
                          'relative inline-flex min-h-11 items-center px-3 py-2 rounded-[8px] text-[0.9375rem] font-semibold tracking-[-0.01em] transition-colors whitespace-nowrap',
                          isActive
                            ? 'bg-[var(--color-warm-cream)] text-[var(--color-ink-black)] underline decoration-2 decoration-[var(--color-ink-black)] underline-offset-4'
                            : 'text-[var(--text-secondary)] hover:text-[var(--color-ink-black)] hover:bg-[var(--color-warm-cream)]/65',
                        )
                      }
                    >
                      {item.label}
                    </NavLink>
                  </li>
                ))}
                {showAdminLink && (
                  <li>
                    <NavLink
                      to="/admin"
                      className={({ isActive }) =>
                        cn(
                          'relative inline-flex min-h-11 items-center px-3 py-2 rounded-[8px] text-[0.9375rem] font-semibold tracking-[-0.01em] transition-colors whitespace-nowrap',
                          isActive
                            ? 'bg-[#202020] text-[#FFF43B]'
                            : 'text-[var(--color-ink-black)] hover:bg-[var(--color-warm-cream)]',
                        )
                      }
                    >
                      Admin
                    </NavLink>
                  </li>
                )}
              </ul>
            </nav>
          </div>

          {/* Right: Actions + Mobile Trigger */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden lg:flex items-center gap-2.5">
              {isSignedIn ? (
                <>
                  <div
                    className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--color-warm-cream)] px-3 py-1.5 text-xs font-semibold text-[var(--color-ink-black)]"
                    title={user.email}
                    data-testid="navbar-user-account"
                  >
                    <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#3F6212]" aria-hidden="true" />
                    <span className="sr-only">Signed in as </span>
                    <span className="max-w-[120px] xl:max-w-[195px] truncate">{user.email}</span>
                    {user.role === 'ADMIN' && (
                      <span className="rounded bg-[#202020] px-1.5 py-0.5 text-[10px] font-bold tracking-[0.06em] uppercase text-[#FFF43B]">
                        Admin
                      </span>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void logout()}
                    disabled={isLoggingOut}
                    leftIcon={<LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
                    className="min-h-11 px-3.5 whitespace-nowrap"
                  >
                    {isLoggingOut ? 'Signing out…' : 'Sign out'}
                  </Button>
                </>
              ) : (
                <Button to="/login" variant="outline" size="sm" className="min-h-11 px-4">
                  Login
                </Button>
              )}
              <Button to="/movies" variant="yellow" size="sm" className="min-h-11 px-4 font-bold">
                Book now
              </Button>
            </div>

            {/* Compact CTA + Menu Trigger for mobile & tablet */}
            <div className="flex lg:hidden items-center gap-2">
              <Button to="/movies" variant="yellow" size="sm" className="min-h-11 px-3.5 font-bold">
                Book now
              </Button>
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-expanded={mobileOpen}
                aria-controls="mobile-nav-drawer"
                aria-label="Open navigation menu"
                className="inline-flex h-11 w-11 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-white text-[var(--color-ink-black)] hover:bg-[var(--color-warm-cream)] transition-colors cursor-pointer"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {logoutError && (
          <div
            role="alert"
            className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#b91c1c]/35 bg-white px-4 py-2 text-xs sm:text-sm text-[#7f1d1d] shadow-[var(--shadow-paper-sm)]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#b91c1c]" aria-hidden="true" />
              <span>{logoutError}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void logout()}
                disabled={isLoggingOut}
                className="rounded-md bg-[#202020] px-2.5 py-1 text-xs font-bold text-white hover:bg-[#333333] disabled:opacity-50 cursor-pointer"
              >
                {isLoggingOut ? 'Retrying…' : 'Retry sign out'}
              </button>
              <button
                type="button"
                onClick={dismissLogoutError}
                className="rounded-md border border-[var(--border-strong)] px-2.5 py-1 text-xs font-semibold text-[#202020] hover:bg-[var(--color-warm-cream)] cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}
        </Container>
      </header>

      <MobileMenu open={mobileOpen} onClose={() => setMobileOpen(false)} />
    </>
  );
}
