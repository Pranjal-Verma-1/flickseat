import {
  AlertCircle,
  Building2,
  CalendarClock,
  Film,
  Info,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { PaperTexture } from '../components/brand/PaperTexture';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { Sticker } from '../components/ui/Sticker';
import { TicketCard } from '../components/ui/TicketCard';
import { useAuth } from '../contexts/AuthContext';
import {
  AdminApiError,
  adminClient,
  formatAdminInr,
  isOverviewEmpty,
  resolveAdminViewMode,
  type AdminOverviewDto,
} from '../lib/adminClient';
import { formatBookingConfirmedAtIst } from '../lib/bookingHistory';
import { usePageTitle } from '../lib/usePageTitle';

interface AdminDashboardState {
  ownerUserId: string | null;
  overview: AdminOverviewDto | null;
  isLoading: boolean;
  errorMessage: string | null;
  errorStatus: number | null;
}

const EMPTY_ADMIN_STATE: AdminDashboardState = {
  ownerUserId: null,
  overview: null,
  isLoading: false,
  errorMessage: null,
  errorStatus: null,
};

interface KpiCardProps {
  label: string;
  value: string;
  hint: string;
  tone?: 'white' | 'cream';
  accentClassName?: string;
}

function KpiCard({ label, value, hint, tone = 'white', accentClassName }: KpiCardProps) {
  return (
    <div
      className={`rounded-2xl border border-[#202020]/15 ${
        tone === 'cream' ? 'bg-[#F5F1E9]' : 'bg-white'
      } p-5 shadow-[var(--shadow-paper-sm)] flex flex-col justify-between gap-2 min-w-0`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
          {label}
        </p>
        {accentClassName ? (
          <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${accentClassName}`} aria-hidden="true" />
        ) : null}
      </div>
      <p className="text-3xl sm:text-[2rem] font-extrabold tracking-[-0.03em] text-[#202020] break-words">
        {value}
      </p>
      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{hint}</p>
    </div>
  );
}

export function AdminDashboardPage() {
  usePageTitle('Admin Overview');
  const { status, user, sessionError, refreshSession } = useAuth();
  const viewMode = resolveAdminViewMode(status, user);

  const [state, setState] = useState<AdminDashboardState>(EMPTY_ADMIN_STATE);
  const requestSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const activeAdminId = viewMode === 'admin' && user ? user.id : null;

  const cancelInFlight = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    requestSeqRef.current += 1;
  }, []);

  const fetchOverview = useCallback(
    async (adminId: string) => {
      cancelInFlight();
      const controller = new AbortController();
      abortRef.current = controller;
      const seq = requestSeqRef.current;

      setState({
        ownerUserId: adminId,
        overview: null,
        isLoading: true,
        errorMessage: null,
        errorStatus: null,
      });

      try {
        const overview = await adminClient.getOverview(controller.signal);
        if (controller.signal.aborted || requestSeqRef.current !== seq) return;
        setState({
          ownerUserId: adminId,
          overview,
          isLoading: false,
          errorMessage: null,
          errorStatus: null,
        });
      } catch (err) {
        if (controller.signal.aborted || requestSeqRef.current !== seq) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;

        if (err instanceof AdminApiError && err.code === 'AUTHENTICATION_REQUIRED') {
          setState(EMPTY_ADMIN_STATE);
          void refreshSession();
          return;
        }

        setState({
          ownerUserId: adminId,
          overview: null,
          isLoading: false,
          errorMessage:
            err instanceof AdminApiError
              ? err.message
              : 'Unable to load admin overview metrics right now.',
          errorStatus: err instanceof AdminApiError ? err.status : null,
        });
      }
    },
    [cancelInFlight, refreshSession],
  );

  // Always clear admin data when auth status or user identity changes.
  useEffect(() => {
    if (!activeAdminId) {
      cancelInFlight();
      setState(EMPTY_ADMIN_STATE);
      return;
    }

    void fetchOverview(activeAdminId);
    return () => cancelInFlight();
  }, [activeAdminId, cancelInFlight, fetchOverview]);

  // Redirect unauthenticated guests to login with safe internal return path.
  if (viewMode === 'guest') {
    return <Navigate to="/login" replace state={{ from: '/admin' }} />;
  }

  const visibleState =
    activeAdminId && state.ownerUserId === activeAdminId ? state : EMPTY_ADMIN_STATE;

  return (
    <div className="relative pt-6 pb-16 sm:pt-10 sm:pb-20">
      <PaperTexture variant="cream" />

      <Container className="relative z-10 space-y-10">
        <header className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-3 mb-3">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
              FlickSeat Administration
            </p>
            <Sticker tone="lavender" shape="stamp" rotation={-1}>
              Read-Only Foundation
            </Sticker>
          </div>

          <h1 className="text-[length:var(--text-4xl)] sm:text-[length:var(--text-5xl)] font-medium tracking-[-0.03em] leading-[1.04] text-[#202020]">
            Admin Overview
          </h1>

          <p className="font-serif text-base sm:text-lg text-[var(--text-secondary)] mt-3 leading-relaxed">
            Authoritative aggregate metrics from PostgreSQL. No private customer data is exposed here.
          </p>
        </header>

        {viewMode === 'loading' ? (
          <div
            role="status"
            aria-live="polite"
            className="max-w-2xl rounded-2xl border border-[#202020]/15 bg-white/85 px-5 py-6 flex items-center gap-3 text-sm font-medium text-[var(--text-secondary)]"
          >
            <Loader2 className="w-4 h-4 animate-spin text-[#202020]" aria-hidden="true" />
            Verifying administrator session…
          </div>
        ) : null}

        {viewMode === 'session-error' ? (
          <div
            role="alert"
            className="max-w-2xl rounded-2xl border-2 border-[#202020] bg-[#FFF43B]/45 px-5 py-5 space-y-4"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[#202020] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="text-base font-bold text-[#202020]">
                  Could not verify your session
                </h2>
                <p className="text-sm text-[#202020]/85">
                  {sessionError ?? 'Unable to reach the FlickSeat backend right now.'}
                </p>
              </div>
            </div>
            <Button type="button" variant="primary" size="sm" onClick={() => void refreshSession()}>
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Retry session check
            </Button>
          </div>
        ) : null}

        {viewMode === 'forbidden' ? (
          <div className="max-w-2xl">
            <TicketCard
              variant="arch"
              notchSize="lg"
              tone="white"
              elevated
              className="border border-[#202020]/15"
            >
              <div className="p-3 sm:p-5 text-center space-y-5">
                <div className="flex justify-center">
                  <Sticker tone="yellow" shape="stamp" rotation={-1.5}>
                    403 · Access Denied
                  </Sticker>
                </div>

                <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#202020] text-[#FFF43B] mx-auto">
                  <ShieldAlert className="h-6 w-6" aria-hidden="true" />
                </div>

                <h2 className="text-[length:var(--text-2xl)] sm:text-[length:var(--text-3xl)] font-medium tracking-[-0.02em] text-[#202020]">
                  Administrator access required.
                </h2>

                <p className="font-serif text-base text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
                  Your account ({user?.email}) does not have <strong className="font-semibold text-[#202020]">ADMIN</strong> permissions.
                  This boundary is enforced on the server by Spring Security.
                </p>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <Button to="/my-bookings" variant="yellow" size="md">
                    View my bookings
                  </Button>
                  <Button to="/" variant="outline" size="md">
                    Back to home
                  </Button>
                </div>
              </div>
            </TicketCard>
          </div>
        ) : null}

        {viewMode === 'admin' && user ? (
          <div className="space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#202020]/15 bg-white/85 px-4 py-3 text-xs sm:text-sm text-[var(--text-secondary)]">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-4 h-4 text-[#3F6212] shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Signed in as <strong className="font-semibold text-[#202020]">{user.email}</strong> (ADMIN)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button to="/admin/movies" variant="yellow" size="sm">
                  <Film className="w-3.5 h-3.5" aria-hidden="true" />
                  Manage movies
                </Button>
                <Button to="/admin/cinemas" variant="outline" size="sm">
                  <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Manage cinemas
                </Button>
                <Button to="/admin/showtimes" variant="outline" size="sm">
                  <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                  Manage showtimes
                </Button>
                <Button to="/admin/bookings" variant="outline" size="sm">
                  <Ticket className="w-3.5 h-3.5" aria-hidden="true" />
                  Manage bookings
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => activeAdminId && void fetchOverview(activeAdminId)}
                  disabled={visibleState.isLoading}
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${visibleState.isLoading ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  Refresh metrics
                </Button>
              </div>
            </div>

            {visibleState.isLoading ? (
              <div
                role="status"
                aria-live="polite"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5"
              >
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div
                    key={i}
                    className="rounded-2xl border border-[#202020]/15 bg-white/80 p-5 space-y-3 animate-pulse"
                  >
                    <div className="h-3 w-24 rounded bg-[#E5DDCF]" />
                    <div className="h-9 w-20 rounded bg-[#E5DDCF]" />
                    <div className="h-3 w-3/4 rounded bg-[#E5DDCF]" />
                  </div>
                ))}
                <span className="sr-only">Loading admin overview metrics…</span>
              </div>
            ) : null}

            {!visibleState.isLoading && visibleState.errorMessage ? (
              <div
                role="alert"
                className="max-w-2xl rounded-2xl border-2 border-[#202020] bg-[#FFF43B]/45 px-5 py-5 space-y-4"
              >
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-[#202020] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-[#202020]">
                      {visibleState.errorStatus === 403
                        ? 'Access denied by server'
                        : 'Could not load overview metrics'}
                    </h2>
                    <p className="text-sm text-[#202020]/85">{visibleState.errorMessage}</p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => activeAdminId && void fetchOverview(activeAdminId)}
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  Retry
                </Button>
              </div>
            ) : null}

            {!visibleState.isLoading && visibleState.overview ? (
              <>
                {isOverviewEmpty(visibleState.overview) ? (
                  <div
                    role="status"
                    className="rounded-xl border border-[#202020]/20 bg-[#F5F1E9] px-4 py-3 text-sm text-[#202020]"
                  >
                    The database currently has no catalog, venue, screening, or DEMO booking records.
                  </div>
                ) : null}

                <section aria-labelledby="catalog-metrics-heading" className="space-y-4">
                  <div className="flex items-center gap-2">
                    <Film className="w-4 h-4 text-[#202020]" aria-hidden="true" />
                    <h2
                      id="catalog-metrics-heading"
                      className="text-lg font-bold tracking-tight text-[#202020]"
                    >
                      Catalog & Venues
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                    <KpiCard
                      label="Total movies"
                      value={String(visibleState.overview.totalMovies)}
                      hint="All films stored in the catalog table."
                      accentClassName="bg-[#202020]"
                    />
                    <KpiCard
                      label="Now showing"
                      value={String(visibleState.overview.nowShowingMovies)}
                      hint="Movies with release status NOW_SHOWING."
                      accentClassName="bg-[#C5F34B]"
                    />
                    <KpiCard
                      label="Coming soon"
                      value={String(visibleState.overview.comingSoonMovies)}
                      hint="Upcoming films not open for booking."
                      accentClassName="bg-[#B6A2F5]"
                    />
                    <KpiCard
                      label="Total cinemas"
                      value={String(visibleState.overview.totalCinemas)}
                      hint="Registered venue locations."
                      accentClassName="bg-[#FFF43B]"
                    />
                    <KpiCard
                      label="Total auditoriums"
                      value={String(visibleState.overview.totalAuditoriums)}
                      hint="Screening halls across all cinemas."
                      accentClassName="bg-[#202020]"
                    />
                    <KpiCard
                      label="Upcoming screenings"
                      value={String(visibleState.overview.upcomingScreenings)}
                      hint={`Showtimes starting after snapshot time (${visibleState.overview.timezone}).`}
                      accentClassName="bg-[#C5F34B]"
                    />
                  </div>
                </section>

                <section aria-labelledby="demo-booking-metrics-heading" className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Ticket className="w-4 h-4 text-[#202020]" aria-hidden="true" />
                      <h2
                        id="demo-booking-metrics-heading"
                        className="text-lg font-bold tracking-tight text-[#202020]"
                      >
                        DEMO Booking Aggregates
                      </h2>
                    </div>
                    <Sticker tone="yellow" shape="stamp" rotation={-1}>
                      No Payment Collected
                    </Sticker>
                  </div>

                  <div
                    role="note"
                    className="flex items-start gap-2.5 rounded-xl border border-[#202020]/20 bg-[#FFF43B]/35 px-4 py-3 text-xs sm:text-sm text-[#202020]"
                  >
                    <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{visibleState.overview.revenueDisclaimer}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                    <KpiCard
                      label="Confirmed DEMO bookings"
                      value={String(visibleState.overview.totalConfirmedDemoBookings)}
                      hint="Bookings with status CONFIRMED and mode DEMO."
                      tone="cream"
                      accentClassName="bg-[#B6A2F5]"
                    />
                    <KpiCard
                      label="Total booked seats"
                      value={String(visibleState.overview.totalBookedSeats)}
                      hint="Seat items across confirmed DEMO bookings."
                      tone="cream"
                      accentClassName="bg-[#C5F34B]"
                    />
                    <KpiCard
                      label="DEMO ticket subtotal (not revenue)"
                      value={formatAdminInr(visibleState.overview.totalDemoTicketSubtotalInr)}
                      hint="Sum of integer INR ticket subtotals. Simulated checkout only — ₹0 real payment collected."
                      tone="cream"
                      accentClassName="bg-[#FFF43B]"
                    />
                  </div>
                </section>

                <footer className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#202020]/15 text-xs text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                    Snapshot generated {formatBookingConfirmedAtIst(visibleState.overview.generatedAt)} IST ({visibleState.overview.timezone})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Read-only mode · Aggregate SQL query
                  </span>
                </footer>
              </>
            ) : null}
          </div>
        ) : null}
      </Container>
    </div>
  );
}
