import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AdminAccessGate } from '../components/admin/AdminAccessGate';
import { PaperTexture } from '../components/brand/PaperTexture';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { Sticker } from '../components/ui/Sticker';
import { useAuth } from '../contexts/AuthContext';
import { adminCinemasClient, type AdminAuditoriumDto, type AdminCinemaDto } from '../lib/adminCinemasClient';
import { adminMoviesClient, type AdminMovieDto } from '../lib/adminMoviesClient';
import {
  ADMIN_SHOWTIME_PAGE_SIZE,
  AdminShowtimeApiError,
  adminShowtimesClient,
  type AdminShowtimeDto,
} from '../lib/adminShowtimesClient';
import { usePageTitle } from '../lib/usePageTitle';

function AdminShowtimesContent({ adminUserId }: { adminUserId: string }) {
  const { refreshSession } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawPage = Number(searchParams.get('page') ?? '0');
  const currentPage = Number.isInteger(rawPage) && rawPage >= 0 ? rawPage : 0;
  const movieId = searchParams.get('movieId') ?? '';
  const cinemaId = searchParams.get('cinemaId') ?? '';
  const auditoriumCode = searchParams.get('auditoriumCode') ?? '';
  const dateFilter = searchParams.get('date') ?? '';
  const timingFilter = searchParams.get('timing') ?? '';

  const [movies, setMovies] = useState<AdminMovieDto[]>([]);
  const [cinemas, setCinemas] = useState<AdminCinemaDto[]>([]);
  const [auditoriums, setAuditoriums] = useState<AdminAuditoriumDto[]>([]);

  const [ownerUserId, setOwnerUserId] = useState<string | null>(null);
  const [showtimes, setShowtimes] = useState<AdminShowtimeDto[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const seqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  // Load filter options once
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
        // Non-blocking for main listing
      });
    return () => controller.abort();
  }, []);

  // Load auditoriums when cinema filter changes
  useEffect(() => {
    if (!cinemaId) {
      setAuditoriums([]);
      return;
    }
    const controller = new AbortController();
    adminCinemasClient
      .listAuditoriums(cinemaId, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setAuditoriums(res.auditoriums);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAuditoriums([]);
      });
    return () => controller.abort();
  }, [cinemaId]);

  const fetchShowtimes = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++seqRef.current;

    setIsLoading(true);
    setErrorMessage(null);
    setOwnerUserId(adminUserId);

    try {
      const res = await adminShowtimesClient.listShowtimes(
        {
          page: currentPage,
          size: ADMIN_SHOWTIME_PAGE_SIZE,
          movieId,
          cinemaId,
          auditoriumCode,
          date: dateFilter,
          timing: timingFilter,
        },
        controller.signal,
      );
      if (controller.signal.aborted || seqRef.current !== seq) return;
      setShowtimes(res.showtimes);
      setTotalElements(res.totalElements);
      setTotalPages(res.totalPages);
      setHasNext(res.hasNext);
      setHasPrevious(res.hasPrevious);
      setIsLoading(false);
    } catch (err) {
      if (controller.signal.aborted || seqRef.current !== seq) return;
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof AdminShowtimeApiError && err.code === 'AUTHENTICATION_REQUIRED') {
        setShowtimes([]);
        void refreshSession();
        return;
      }
      setShowtimes([]);
      setErrorMessage(
        err instanceof AdminShowtimeApiError ? err.message : 'Unable to load showtimes.',
      );
      setIsLoading(false);
    }
  }, [adminUserId, auditoriumCode, cinemaId, currentPage, dateFilter, movieId, refreshSession, timingFilter]);

  useEffect(() => {
    setShowtimes([]);
    void fetchShowtimes();
    return () => abortRef.current?.abort();
  }, [fetchShowtimes]);

  const updateFilter = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === 'cinemaId') next.delete('auditoriumCode');
    next.set('page', '0');
    setSearchParams(next);
  };

  const goToPage = (page: number) => {
    const next = new URLSearchParams(searchParams);
    next.set('page', String(Math.max(0, page)));
    setSearchParams(next);
  };

  const hasFilters = Boolean(movieId || cinemaId || auditoriumCode || dateFilter || timingFilter);
  const visible = ownerUserId === adminUserId ? showtimes : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <Link
            to="/admin"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] text-[var(--text-secondary)] hover:text-[#202020]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back to Admin Overview
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[length:var(--text-3xl)] sm:text-[length:var(--text-4xl)] font-medium tracking-[-0.03em] text-[#202020]">
              Showtimes Management
            </h1>
            <Sticker tone="yellow" shape="stamp" rotation={-1}>Schedule</Sticker>
          </div>
          <p className="font-serif text-sm sm:text-base text-[var(--text-secondary)]">
            Server-paginated screening schedule in IST (Asia/Kolkata) with live seat inventory counts.
          </p>
        </div>

        <Button to="/admin/showtimes/new" variant="yellow" size="md">
          <Plus className="w-4 h-4" aria-hidden="true" />
          Schedule showtime
        </Button>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-[#202020]/15 bg-white p-4 shadow-[var(--shadow-paper-sm)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
        <div>
          <label htmlFor="st-filter-movie" className="block text-[10px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)] mb-1">
            Movie
          </label>
          <select
            id="st-filter-movie"
            value={movieId}
            onChange={(e) => updateFilter('movieId', e.target.value)}
            className="w-full rounded-[10px] border border-[#202020]/25 bg-white px-2.5 py-2 text-xs text-[#202020]"
          >
            <option value="">All movies</option>
            {movies.map((m) => (
              <option key={m.movieId} value={m.movieId}>{m.title}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="st-filter-cinema" className="block text-[10px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)] mb-1">
            Cinema
          </label>
          <select
            id="st-filter-cinema"
            value={cinemaId}
            onChange={(e) => updateFilter('cinemaId', e.target.value)}
            className="w-full rounded-[10px] border border-[#202020]/25 bg-white px-2.5 py-2 text-xs text-[#202020]"
          >
            <option value="">All cinemas</option>
            {cinemas.map((c) => (
              <option key={c.cinemaId} value={c.cinemaId}>{c.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="st-filter-audi" className="block text-[10px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)] mb-1">
            Auditorium
          </label>
          <select
            id="st-filter-audi"
            value={auditoriumCode}
            disabled={!cinemaId}
            onChange={(e) => updateFilter('auditoriumCode', e.target.value)}
            className="w-full rounded-[10px] border border-[#202020]/25 bg-white px-2.5 py-2 text-xs text-[#202020] disabled:bg-[#F5F1E9]"
          >
            <option value="">All halls</option>
            {auditoriums.map((a) => (
              <option key={a.code} value={a.code}>{a.name} ({a.code})</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="st-filter-date" className="block text-[10px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)] mb-1">
            IST Date
          </label>
          <input
            id="st-filter-date"
            type="date"
            value={dateFilter}
            onChange={(e) => updateFilter('date', e.target.value)}
            className="w-full rounded-[10px] border border-[#202020]/25 bg-white px-2.5 py-2 text-xs text-[#202020]"
          />
        </div>

        <div>
          <label htmlFor="st-filter-timing" className="block text-[10px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)] mb-1">
            Timing
          </label>
          <select
            id="st-filter-timing"
            value={timingFilter}
            onChange={(e) => updateFilter('timing', e.target.value)}
            className="w-full rounded-[10px] border border-[#202020]/25 bg-white px-2.5 py-2 text-xs text-[#202020]"
          >
            <option value="">All screenings</option>
            <option value="UPCOMING">Upcoming</option>
            <option value="PAST">Past</option>
          </select>
        </div>

        <div className="flex items-center justify-between gap-2 pb-1">
          <span className="text-xs font-semibold text-[var(--text-secondary)] whitespace-nowrap" aria-live="polite">
            {totalElements} total
          </span>
          {hasFilters ? (
            <button
              type="button"
              onClick={() => setSearchParams(new URLSearchParams())}
              className="text-xs font-bold underline underline-offset-2 text-[#202020] cursor-pointer"
            >
              Clear
            </button>
          ) : null}
        </div>
      </div>

      {isLoading ? (
        <div role="status" aria-live="polite" className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-2xl border border-[#202020]/15 bg-white/80 p-5 animate-pulse space-y-2">
              <div className="h-5 w-48 rounded bg-[#E5DDCF]" />
              <div className="h-3.5 w-72 rounded bg-[#E5DDCF]" />
            </div>
          ))}
        </div>
      ) : null}

      {!isLoading && errorMessage ? (
        <div role="alert" className="rounded-2xl border-2 border-[#202020] bg-[#FFF43B]/45 p-5 space-y-3">
          <div className="flex items-start gap-2.5 text-sm text-[#202020]">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <p>{errorMessage}</p>
          </div>
          <Button type="button" variant="primary" size="sm" onClick={() => void fetchShowtimes()}>
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Retry
          </Button>
        </div>
      ) : null}

      {!isLoading && !errorMessage && visible.length === 0 ? (
        <div className="rounded-2xl border border-[#202020]/15 bg-white p-8 text-center space-y-3">
          <CalendarClock className="w-8 h-8 mx-auto text-[#202020]/40" aria-hidden="true" />
          <h2 className="text-lg font-bold text-[#202020]">No matching showtimes</h2>
          <p className="text-sm text-[var(--text-secondary)]">Adjust your filters or schedule a new screening.</p>
        </div>
      ) : null}

      {!isLoading && !errorMessage && visible.length > 0 ? (
        <>
          <div className="space-y-3">
            {visible.map((s) => (
              <article
                key={s.showtimeId}
                className="rounded-2xl border border-[#202020]/15 bg-white p-4 sm:p-5 shadow-[var(--shadow-paper-sm)] flex flex-col lg:flex-row lg:items-center gap-4"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base sm:text-lg font-bold text-[#202020]">{s.movieTitle}</h2>
                    <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#FFF43B]/70 border border-[#202020]/20 text-[10px] font-extrabold text-[#202020]">
                      {s.format}
                    </span>
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">{s.language}</span>
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                    <strong className="text-[#202020]">{s.cinemaName}</strong> · {s.auditoriumName} ({s.auditoriumCode}) ·{' '}
                    <span className="font-semibold text-[#202020]">{s.screeningDateIst} {s.screeningTimeIst} IST</span> · ₹{s.basePriceInr}
                  </p>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)]">
                    <span>Total <strong className="text-[#202020]">{s.totalSeats}</strong></span>
                    <span>Available <strong className="text-[#3F6212]">{s.availableSeats}</strong></span>
                    <span>Held <strong className="text-[#202020]">{s.heldSeats}</strong></span>
                    <span>Booked <strong className="text-[#202020]">{s.bookedSeats}</strong></span>
                    <span>Blocked <strong className="text-[#202020]">{s.blockedSeats}</strong></span>
                  </div>
                  <p className="font-mono text-[10px] text-[var(--text-secondary)] break-all">{s.showtimeId}</p>
                </div>

                <Button
                  to={`/admin/showtimes/${encodeURIComponent(s.showtimeId)}/edit`}
                  variant="primary"
                  size="sm"
                  className="shrink-0 self-start lg:self-center"
                  leftIcon={<Pencil className="w-3.5 h-3.5" aria-hidden="true" />}
                >
                  Edit
                </Button>
              </article>
            ))}
          </div>

          {totalPages > 1 ? (
            <nav aria-label="Admin showtimes pagination" className="flex flex-wrap items-center justify-between gap-3 pt-2">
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

export function AdminShowtimesPage() {
  usePageTitle('Admin Showtimes');
  return (
    <AdminAccessGate returnPath="/admin/showtimes">
      {(user) => (
        <div className="relative pt-6 pb-16 sm:pt-10 sm:pb-20">
          <PaperTexture variant="cream" />
          <Container className="relative z-10">
            <AdminShowtimesContent key={user.id} adminUserId={user.id} />
          </Container>
        </div>
      )}
    </AdminAccessGate>
  );
}
