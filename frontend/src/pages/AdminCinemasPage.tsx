import {
  AlertCircle,
  ArrowLeft,
  Building2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  LayoutGrid,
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
  ADMIN_CINEMA_PAGE_SIZE,
  AdminCinemaApiError,
  adminCinemasClient,
  type AdminCinemaDto,
} from '../lib/adminCinemasClient';
import { usePageTitle } from '../lib/usePageTitle';

function AdminCinemasContent({ adminUserId }: { adminUserId: string }) {
  const { refreshSession } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawPage = Number(searchParams.get('page') ?? '0');
  const currentPage = Number.isInteger(rawPage) && rawPage >= 0 ? rawPage : 0;
  const committedQuery = searchParams.get('q') ?? '';

  const [searchInput, setSearchInput] = useState(committedQuery);
  const [ownerUserId, setOwnerUserId] = useState<string | null>(null);
  const [cinemas, setCinemas] = useState<AdminCinemaDto[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const reqSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => setSearchInput(committedQuery), [committedQuery]);

  useEffect(() => {
    if (searchInput === committedQuery) return;
    const t = window.setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      if (searchInput.trim()) next.set('q', searchInput.trim());
      else next.delete('q');
      next.set('page', '0');
      setSearchParams(next, { replace: true });
    }, 250);
    return () => window.clearTimeout(t);
  }, [searchInput, committedQuery, searchParams, setSearchParams]);

  const fetchCinemas = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++reqSeqRef.current;

    setIsLoading(true);
    setErrorMessage(null);
    setOwnerUserId(adminUserId);

    try {
      const res = await adminCinemasClient.listCinemas(
        { page: currentPage, size: ADMIN_CINEMA_PAGE_SIZE, q: committedQuery },
        controller.signal,
      );
      if (controller.signal.aborted || reqSeqRef.current !== seq) return;
      setCinemas(res.cinemas);
      setTotalElements(res.totalElements);
      setTotalPages(res.totalPages);
      setHasNext(res.hasNext);
      setHasPrevious(res.hasPrevious);
      setIsLoading(false);
    } catch (err) {
      if (controller.signal.aborted || reqSeqRef.current !== seq) return;
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof AdminCinemaApiError && err.code === 'AUTHENTICATION_REQUIRED') {
        setCinemas([]);
        void refreshSession();
        return;
      }
      setCinemas([]);
      setErrorMessage(
        err instanceof AdminCinemaApiError ? err.message : 'Unable to load cinemas right now.',
      );
      setIsLoading(false);
    }
  }, [adminUserId, committedQuery, currentPage, refreshSession]);

  useEffect(() => {
    setCinemas([]);
    void fetchCinemas();
    return () => abortRef.current?.abort();
  }, [fetchCinemas]);

  const goToPage = (page: number) => {
    const next = new URLSearchParams(searchParams);
    next.set('page', String(Math.max(0, page)));
    setSearchParams(next);
  };

  const visible = ownerUserId === adminUserId ? cinemas : [];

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
              Cinemas Management
            </h1>
            <Sticker tone="yellow" shape="stamp" rotation={-1}>Venues</Sticker>
          </div>
          <p className="font-serif text-sm sm:text-base text-[var(--text-secondary)]">
            Manage venues and inspect auditoriums. Slugs and auditorium geometries remain immutable after creation.
          </p>
        </div>
        <Button to="/admin/cinemas/new" variant="yellow" size="md">
          <Plus className="w-4 h-4" aria-hidden="true" />
          Create cinema
        </Button>
      </div>

      <div className="rounded-2xl border border-[#202020]/15 bg-white p-4 shadow-[var(--shadow-paper-sm)] flex flex-col sm:flex-row gap-3 sm:items-end">
        <div className="flex-1 min-w-0">
          <label
            htmlFor="admin-cinemas-search"
            className="block text-[11px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)] mb-1"
          >
            Search by cinema name
          </label>
          <div className="relative">
            <Search
              className="w-4 h-4 text-[#202020]/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="admin-cinemas-search"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search cinemas…"
              className="w-full rounded-[10px] border border-[#202020]/25 bg-white pl-9 pr-3.5 py-2 text-sm text-[#202020] placeholder:text-[#202020]/40 focus:border-[#202020] focus:outline-none focus:ring-2 focus:ring-[#FFF43B]"
            />
          </div>
        </div>
        <p className="text-xs font-semibold text-[var(--text-secondary)] pb-2 whitespace-nowrap" aria-live="polite">
          {totalElements} {totalElements === 1 ? 'cinema' : 'cinemas'}
        </p>
      </div>

      {isLoading ? (
        <div role="status" aria-live="polite" className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-2xl border border-[#202020]/15 bg-white/80 p-5 animate-pulse space-y-2">
              <div className="h-5 w-48 rounded bg-[#E5DDCF]" />
              <div className="h-3.5 w-64 rounded bg-[#E5DDCF]" />
            </div>
          ))}
        </div>
      ) : null}

      {!isLoading && errorMessage ? (
        <div role="alert" className="rounded-2xl border-2 border-[#202020] bg-[#FFF43B]/45 p-5 space-y-3">
          <div className="flex items-start gap-2.5 text-sm text-[#202020]">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-bold">Could not load cinemas</p>
              <p>{errorMessage}</p>
            </div>
          </div>
          <Button type="button" variant="primary" size="sm" onClick={() => void fetchCinemas()}>
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Retry
          </Button>
        </div>
      ) : null}

      {!isLoading && !errorMessage && visible.length === 0 ? (
        <div className="rounded-2xl border border-[#202020]/15 bg-white p-8 text-center space-y-3">
          <Building2 className="w-8 h-8 mx-auto text-[#202020]/40" aria-hidden="true" />
          <h2 className="text-lg font-bold text-[#202020]">No matching cinemas</h2>
          <p className="text-sm text-[var(--text-secondary)]">Adjust your search or create a new venue.</p>
          {committedQuery ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchInput('');
                setSearchParams(new URLSearchParams());
              }}
            >
              Clear search
            </Button>
          ) : null}
        </div>
      ) : null}

      {!isLoading && !errorMessage && visible.length > 0 ? (
        <>
          <div className="space-y-3">
            {visible.map((cinema) => (
              <article
                key={cinema.cinemaId}
                className="rounded-2xl border border-[#202020]/15 bg-white p-4 sm:p-5 shadow-[var(--shadow-paper-sm)] flex flex-col lg:flex-row lg:items-center gap-4"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-[#202020]">{cinema.name}</h2>
                    {cinema.shortCode ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#F5F1E9] border border-[#202020]/20 font-mono text-[10px] font-bold uppercase text-[#202020]">
                        {cinema.shortCode}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                    {cinema.area} · {cinema.location} · <span className="font-mono">{cinema.slug}</span>
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    <strong className="text-[#202020]">{cinema.auditoriumCount}</strong>{' '}
                    {cinema.auditoriumCount === 1 ? 'auditorium' : 'auditoriums'} ·{' '}
                    <strong className="text-[#202020]">{cinema.totalSeatCapacity}</strong> physical seats ·{' '}
                    <strong className="text-[#202020]">{cinema.upcomingScreenings}</strong> upcoming screenings
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    to={`/cinemas/${encodeURIComponent(cinema.slug)}`}
                    variant="outline"
                    size="sm"
                    rightIcon={<ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />}
                  >
                    Public
                  </Button>
                  <Button
                    to={`/admin/cinemas/${encodeURIComponent(cinema.cinemaId)}/auditoriums`}
                    variant="secondary"
                    size="sm"
                    leftIcon={<LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />}
                  >
                    Auditoriums
                  </Button>
                  <Button
                    to={`/admin/cinemas/${encodeURIComponent(cinema.cinemaId)}/edit`}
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
            <nav aria-label="Admin cinemas pagination" className="flex flex-wrap items-center justify-between gap-3 pt-2">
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

export function AdminCinemasPage() {
  usePageTitle('Admin Cinemas');
  return (
    <AdminAccessGate returnPath="/admin/cinemas">
      {(user) => (
        <div className="relative pt-6 pb-16 sm:pt-10 sm:pb-20">
          <PaperTexture variant="cream" />
          <Container className="relative z-10">
            <AdminCinemasContent key={user.id} adminUserId={user.id} />
          </Container>
        </div>
      )}
    </AdminAccessGate>
  );
}
