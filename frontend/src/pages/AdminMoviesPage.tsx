import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Film,
  Pencil,
  Plus,
  RefreshCw,
  Search,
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
  ADMIN_MOVIE_PAGE_SIZE,
  AdminMovieApiError,
  adminMoviesClient,
  type AdminMovieDto,
} from '../lib/adminMoviesClient';
import { usePageTitle } from '../lib/usePageTitle';

function MoviePosterThumb({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="shrink-0 w-14 aspect-[3/4] rounded-lg border border-[#202020]/15 bg-[#E5DDCF] overflow-hidden flex items-center justify-center">
      {!failed && src ? (
        <img
          src={src}
          alt={alt}
          width={56}
          height={75}
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <Film className="w-5 h-5 text-[#202020]/45" aria-hidden="true" />
      )}
    </div>
  );
}

interface AdminMoviesContentProps {
  adminUserId: string;
}

function AdminMoviesContent({ adminUserId }: AdminMoviesContentProps) {
  const { refreshSession } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawPage = Number(searchParams.get('page') ?? '0');
  const currentPage = Number.isInteger(rawPage) && rawPage >= 0 ? rawPage : 0;
  const rawStatus = searchParams.get('status') ?? '';
  const statusFilter =
    rawStatus === 'NOW_SHOWING' || rawStatus === 'COMING_SOON' ? rawStatus : '';
  const committedQuery = searchParams.get('q') ?? '';

  const [searchInput, setSearchInput] = useState(committedQuery);
  const [ownerUserId, setOwnerUserId] = useState<string | null>(null);
  const [movies, setMovies] = useState<AdminMovieDto[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const requestSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  // Keep input synced on Back/Forward navigation
  useEffect(() => {
    setSearchInput(committedQuery);
  }, [committedQuery]);

  // Debounce search text into URL search params
  useEffect(() => {
    if (searchInput === committedQuery) return;
    const timer = window.setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      if (searchInput.trim()) {
        next.set('q', searchInput.trim());
      } else {
        next.delete('q');
      }
      next.set('page', '0');
      setSearchParams(next, { replace: true });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput, committedQuery, searchParams, setSearchParams]);

  const fetchMovies = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++requestSeqRef.current;

    setIsLoading(true);
    setErrorMessage(null);
    setOwnerUserId(adminUserId);

    try {
      const res = await adminMoviesClient.listMovies(
        { page: currentPage, size: ADMIN_MOVIE_PAGE_SIZE, status: statusFilter, q: committedQuery },
        controller.signal,
      );
      if (controller.signal.aborted || requestSeqRef.current !== seq) return;
      setMovies(res.movies);
      setTotalElements(res.totalElements);
      setTotalPages(res.totalPages);
      setHasNext(res.hasNext);
      setHasPrevious(res.hasPrevious);
      setIsLoading(false);
    } catch (err) {
      if (controller.signal.aborted || requestSeqRef.current !== seq) return;
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof AdminMovieApiError && err.code === 'AUTHENTICATION_REQUIRED') {
        setMovies([]);
        void refreshSession();
        return;
      }
      setMovies([]);
      setErrorMessage(
        err instanceof AdminMovieApiError
          ? err.message
          : 'Unable to load movies right now. Please try again.',
      );
      setIsLoading(false);
    }
  }, [adminUserId, committedQuery, currentPage, refreshSession, statusFilter]);

  useEffect(() => {
    setMovies([]);
    void fetchMovies();
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchMovies]);

  const setStatusFilter = (value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value === 'NOW_SHOWING' || value === 'COMING_SOON') {
      next.set('status', value);
    } else {
      next.delete('status');
    }
    next.set('page', '0');
    setSearchParams(next);
  };

  const goToPage = (page: number) => {
    const next = new URLSearchParams(searchParams);
    next.set('page', String(Math.max(0, page)));
    setSearchParams(next);
  };

  const visibleMovies = ownerUserId === adminUserId ? movies : [];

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
              Movies Management
            </h1>
            <Sticker tone="yellow" shape="stamp" rotation={-1}>
              Catalog
            </Sticker>
          </div>
          <p className="font-serif text-sm sm:text-base text-[var(--text-secondary)]">
            Create new films or edit safe catalog metadata. Slugs remain immutable to preserve public discovery links.
          </p>
        </div>

        <Button to="/admin/movies/new" variant="yellow" size="md">
          <Plus className="w-4 h-4" aria-hidden="true" />
          Create movie
        </Button>
      </div>

      {/* Toolbar */}
      <div className="rounded-2xl border border-[#202020]/15 bg-white p-4 shadow-[var(--shadow-paper-sm)] flex flex-col sm:flex-row gap-3 sm:items-end">
        <div className="flex-1 min-w-0">
          <label
            htmlFor="admin-movies-search"
            className="block text-[11px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)] mb-1"
          >
            Search by title
          </label>
          <div className="relative">
            <Search
              className="w-4 h-4 text-[#202020]/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="admin-movies-search"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search movies…"
              className="w-full rounded-[10px] border border-[#202020]/25 bg-white pl-9 pr-3.5 py-2 text-sm text-[#202020] placeholder:text-[#202020]/40 focus:border-[#202020] focus:outline-none focus:ring-2 focus:ring-[#FFF43B]"
            />
          </div>
        </div>

        <div className="sm:w-48">
          <label
            htmlFor="admin-movies-status"
            className="block text-[11px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)] mb-1"
          >
            Release status
          </label>
          <select
            id="admin-movies-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-[10px] border border-[#202020]/25 bg-white px-3 py-2 text-sm text-[#202020] focus:border-[#202020] focus:outline-none focus:ring-2 focus:ring-[#FFF43B]"
          >
            <option value="">All statuses</option>
            <option value="NOW_SHOWING">Now Showing</option>
            <option value="COMING_SOON">Coming Soon</option>
          </select>
        </div>

        <div className="text-xs font-semibold text-[var(--text-secondary)] pb-2 sm:pl-2 whitespace-nowrap" aria-live="polite">
          {totalElements} {totalElements === 1 ? 'movie' : 'movies'}
        </div>
      </div>

      {isLoading ? (
        <div role="status" aria-live="polite" className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded-2xl border border-[#202020]/15 bg-white/80 p-4 flex gap-4 animate-pulse"
            >
              <div className="w-14 h-[75px] rounded-lg bg-[#E5DDCF]" />
              <div className="flex-1 space-y-2 py-1">
                <div className="h-5 w-48 rounded bg-[#E5DDCF]" />
                <div className="h-3.5 w-32 rounded bg-[#E5DDCF]" />
              </div>
            </div>
          ))}
          <span className="sr-only">Loading movies…</span>
        </div>
      ) : null}

      {!isLoading && errorMessage ? (
        <div
          role="alert"
          className="rounded-2xl border-2 border-[#202020] bg-[#FFF43B]/45 p-5 space-y-3"
        >
          <div className="flex items-start gap-2.5 text-sm text-[#202020]">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-bold">Could not load movies</p>
              <p>{errorMessage}</p>
            </div>
          </div>
          <Button type="button" variant="primary" size="sm" onClick={() => void fetchMovies()}>
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Retry
          </Button>
        </div>
      ) : null}

      {!isLoading && !errorMessage && visibleMovies.length === 0 ? (
        <div className="rounded-2xl border border-[#202020]/15 bg-white p-8 text-center space-y-4">
          <Film className="w-8 h-8 mx-auto text-[#202020]/40" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-[#202020]">No matching movies</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Try adjusting your search or status filter, or create a new film.
            </p>
          </div>
          {(statusFilter || committedQuery) ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchInput('');
                setSearchParams(new URLSearchParams());
              }}
            >
              Clear filters
            </Button>
          ) : null}
        </div>
      ) : null}

      {!isLoading && !errorMessage && visibleMovies.length > 0 ? (
        <>
          <div className="space-y-3">
            {visibleMovies.map((movie) => (
              <article
                key={movie.movieId}
                className="rounded-2xl border border-[#202020]/15 bg-white p-4 shadow-[var(--shadow-paper-sm)] flex flex-col sm:flex-row sm:items-center gap-4"
              >
                <div className="flex items-start gap-3.5 flex-1 min-w-0">
                  <MoviePosterThumb
                    src={movie.posterPath}
                    alt={movie.posterAlt || `${movie.title} poster`}
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base sm:text-lg font-bold text-[#202020] truncate">
                        {movie.title}
                      </h2>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-extrabold uppercase tracking-[0.08em] text-[#202020] ${
                          movie.releaseStatus === 'NOW_SHOWING'
                            ? 'bg-[#C5F34B]/80 border-[#202020]/25'
                            : 'bg-[#B6A2F5]/40 border-[#202020]/20'
                        }`}
                      >
                        {movie.releaseStatus === 'NOW_SHOWING' ? 'Now Showing' : 'Coming Soon'}
                      </span>
                    </div>

                    <p className="text-xs text-[var(--text-secondary)]">
                      <span className="font-mono">{movie.slug}</span> · {movie.durationMinutes} min ·{' '}
                      {movie.genre} · {movie.language}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {movie.supportedFormats.map((fmt) => (
                        <span
                          key={fmt}
                          className="inline-flex items-center px-2 py-0.5 rounded bg-[#F5F1E9] border border-[#202020]/15 text-[10px] font-bold text-[#202020]"
                        >
                          {fmt}
                        </span>
                      ))}
                      {(movie.upcomingScreenings > 0 || movie.confirmedBookingCount > 0) ? (
                        <span className="text-[11px] text-[var(--text-secondary)] ml-1">
                          {movie.upcomingScreenings} upcoming · {movie.confirmedBookingCount} confirmed
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    to={`/movies/${movie.slug}`}
                    variant="outline"
                    size="sm"
                    rightIcon={<ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />}
                  >
                    Public
                  </Button>
                  <Button
                    to={`/admin/movies/${movie.movieId}/edit`}
                    variant="primary"
                    size="sm"
                    leftIcon={<Pencil className="w-3.5 h-3.5" aria-hidden="true" />}
                  >
                    Edit
                  </Button>
                </div>
              </article>
            ))}
          </div>

          {totalPages > 1 ? (
            <nav
              aria-label="Admin movies pagination"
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

export function AdminMoviesPage() {
  usePageTitle('Admin Movies');
  return (
    <AdminAccessGate returnPath="/admin/movies">
      {(user) => (
        <div className="relative pt-6 pb-16 sm:pt-10 sm:pb-20">
          <PaperTexture variant="cream" />
          <Container className="relative z-10">
            <AdminMoviesContent key={user.id} adminUserId={user.id} />
          </Container>
        </div>
      )}
    </AdminAccessGate>
  );
}
