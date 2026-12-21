import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Eye,
  Info,
  RefreshCw,
  Ticket,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AdminAccessGate } from '../components/admin/AdminAccessGate';
import { PaperTexture } from '../components/brand/PaperTexture';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { Sticker } from '../components/ui/Sticker';
import { useAuth } from '../contexts/AuthContext';
import {
  ADMIN_BOOKING_PAGE_SIZE,
  AdminBookingApiError,
  SUPPORTED_ADMIN_BOOKING_STATUSES,
  adminBookingsClient,
  formatAdminBookingDateTimeIst,
  formatAdminScreeningIst,
  type AdminBookingSummaryDto,
} from '../lib/adminBookingsClient';
import { formatAdminInr } from '../lib/adminClient';
import { adminCinemasClient, type AdminCinemaDto } from '../lib/adminCinemasClient';
import { adminMoviesClient, type AdminMovieDto } from '../lib/adminMoviesClient';
import { usePageTitle } from '../lib/usePageTitle';

function AdminBookingsContent({ adminUserId }: { adminUserId: string }) {
  const { refreshSession } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawPage = Number(searchParams.get('page') ?? '0');
  const currentPage = Number.isInteger(rawPage) && rawPage >= 0 ? rawPage : 0;
  const bookingIdFilter = searchParams.get('bookingId') ?? '';
  const movieIdFilter = searchParams.get('movieId') ?? '';
  const cinemaIdFilter = searchParams.get('cinemaId') ?? '';
  const showtimeIdFilter = searchParams.get('showtimeId') ?? '';
  const statusFilter = searchParams.get('status') ?? '';
  const fromDateFilter = searchParams.get('fromDate') ?? '';
  const toDateFilter = searchParams.get('toDate') ?? '';

  const [bookingIdDraft, setBookingIdDraft] = useState(bookingIdFilter);
  const [showtimeIdDraft, setShowtimeIdDraft] = useState(showtimeIdFilter);

  const [movies, setMovies] = useState<AdminMovieDto[]>([]);
  const [cinemas, setCinemas] = useState<AdminCinemaDto[]>([]);

  const [ownerUserId, setOwnerUserId] = useState<string | null>(null);
  const [bookings, setBookings] = useState<AdminBookingSummaryDto[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);

  const seqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setBookingIdDraft(bookingIdFilter);
  }, [bookingIdFilter]);

  useEffect(() => {
    setShowtimeIdDraft(showtimeIdFilter);
  }, [showtimeIdFilter]);

  // Load read-only movie & cinema filter options (non-blocking)
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      adminMoviesClient.listMovies({ page: 0, size: 50 }, controller.signal),
      adminCinemasClient.listCinemas({ page: 0, size: 50 }, controller.signal),
    ])
      .then(([m, c]) => {
        if (controller.signal.aborted) return;
        setMovies(m.movies);
        setCinemas(c.cinemas);
      })
      .catch(() => {
        // Non-blocking for main booking list
      });
    return () => controller.abort();
  }, []);

  const fetchBookings = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++seqRef.current;

    setIsLoading(true);
    setErrorMessage(null);
    setErrorStatus(null);
    setOwnerUserId(adminUserId);

    try {
      const res = await adminBookingsClient.listBookings(
        {
          page: currentPage,
          size: ADMIN_BOOKING_PAGE_SIZE,
          bookingId: bookingIdFilter,
          movieId: movieIdFilter,
          cinemaId: cinemaIdFilter,
          showtimeId: showtimeIdFilter,
          status: statusFilter,
          fromDate: fromDateFilter,
          toDate: toDateFilter,
        },
        controller.signal,
      );
      if (controller.signal.aborted || seqRef.current !== seq) return;
      setBookings(res.bookings);
      setTotalElements(res.totalElements);
      setTotalPages(res.totalPages);
      setHasNext(res.hasNext);
      setHasPrevious(res.hasPrevious);
      setIsLoading(false);
    } catch (err) {
      if (controller.signal.aborted || seqRef.current !== seq) return;
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof AdminBookingApiError && err.code === 'AUTHENTICATION_REQUIRED') {
        setBookings([]);
        void refreshSession();
        return;
      }
      setBookings([]);
      setErrorStatus(err instanceof AdminBookingApiError ? err.status : null);
      setErrorMessage(
        err instanceof AdminBookingApiError ? err.message : 'Unable to load bookings right now.',
      );
      setIsLoading(false);
    }
  }, [
    adminUserId,
    bookingIdFilter,
    cinemaIdFilter,
    currentPage,
    fromDateFilter,
    movieIdFilter,
    refreshSession,
    showtimeIdFilter,
    statusFilter,
    toDateFilter,
  ]);

  useEffect(() => {
    setBookings([]);
    void fetchBookings();
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchBookings]);

  const updateFilter = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value.trim()) next.set(key, value.trim());
    else next.delete(key);
    next.set('page', '0');
    setSearchParams(next);
  };

  const handleTextFiltersSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next = new URLSearchParams(searchParams);
    if (bookingIdDraft.trim()) next.set('bookingId', bookingIdDraft.trim());
    else next.delete('bookingId');
    if (showtimeIdDraft.trim()) next.set('showtimeId', showtimeIdDraft.trim());
    else next.delete('showtimeId');
    next.set('page', '0');
    setSearchParams(next);
  };

  const clearAllFilters = () => {
    setBookingIdDraft('');
    setShowtimeIdDraft('');
    setSearchParams(new URLSearchParams());
  };

  const goToPage = (page: number) => {
    const next = new URLSearchParams(searchParams);
    next.set('page', String(Math.max(0, page)));
    setSearchParams(next);
  };

  const hasFilters = Boolean(
    bookingIdFilter ||
      movieIdFilter ||
      cinemaIdFilter ||
      showtimeIdFilter ||
      statusFilter ||
      fromDateFilter ||
      toDateFilter,
  );
  const visible = ownerUserId === adminUserId ? bookings : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2 max-w-3xl">
          <Link
            to="/admin"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] text-[var(--text-secondary)] hover:text-[#202020]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back to Admin Overview
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[length:var(--text-3xl)] sm:text-[length:var(--text-4xl)] font-medium tracking-[-0.03em] text-[#202020]">
              Bookings
            </h1>
            <Sticker tone="lavender" shape="stamp" rotation={-1}>
              Read-Only
            </Sticker>
            <Sticker tone="yellow" shape="stamp" rotation={1}>
              DEMO · No Payment
            </Sticker>
          </div>
          <p className="font-serif text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
            Privacy-safe view of confirmed DEMO booking snapshots. Customer emails, phones, tokens,
            and internal database IDs are never exposed here.
          </p>
        </div>
      </div>

      <div
        role="note"
        className="flex items-start gap-2.5 rounded-xl border border-[#202020]/20 bg-[#FFF43B]/35 px-4 py-3 text-xs sm:text-sm text-[#202020]"
      >
        <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          DEMO checkout records only — no real payments have been collected. Totals reflect persisted
          ticket subtotals in integer INR.
        </span>
      </div>

      {/* Filter toolbar */}
      <form
        onSubmit={handleTextFiltersSubmit}
        aria-label="Filter bookings"
        className="rounded-2xl border border-[#202020]/15 bg-white p-4 shadow-[var(--shadow-paper-sm)] space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <label
              htmlFor="bk-filter-id"
              className="block text-[10px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)] mb-1"
            >
              Booking ID
            </label>
            <input
              id="bk-filter-id"
              type="text"
              value={bookingIdDraft}
              onChange={(e) => setBookingIdDraft(e.target.value)}
              placeholder="e.g. bkg-..."
              className="w-full rounded-[10px] border border-[#202020]/25 bg-white px-2.5 py-2 text-xs text-[#202020] placeholder:text-[#202020]/40"
            />
          </div>

          <div>
            <label
              htmlFor="bk-filter-movie"
              className="block text-[10px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)] mb-1"
            >
              Movie
            </label>
            <select
              id="bk-filter-movie"
              value={movieIdFilter}
              onChange={(e) => updateFilter('movieId', e.target.value)}
              className="w-full rounded-[10px] border border-[#202020]/25 bg-white px-2.5 py-2 text-xs text-[#202020]"
            >
              <option value="">All movies</option>
              {movies.map((m) => (
                <option key={m.movieId} value={m.movieId}>
                  {m.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="bk-filter-cinema"
              className="block text-[10px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)] mb-1"
            >
              Cinema
            </label>
            <select
              id="bk-filter-cinema"
              value={cinemaIdFilter}
              onChange={(e) => updateFilter('cinemaId', e.target.value)}
              className="w-full rounded-[10px] border border-[#202020]/25 bg-white px-2.5 py-2 text-xs text-[#202020]"
            >
              <option value="">All cinemas</option>
              {cinemas.map((c) => (
                <option key={c.cinemaId} value={c.cinemaId}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="bk-filter-showtime"
              className="block text-[10px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)] mb-1"
            >
              Showtime ID
            </label>
            <input
              id="bk-filter-showtime"
              type="text"
              value={showtimeIdDraft}
              onChange={(e) => setShowtimeIdDraft(e.target.value)}
              placeholder="e.g. fs-..."
              className="w-full rounded-[10px] border border-[#202020]/25 bg-white px-2.5 py-2 text-xs text-[#202020] placeholder:text-[#202020]/40"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <label
              htmlFor="bk-filter-status"
              className="block text-[10px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)] mb-1"
            >
              Status
            </label>
            <select
              id="bk-filter-status"
              value={statusFilter}
              onChange={(e) => updateFilter('status', e.target.value)}
              className="w-full rounded-[10px] border border-[#202020]/25 bg-white px-2.5 py-2 text-xs text-[#202020]"
            >
              <option value="">All statuses</option>
              {SUPPORTED_ADMIN_BOOKING_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="bk-filter-from"
              className="block text-[10px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)] mb-1"
            >
              From Date (IST)
            </label>
            <input
              id="bk-filter-from"
              type="date"
              value={fromDateFilter}
              onChange={(e) => updateFilter('fromDate', e.target.value)}
              className="w-full rounded-[10px] border border-[#202020]/25 bg-white px-2.5 py-2 text-xs text-[#202020]"
            />
          </div>

          <div>
            <label
              htmlFor="bk-filter-to"
              className="block text-[10px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)] mb-1"
            >
              To Date (IST)
            </label>
            <input
              id="bk-filter-to"
              type="date"
              value={toDateFilter}
              onChange={(e) => updateFilter('toDate', e.target.value)}
              className="w-full rounded-[10px] border border-[#202020]/25 bg-white px-2.5 py-2 text-xs text-[#202020]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pb-0.5">
            <Button type="submit" variant="primary" size="sm">
              Apply
            </Button>
            <div className="flex items-center gap-3">
              <span
                className="text-xs font-semibold text-[var(--text-secondary)] whitespace-nowrap"
                aria-live="polite"
              >
                {totalElements} {totalElements === 1 ? 'booking' : 'bookings'}
              </span>
              {hasFilters ? (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="text-xs font-bold underline underline-offset-2 text-[#202020] cursor-pointer"
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </form>

      {/* Loading */}
      {isLoading ? (
        <div role="status" aria-live="polite" className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded-2xl border border-[#202020]/15 bg-white/80 p-5 animate-pulse space-y-2"
            >
              <div className="h-5 w-48 rounded bg-[#E5DDCF]" />
              <div className="h-3.5 w-72 max-w-full rounded bg-[#E5DDCF]" />
            </div>
          ))}
          <span className="sr-only">Loading bookings…</span>
        </div>
      ) : null}

      {/* Error */}
      {!isLoading && errorMessage ? (
        <div
          role="alert"
          className="rounded-2xl border-2 border-[#202020] bg-[#FFF43B]/45 p-5 space-y-3"
        >
          <div className="flex items-start gap-2.5 text-sm text-[#202020]">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-bold">
                {errorStatus === 403
                  ? 'Access denied by server'
                  : errorStatus === 400
                    ? 'Invalid booking filter'
                    : 'Could not load bookings'}
              </p>
              <p>{errorMessage}</p>
            </div>
          </div>
          <Button type="button" variant="primary" size="sm" onClick={() => void fetchBookings()}>
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Retry
          </Button>
        </div>
      ) : null}

      {/* Empty */}
      {!isLoading && !errorMessage && visible.length === 0 ? (
        <div className="rounded-2xl border border-[#202020]/15 bg-white p-8 text-center space-y-3">
          <Ticket className="w-8 h-8 mx-auto text-[#202020]/40" aria-hidden="true" />
          <h2 className="text-lg font-bold text-[#202020]">No bookings found</h2>
          <p className="text-sm text-[var(--text-secondary)]">
            {hasFilters
              ? 'No confirmed DEMO bookings match your current filters.'
              : 'No confirmed DEMO bookings have been recorded yet.'}
          </p>
          {hasFilters ? (
            <Button type="button" variant="outline" size="sm" onClick={clearAllFilters}>
              Clear filters
            </Button>
          ) : null}
        </div>
      ) : null}

      {/* Results */}
      {!isLoading && !errorMessage && visible.length > 0 ? (
        <>
          <div className="space-y-3">
            {visible.map((b) => (
              <article
                key={b.bookingId}
                className="rounded-2xl border border-[#202020]/15 bg-white p-4 sm:p-5 shadow-[var(--shadow-paper-sm)] flex flex-col lg:flex-row lg:items-center gap-4 min-w-0"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base sm:text-lg font-bold text-[#202020] break-words">
                      {b.movieTitle}
                    </h2>
                    <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#C5F34B]/65 border border-[#202020]/20 text-[10px] font-extrabold text-[#202020]">
                      {b.status}
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#FFF43B]/75 border border-[#202020]/20 text-[10px] font-extrabold text-[#202020]">
                      {b.checkoutMode} · No Payment
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] break-words">
                    <strong className="text-[#202020]">{b.cinemaName}</strong> ·{' '}
                    <span className="font-semibold text-[#202020]">
                      {formatAdminScreeningIst(
                        b.screeningDateIst,
                        b.screeningTimeIst,
                        b.showtimeStartsAt,
                      )}
                    </span>
                  </p>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
                    <span>
                      Seats: <strong className="text-[#202020]">{b.seatCount}</strong>
                    </span>
                    <span>
                      DEMO ticket subtotal:{' '}
                      <strong className="text-[#202020]">
                        {formatAdminInr(b.ticketSubtotalInr)}
                      </strong>{' '}
                      ({b.currency})
                    </span>
                    <span>
                      Created:{' '}
                      <strong className="text-[#202020]">
                        {formatAdminBookingDateTimeIst(b.createdAt)}
                      </strong>
                    </span>
                  </div>

                  <p className="font-mono text-[10px] sm:text-[11px] text-[var(--text-secondary)] break-all">
                    {b.bookingId}
                  </p>
                </div>

                <Button
                  to={`/admin/bookings/${encodeURIComponent(b.bookingId)}`}
                  variant="primary"
                  size="sm"
                  className="shrink-0 self-start lg:self-center"
                  leftIcon={<Eye className="w-3.5 h-3.5" aria-hidden="true" />}
                >
                  View details
                </Button>
              </article>
            ))}
          </div>

          {totalPages > 1 ? (
            <nav
              aria-label="Admin bookings pagination"
              className="flex flex-wrap items-center justify-between gap-3 pt-2"
            >
              <p className="text-xs text-[var(--text-secondary)]">
                Page <strong className="text-[#202020]">{currentPage + 1}</strong> of{' '}
                <strong className="text-[#202020]">{totalPages}</strong>
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!hasPrevious}
                  onClick={() => goToPage(currentPage - 1)}
                  leftIcon={<ChevronLeft className="w-4 h-4" aria-hidden="true" />}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!hasNext}
                  onClick={() => goToPage(currentPage + 1)}
                  rightIcon={<ChevronRight className="w-4 h-4" aria-hidden="true" />}
                >
                  Next
                </Button>
              </div>
            </nav>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

export function AdminBookingsPage() {
  usePageTitle('Admin Bookings');
  return (
    <AdminAccessGate returnPath="/admin/bookings">
      {(user) => (
        <div className="relative pt-6 pb-16 sm:pt-10 sm:pb-20">
          <PaperTexture variant="cream" />
          <Container className="relative z-10">
            <AdminBookingsContent key={user.id} adminUserId={user.id} />
          </Container>
        </div>
      )}
    </AdminAccessGate>
  );
}
