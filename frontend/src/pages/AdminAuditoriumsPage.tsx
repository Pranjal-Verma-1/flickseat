import { AlertCircle, ArrowLeft, LayoutGrid, Loader2, Pencil, Plus, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AdminAccessGate } from '../components/admin/AdminAccessGate';
import { PaperTexture } from '../components/brand/PaperTexture';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { Sticker } from '../components/ui/Sticker';
import { useAuth } from '../contexts/AuthContext';
import {
  AdminCinemaApiError,
  adminCinemasClient,
  type AdminAuditoriumDto,
  type AdminCinemaDto,
} from '../lib/adminCinemasClient';
import { usePageTitle } from '../lib/usePageTitle';

function AdminAuditoriumsContent({ cinemaId }: { cinemaId: string }) {
  const { refreshSession } = useAuth();
  const [cinema, setCinema] = useState<AdminCinemaDto | null>(null);
  const [auditoriums, setAuditoriums] = useState<AdminAuditoriumDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadData = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const [cinemaRes, audiRes] = await Promise.all([
        adminCinemasClient.getCinema(cinemaId, controller.signal),
        adminCinemasClient.listAuditoriums(cinemaId, controller.signal),
      ]);
      if (controller.signal.aborted) return;
      setCinema(cinemaRes);
      setAuditoriums(audiRes.auditoriums);
      setIsLoading(false);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof AdminCinemaApiError && err.code === 'AUTHENTICATION_REQUIRED') {
        void refreshSession();
        return;
      }
      setErrorMessage(
        err instanceof AdminCinemaApiError ? err.message : 'Unable to load auditoriums.',
      );
      setIsLoading(false);
    }
  }, [cinemaId, refreshSession]);

  useEffect(() => {
    void loadData();
    return () => abortRef.current?.abort();
  }, [loadData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <Link
            to="/admin/cinemas"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] text-[var(--text-secondary)] hover:text-[#202020]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back to Cinemas Management
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[length:var(--text-3xl)] sm:text-[length:var(--text-4xl)] font-medium tracking-[-0.03em] text-[#202020]">
              {cinema ? `${cinema.name} · Auditoriums` : 'Auditoriums'}
            </h1>
            <Sticker tone="lavender" shape="stamp" rotation={-1}>
              Physical Seats
            </Sticker>
          </div>
          <p className="font-serif text-sm sm:text-base text-[var(--text-secondary)]">
            Physical seat layouts are provisioned automatically when an auditorium is created and remain immutable afterward.
          </p>
        </div>

        <Button
          to={`/admin/cinemas/${encodeURIComponent(cinemaId)}/auditoriums/new`}
          variant="yellow"
          size="md"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Create auditorium
        </Button>
      </div>

      {isLoading ? (
        <div role="status" className="rounded-2xl border border-[#202020]/15 bg-white/85 px-5 py-6 flex items-center gap-3 text-sm text-[var(--text-secondary)]">
          <Loader2 className="w-4 h-4 animate-spin text-[#202020]" aria-hidden="true" />
          Loading auditoriums…
        </div>
      ) : null}

      {!isLoading && errorMessage ? (
        <div role="alert" className="rounded-2xl border-2 border-[#202020] bg-[#FFF43B]/45 p-5 space-y-3">
          <div className="flex items-start gap-2.5 text-sm text-[#202020]">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <p>{errorMessage}</p>
          </div>
          <Button type="button" variant="primary" size="sm" onClick={() => void loadData()}>
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Retry
          </Button>
        </div>
      ) : null}

      {!isLoading && !errorMessage && auditoriums.length === 0 ? (
        <div className="rounded-2xl border border-[#202020]/15 bg-white p-8 text-center space-y-3">
          <LayoutGrid className="w-8 h-8 mx-auto text-[#202020]/40" aria-hidden="true" />
          <h2 className="text-lg font-bold text-[#202020]">No auditoriums yet</h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Create an auditorium to automatically provision its physical seats in PostgreSQL.
          </p>
        </div>
      ) : null}

      {!isLoading && !errorMessage && auditoriums.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {auditoriums.map((audi) => (
            <article
              key={`${audi.cinemaId}:${audi.code}`}
              className="rounded-2xl border border-[#202020]/15 bg-white p-5 shadow-[var(--shadow-paper-sm)] flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-[#202020]">{audi.name}</h2>
                  <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#F5F1E9] border border-[#202020]/20 font-mono text-[11px] font-bold text-[#202020]">
                    {audi.code}
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                  Geometry: <strong className="text-[#202020]">{audi.totalRows} rows × {audi.seatsPerRow} seats</strong>
                  {audi.aisleAfterSeat !== null ? ` · aisle after seat ${audi.aisleAfterSeat}` : ''}
                </p>

                <p className="text-xs text-[var(--text-secondary)]">
                  Physical seats: <strong className="text-[#202020]">{audi.physicalSeatCount}</strong> ·{' '}
                  Upcoming screenings: <strong className="text-[#202020]">{audi.upcomingScreenings}</strong> ·{' '}
                  Confirmed bookings: <strong className="text-[#202020]">{audi.confirmedBookingCount}</strong>
                </p>

                <div className="flex flex-wrap gap-1.5">
                  {audi.supportedFormats.map((fmt) => (
                    <span
                      key={fmt}
                      className="inline-flex items-center px-2 py-0.5 rounded bg-[#FFF43B]/65 border border-[#202020]/20 text-[10px] font-extrabold text-[#202020]"
                    >
                      {fmt}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex justify-end">
                <Button
                  to={`/admin/cinemas/${encodeURIComponent(cinemaId)}/auditoriums/${encodeURIComponent(audi.code)}/edit`}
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
      ) : null}
    </div>
  );
}

export function AdminAuditoriumsPage() {
  const { cinemaId = '' } = useParams();
  usePageTitle('Admin Auditoriums');
  return (
    <AdminAccessGate returnPath={`/admin/cinemas/${encodeURIComponent(cinemaId)}/auditoriums`}>
      {(user) => (
        <div className="relative pt-6 pb-16 sm:pt-10 sm:pb-20">
          <PaperTexture variant="cream" />
          <Container className="relative z-10">
            <AdminAuditoriumsContent key={`${user.id}:${cinemaId}`} cinemaId={cinemaId} />
          </Container>
        </div>
      )}
    </AdminAccessGate>
  );
}
