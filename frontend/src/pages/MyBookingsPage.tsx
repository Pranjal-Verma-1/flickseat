import {
  AlertCircle,
  Calendar,
  Clock,
  Film,
  Info,
  Loader2,
  LogIn,
  MapPin,
  RefreshCw,
  Ticket,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { PaperTexture } from '../components/brand/PaperTexture';
import { ColdStartNotice } from '../components/discovery/ColdStartNotice';
import { MoviePoster } from '../components/movies/MoviePoster';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { Sticker } from '../components/ui/Sticker';
import { TicketCard } from '../components/ui/TicketCard';
import { useAuth } from '../contexts/AuthContext';
import { listDemoBookings } from '../data/demoBookings';
import {
  ACCOUNT_BOOKINGS_PAGE_SIZE,
  classifyScreeningTiming,
  filterLegacyDemoRecords,
  formatBookingConfirmedAtIst,
  formatSeatCategoryLabel,
  mergeBookingsById,
} from '../lib/bookingHistory';
import {
  CheckoutApiError,
  checkoutClient,
  type PersistentBookingDto,
} from '../lib/checkoutClient';
import { formatIstDateOption } from '../lib/discoveryAdapters';
import { usePageTitle } from '../lib/usePageTitle';

interface AccountBookingsState {
  ownerUserId: string | null;
  bookings: PersistentBookingDto[];
  page: number;
  totalElements: number;
  hasNext: boolean;
  isLoadingInitial: boolean;
  isLoadingMore: boolean;
  errorMessage: string | null;
  loadMoreError: string | null;
  sessionExpired: boolean;
}

const EMPTY_ACCOUNT_STATE: AccountBookingsState = {
  ownerUserId: null,
  bookings: [],
  page: -1,
  totalElements: 0,
  hasNext: false,
  isLoadingInitial: false,
  isLoadingMore: false,
  errorMessage: null,
  loadMoreError: null,
  sessionExpired: false,
};

function formatScreeningDateLabel(dateKey: string): string {
  const dateMeta = formatIstDateOption(dateKey);
  return dateMeta.relativeLabel
    ? `${dateMeta.relativeLabel} · ${dateMeta.fullLabel}`
    : dateMeta.fullLabel;
}

export function MyBookingsPage() {
  usePageTitle('My Bookings');
  const { status, user, sessionError, refreshSession } = useAuth();

  const [accountState, setAccountState] = useState<AccountBookingsState>(EMPTY_ACCOUNT_STATE);
  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const activeCustomerId =
    status === 'signed-in' && user?.role === 'CUSTOMER' ? user.id : null;

  const cancelInFlight = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    requestSeqRef.current += 1;
  }, []);

  const fetchBookingsPage = useCallback(
    async (customerId: string, targetPage: number, mode: 'initial' | 'more') => {
      cancelInFlight();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const requestSeq = requestSeqRef.current;

      if (mode === 'initial') {
        setAccountState({
          ...EMPTY_ACCOUNT_STATE,
          ownerUserId: customerId,
          isLoadingInitial: true,
        });
      } else {
        setAccountState((prev) =>
          prev.ownerUserId === customerId
            ? { ...prev, isLoadingMore: true, loadMoreError: null }
            : prev,
        );
      }

      try {
        const response = await checkoutClient.listBookings(
          { page: targetPage, size: ACCOUNT_BOOKINGS_PAGE_SIZE },
          controller.signal,
        );

        if (controller.signal.aborted || requestSeqRef.current !== requestSeq) {
          return;
        }

        setAccountState((prev) => {
          const base =
            mode === 'initial' || prev.ownerUserId !== customerId ? [] : prev.bookings;
          const merged = mergeBookingsById(base, response.bookings);
          // Stop offering pagination if the server returns an empty page unexpectedly.
          const hasNext = response.bookings.length > 0 && response.hasNext;

          return {
            ownerUserId: customerId,
            bookings: merged,
            page: response.page,
            totalElements: Math.max(response.totalElements, merged.length),
            hasNext,
            isLoadingInitial: false,
            isLoadingMore: false,
            errorMessage: null,
            loadMoreError: null,
            sessionExpired: false,
          };
        });
      } catch (err) {
        if (controller.signal.aborted || requestSeqRef.current !== requestSeq) {
          return;
        }
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }

        if (err instanceof CheckoutApiError && err.code === 'AUTHENTICATION_REQUIRED') {
          setAccountState({
            ...EMPTY_ACCOUNT_STATE,
            sessionExpired: true,
          });
          void refreshSession();
          return;
        }

        const message =
          err instanceof CheckoutApiError
            ? err.message
            : 'Unable to load your bookings right now. Please try again.';

        if (mode === 'initial') {
          setAccountState({
            ...EMPTY_ACCOUNT_STATE,
            ownerUserId: customerId,
            errorMessage: message,
          });
        } else {
          setAccountState((prev) =>
            prev.ownerUserId === customerId
              ? { ...prev, isLoadingMore: false, loadMoreError: message }
              : prev,
          );
        }
      }
    },
    [cancelInFlight, refreshSession],
  );

  // Immediately clear account-scoped data whenever auth state or customer identity changes.
  useEffect(() => {
    if (!activeCustomerId) {
      cancelInFlight();
      setAccountState((prev) =>
        prev.sessionExpired && status === 'signed-out' ? prev : EMPTY_ACCOUNT_STATE,
      );
      return;
    }

    void fetchBookingsPage(activeCustomerId, 0, 'initial');

    return () => {
      cancelInFlight();
    };
  }, [activeCustomerId, cancelInFlight, fetchBookingsPage, status]);

  // Never render bookings belonging to a previously signed-in customer.
  const visibleAccountState =
    activeCustomerId && accountState.ownerUserId === activeCustomerId
      ? accountState
      : {
          ...EMPTY_ACCOUNT_STATE,
          sessionExpired: accountState.sessionExpired,
        };

  const legacyRead = useMemo(() => listDemoBookings(), []);
  const legacyRecords = useMemo(
    () => filterLegacyDemoRecords(legacyRead.records),
    [legacyRead.records],
  );

  const handleRetryInitial = () => {
    if (!activeCustomerId) return;
    void fetchBookingsPage(activeCustomerId, 0, 'initial');
  };

  const handleLoadMore = () => {
    if (!activeCustomerId || visibleAccountState.isLoadingMore || !visibleAccountState.hasNext) {
      return;
    }
    void fetchBookingsPage(activeCustomerId, visibleAccountState.page + 1, 'more');
  };

  const nowMs = Date.now();

  return (
    <div className="relative pt-6 pb-16 sm:pt-10 sm:pb-20">
      <PaperTexture variant="cream" />

      <Container className="relative z-10 space-y-12">
        <section aria-labelledby="account-bookings-heading">
          <header className="max-w-3xl mb-7 sm:mb-9">
            <div className="flex flex-wrap items-center gap-3 mb-3">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                The FlickSeat Passbook
              </p>
              <Sticker tone="lime" shape="stamp" rotation={-1}>
                DEMO checkout
              </Sticker>
            </div>

            <h1
              id="account-bookings-heading"
              className="text-[length:var(--text-4xl)] sm:text-[length:var(--text-5xl)] font-medium tracking-[-0.03em] leading-[1.04] text-[#202020]"
            >
              My Bookings
            </h1>

            <p className="font-serif text-base sm:text-lg text-[var(--text-secondary)] mt-3 leading-relaxed">
              Your persistent FlickSeat account bookings, newest first. All bookings use DEMO checkout — no payment is collected.
            </p>

            {status === 'signed-in' && user ? (
              <div
                role="note"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#202020]/15 bg-white/85 px-4 py-3 text-xs sm:text-sm text-[var(--text-secondary)]"
              >
                <Info className="w-4 h-4 text-[#202020] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Signed in as <strong className="font-semibold text-[#202020]">{user.email}</strong>.
                  Account bookings are stored in PostgreSQL and private to your account.{' '}
                  <strong className="font-semibold text-[#202020]">No payment collected</strong> — tickets are DEMO confirmations only and not valid for cinema admission.
                </span>
              </div>
            ) : null}
          </header>

          {status === 'loading' ? (
            <div className="max-w-2xl space-y-4">
              <div
                role="status"
                aria-live="polite"
                className="rounded-2xl border border-[#202020]/15 bg-white/85 px-5 py-6 flex items-center gap-3 text-sm font-medium text-[var(--text-secondary)]"
              >
                <Loader2 className="w-4 h-4 animate-spin text-[#202020]" aria-hidden="true" />
                Checking your FlickSeat session…
              </div>
              <ColdStartNotice active />
            </div>
          ) : null}

          {(status === 'signed-out' || status === 'error') ? (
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
                      {visibleAccountState.sessionExpired ? 'Session expired' : 'Account required'}
                    </Sticker>
                  </div>

                  <h2 className="text-[length:var(--text-2xl)] sm:text-[length:var(--text-3xl)] font-medium tracking-[-0.02em] text-[#202020]">
                    {visibleAccountState.sessionExpired
                      ? 'Please sign in again to view your bookings.'
                      : 'Sign in to view your account bookings.'}
                  </h2>

                  <p className="font-serif text-base text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
                    {status === 'error'
                      ? sessionError ??
                        'We could not reach the FlickSeat server to verify your session. Public movie browsing remains available.'
                      : visibleAccountState.sessionExpired
                        ? 'Your session ended while loading your passbook. Sign back in to continue where you left off.'
                        : 'Persistent DEMO bookings are tied to your customer account and protected by session authentication.'}
                  </p>

                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <Button
                      to="/login"
                      state={{ from: '/my-bookings' }}
                      variant="yellow"
                      size="md"
                      leftIcon={<LogIn className="w-4 h-4" aria-hidden="true" />}
                      className="whitespace-nowrap"
                    >
                      Sign in
                    </Button>
                    {status === 'error' ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="md"
                        onClick={() => void refreshSession()}
                        leftIcon={<RefreshCw className="w-4 h-4" aria-hidden="true" />}
                        className="whitespace-nowrap"
                      >
                        Retry session check
                      </Button>
                    ) : (
                      <Button
                        to="/register"
                        state={{ from: '/my-bookings' }}
                        variant="outline"
                        size="md"
                        className="whitespace-nowrap"
                      >
                        Create account
                      </Button>
                    )}
                  </div>
                </div>
              </TicketCard>
            </div>
          ) : null}

          {status === 'signed-in' && user && user.role !== 'CUSTOMER' ? (
            <div className="max-w-2xl rounded-2xl border border-[#202020]/20 bg-white/90 px-5 py-5 text-sm text-[var(--text-secondary)] space-y-2">
              <p className="font-bold text-[#202020]">Customer account required</p>
              <p>
                You are signed in as an <strong className="font-semibold text-[#202020]">{user.role}</strong> account.
                Personal booking history is only available for customer accounts.
              </p>
            </div>
          ) : null}

          {activeCustomerId ? (
            <div className="space-y-6">
              {visibleAccountState.isLoadingInitial ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="grid grid-cols-1 lg:grid-cols-2 gap-6"
                >
                  {[0, 1].map((idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl border border-[#202020]/15 bg-white/80 p-5 space-y-4 animate-pulse"
                    >
                      <div className="flex gap-4">
                        <div className="w-16 h-20 rounded-xl bg-[#E5DDCF]" />
                        <div className="flex-1 space-y-2.5">
                          <div className="h-4 w-28 rounded bg-[#E5DDCF]" />
                          <div className="h-6 w-2/3 rounded bg-[#E5DDCF]" />
                          <div className="h-3.5 w-1/2 rounded bg-[#E5DDCF]" />
                          <div className="h-3.5 w-3/4 rounded bg-[#E5DDCF]" />
                        </div>
                      </div>
                      <div className="h-9 w-full rounded bg-[#E5DDCF]/70" />
                    </div>
                  ))}
                  <span className="sr-only">Loading your bookings…</span>
                </div>
              ) : null}

              {!visibleAccountState.isLoadingInitial && visibleAccountState.errorMessage ? (
                <div
                  role="alert"
                  className="max-w-2xl rounded-2xl border-2 border-[#202020] bg-[#FFF43B]/45 px-5 py-5 space-y-4"
                >
                  <div className="flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-[#202020] shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="space-y-1">
                      <h2 className="text-base font-bold text-[#202020]">
                        Could not load your bookings
                      </h2>
                      <p className="text-sm text-[#202020]/85">{visibleAccountState.errorMessage}</p>
                    </div>
                  </div>
                  <Button type="button" variant="primary" size="sm" onClick={handleRetryInitial}>
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                    Retry
                  </Button>
                </div>
              ) : null}

              {!visibleAccountState.isLoadingInitial &&
              !visibleAccountState.errorMessage &&
              visibleAccountState.bookings.length === 0 ? (
                <div className="max-w-2xl py-2">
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
                          No bookings yet
                        </Sticker>
                      </div>

                      <h2 className="text-[length:var(--text-2xl)] sm:text-[length:var(--text-3xl)] font-medium tracking-[-0.02em] text-[#202020]">
                        Your account passbook is empty.
                      </h2>

                      <p className="font-serif text-base text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
                        Pick a film, hold your seats, and confirm a DEMO checkout to save your persistent ticket stub here.
                      </p>

                      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                        <Button to="/movies" variant="yellow" size="md">
                          Browse movies
                        </Button>
                        <Button to="/cinemas" variant="outline" size="md">
                          Explore cinemas
                        </Button>
                      </div>
                    </div>
                  </TicketCard>
                </div>
              ) : null}

              {!visibleAccountState.isLoadingInitial && visibleAccountState.bookings.length > 0 ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-[var(--text-secondary)]">
                    <p aria-live="polite">
                      Showing{' '}
                      <strong className="font-semibold text-[#202020]">
                        {visibleAccountState.bookings.length}
                      </strong>{' '}
                      of{' '}
                      <strong className="font-semibold text-[#202020]">
                        {visibleAccountState.totalElements}
                      </strong>{' '}
                      {visibleAccountState.totalElements === 1 ? 'booking' : 'bookings'} · Newest first
                    </p>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {visibleAccountState.bookings.map((booking) => {
                      const timing = classifyScreeningTiming(booking.showtimeStartsAt, nowMs);
                      const isUpcoming = timing === 'upcoming';
                      const dateDisplay = formatScreeningDateLabel(booking.screeningDateIst);
                      const confirmedDisplay = formatBookingConfirmedAtIst(booking.confirmedAt);

                      return (
                        <article
                          key={booking.bookingId}
                          aria-label={`Booking ${booking.bookingId} for ${booking.movieTitle}`}
                        >
                          <TicketCard
                            variant="sides"
                            notchSize="md"
                            tone="white"
                            elevated
                            className="border border-[#202020]/15 h-full"
                            stub={
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                                    Booking Reference
                                  </p>
                                  <p className="text-sm font-mono font-extrabold text-[#202020] break-all">
                                    {booking.bookingId}
                                  </p>
                                </div>

                                <Button
                                  to={`/booking/${booking.showtimeId}/confirmation/${booking.bookingId}`}
                                  variant="yellow"
                                  size="sm"
                                >
                                  View ticket
                                </Button>
                              </div>
                            }
                          >
                            <div className="space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-extrabold uppercase tracking-[0.08em] text-[#202020] ${
                                      isUpcoming
                                        ? 'bg-[#C5F34B]/80 border-[#202020]/25'
                                        : 'bg-[#E5DDCF] border-[#202020]/20'
                                    }`}
                                  >
                                    {isUpcoming ? 'Upcoming' : 'Past screening'}
                                  </span>
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#B6A2F5]/35 border border-[#202020]/20 text-[10px] font-extrabold uppercase tracking-[0.08em] text-[#202020]">
                                    <Ticket className="w-3 h-3" aria-hidden="true" />
                                    DEMO checkout
                                  </span>
                                </div>

                                <div className="text-right">
                                  <p className="text-base font-extrabold text-[#202020]">
                                    ₹{booking.ticketSubtotalInr}
                                  </p>
                                  <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                                    No payment collected
                                  </p>
                                </div>
                              </div>

                              <div className="space-y-1">
                                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-[#202020]">
                                  <Link
                                    to={`/movies/${booking.movieSlug}`}
                                    className="hover:underline underline-offset-4"
                                  >
                                    {booking.movieTitle}
                                  </Link>
                                </h2>

                                <p className="flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[#202020]">
                                  <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  <span>
                                    {booking.cinemaName} · {booking.auditoriumName}
                                  </span>
                                </p>
                              </div>

                              <div className="space-y-1 text-xs sm:text-sm text-[var(--text-secondary)]">
                                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                  <span className="inline-flex items-center gap-1">
                                    <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                    {dateDisplay}
                                  </span>
                                  <span className="inline-flex items-center gap-1 font-semibold text-[#202020]">
                                    <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                    {booking.screeningTimeIst} IST
                                  </span>
                                </p>
                                <p className="flex items-center gap-1.5">
                                  <Film className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  <span>
                                    {booking.format} · {booking.language}
                                  </span>
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                {booking.seats.map((seat) => (
                                  <span
                                    key={seat.seatId}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFF43B] border border-[#202020] text-[11px] font-extrabold text-[#202020]"
                                  >
                                    {seat.seatCode}
                                    <span className="font-semibold text-[10px] opacity-80">
                                      {formatSeatCategoryLabel(seat.category)}
                                    </span>
                                  </span>
                                ))}
                              </div>

                              <p className="text-[11px] text-[var(--text-secondary)]">
                                Confirmed {confirmedDisplay} IST
                              </p>
                            </div>
                          </TicketCard>
                        </article>
                      );
                    })}
                  </div>

                  {visibleAccountState.loadMoreError ? (
                    <div
                      role="alert"
                      className="rounded-xl border border-[#202020] bg-[#FFF43B]/45 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-[#202020]"
                    >
                      <span>{visibleAccountState.loadMoreError}</span>
                      <Button type="button" variant="primary" size="sm" onClick={handleLoadMore}>
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        Retry
                      </Button>
                    </div>
                  ) : null}

                  {visibleAccountState.hasNext ? (
                    <div className="flex justify-center pt-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="md"
                        onClick={handleLoadMore}
                        disabled={visibleAccountState.isLoadingMore}
                      >
                        {visibleAccountState.isLoadingMore ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            Loading more…
                          </>
                        ) : (
                          'Load more bookings'
                        )}
                      </Button>
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          ) : null}
        </section>

        {legacyRecords.length > 0 || !legacyRead.storageAvailable || legacyRead.skippedCorruptedCount > 0 ? (
          <section
            aria-labelledby="legacy-demo-heading"
            className="pt-8 border-t border-[#202020]/15 space-y-5"
          >
            <div className="max-w-3xl space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2
                  id="legacy-demo-heading"
                  className="text-[length:var(--text-xl)] sm:text-[length:var(--text-2xl)] font-semibold tracking-[-0.02em] text-[#202020]"
                >
                  Legacy demo tickets (this browser only)
                </h2>
                <Sticker tone="lavender" shape="stamp" rotation={-1}>
                  Session Only
                </Sticker>
              </div>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                These older simulated tickets are stored only in this browser tab&apos;s{' '}
                <code className="text-xs bg-[#E5DDCF]/70 px-1 py-0.5 rounded">sessionStorage</code>.
                They are separate from your persistent account bookings, are not synced to PostgreSQL,
                and are not valid for cinema admission.
              </p>
            </div>

            {!legacyRead.storageAvailable ? (
              <div
                role="alert"
                className="rounded-xl border border-[#202020]/25 bg-[#F5F1E9] px-4 py-3 text-xs sm:text-sm font-medium text-[#202020]"
              >
                Session storage is unavailable in this browser context, so legacy local tickets cannot be read.
              </div>
            ) : null}

            {legacyRead.skippedCorruptedCount > 0 ? (
              <div
                role="status"
                aria-live="polite"
                className="rounded-xl border border-[#202020]/20 bg-[#F5F1E9] px-4 py-2.5 text-xs font-medium text-[var(--text-secondary)]"
              >
                Ignored {legacyRead.skippedCorruptedCount} malformed legacy{' '}
                {legacyRead.skippedCorruptedCount === 1 ? 'entry' : 'entries'} while reading session storage.
              </div>
            ) : null}

            {legacyRecords.length > 0 ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {legacyRecords.map((record) => {
                  const dateDisplay = formatScreeningDateLabel(record.dateKey);

                  return (
                    <article
                      key={record.bookingId}
                      aria-label={`Legacy demo ticket ${record.bookingId} for ${record.movieTitle}`}
                    >
                      <TicketCard
                        variant="sides"
                        notchSize="md"
                        tone="cream"
                        elevated={false}
                        className="border border-[#202020]/20 h-full"
                        stub={
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                                Legacy Reference
                              </p>
                              <p className="text-sm font-mono font-extrabold text-[#202020] break-all">
                                {record.bookingId}
                              </p>
                            </div>

                            <Button
                              to={`/booking/${record.showtimeId}/confirmation/${record.bookingId}`}
                              variant="outline"
                              size="sm"
                            >
                              View legacy ticket
                            </Button>
                          </div>
                        }
                      >
                        <div className="flex items-start gap-4">
                          <Link
                            to={`/movies/${record.movieSlug}`}
                            className="shrink-0 w-16 sm:w-20 rounded-xl overflow-hidden border border-[#202020]/15 bg-[#202020]"
                          >
                            <MoviePoster
                              slug={record.movieSlug}
                              src={record.posterUrl}
                              alt={`${record.movieTitle} poster`}
                              title={record.movieTitle}
                              compact
                            />
                          </Link>

                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#B6A2F5]/35 border border-[#202020]/20 text-[10px] font-extrabold uppercase tracking-[0.08em] text-[#202020]">
                                <Ticket className="w-3 h-3" aria-hidden="true" />
                                Browser only · Legacy demo
                              </span>
                              <span className="text-base font-extrabold text-[#202020]">
                                ₹{record.totalInr}
                              </span>
                            </div>

                            <h3 className="text-lg font-bold tracking-tight text-[#202020]">
                              <Link
                                to={`/movies/${record.movieSlug}`}
                                className="hover:underline underline-offset-4"
                              >
                                {record.movieTitle}
                              </Link>
                            </h3>

                            <div className="space-y-1 text-xs sm:text-sm text-[var(--text-secondary)]">
                              <p className="flex items-center gap-1.5 font-medium text-[#202020]">
                                <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>
                                  {record.cinemaName} · {record.auditorium}
                                </span>
                              </p>
                              <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  {dateDisplay}
                                </span>
                                <span className="inline-flex items-center gap-1 font-semibold text-[#202020]">
                                  <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  {record.timeLabel} IST
                                </span>
                              </p>
                              <p className="flex items-center gap-1.5">
                                <Film className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>
                                  {record.format} · {record.language}
                                </span>
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              {record.seats.map((seat) => (
                                <span
                                  key={seat.id}
                                  className="inline-flex items-center px-2 py-0.5 rounded bg-white border border-[#202020]/30 text-[11px] font-bold text-[#202020]"
                                >
                                  {seat.label}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      </TicketCard>
                    </article>
                  );
                })}
              </div>
            ) : null}
          </section>
        ) : null}
      </Container>
    </div>
  );
}
