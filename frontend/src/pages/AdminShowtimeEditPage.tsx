import { AlertCircle, ArrowLeft, CheckCircle2, ExternalLink, Loader2, Lock, RefreshCw, Save } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AdminAccessGate } from '../components/admin/AdminAccessGate';
import { PaperTexture } from '../components/brand/PaperTexture';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { useAuth } from '../contexts/AuthContext';
import {
  AdminShowtimeApiError,
  adminShowtimesClient,
  buildLanguagePatchPayload,
  type AdminShowtimeDto,
} from '../lib/adminShowtimesClient';
import { usePageTitle } from '../lib/usePageTitle';

function AdminShowtimeEditContent({ showtimeId }: { showtimeId: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { ensureCsrfToken, clearCsrfToken, refreshSession } = useAuth();

  const initialNotice =
    typeof (location.state as { notice?: unknown } | null)?.notice === 'string'
      ? (location.state as { notice: string }).notice
      : null;

  const [showtime, setShowtime] = useState<AdminShowtimeDto | null>(null);
  const [language, setLanguage] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(initialNotice);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const loadShowtime = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await adminShowtimesClient.getShowtime(showtimeId, controller.signal);
      if (controller.signal.aborted) return;
      setShowtime(data);
      setLanguage(data.language);
      setIsLoading(false);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof AdminShowtimeApiError && err.code === 'AUTHENTICATION_REQUIRED') {
        void refreshSession();
        return;
      }
      setLoadError(err instanceof AdminShowtimeApiError ? err.message : 'Unable to load showtime.');
      setIsLoading(false);
    }
  }, [refreshSession, showtimeId]);

  useEffect(() => {
    void loadShowtime();
    return () => abortRef.current?.abort();
  }, [loadShowtime]);

  const patch = showtime ? buildLanguagePatchPayload(showtime.language, language) : null;

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!showtime || !patch || isSubmitting) return;
    setIsSubmitting(true);
    setServerError(null);
    setSuccessNotice(null);
    try {
      const updated = await adminShowtimesClient.updateShowtimeLanguage(
        showtime.showtimeId,
        patch.language,
        { ensureCsrfToken, clearCsrfToken },
      );
      setShowtime(updated);
      setLanguage(updated.language);
      setSuccessNotice(`Updated language to "${updated.language}".`);
    } catch (err) {
      if (err instanceof AdminShowtimeApiError && err.code === 'AUTHENTICATION_REQUIRED') {
        void refreshSession();
        return;
      }
      setServerError(
        err instanceof AdminShowtimeApiError ? err.message : 'Unable to update showtime.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <Link
            to="/admin/showtimes"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] text-[var(--text-secondary)] hover:text-[#202020]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back to Showtimes Management
          </Link>
          <h1 className="text-[length:var(--text-3xl)] sm:text-[length:var(--text-4xl)] font-medium tracking-[-0.03em] text-[#202020]">
            {showtime ? showtime.movieTitle : 'Edit Showtime'}
          </h1>
        </div>
        {showtime ? (
          <Button
            to={`/booking/${encodeURIComponent(showtime.showtimeId)}`}
            variant="outline"
            size="sm"
            rightIcon={<ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            View public screening
          </Button>
        ) : null}
      </header>

      {successNotice ? (
        <div role="status" aria-live="polite" className="rounded-xl border border-[#202020]/25 bg-[#C5F34B]/45 px-4 py-3 flex items-center gap-2.5 text-sm font-semibold text-[#202020]">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{successNotice}</span>
        </div>
      ) : null}

      {isLoading ? (
        <div role="status" className="rounded-2xl border border-[#202020]/15 bg-white/85 px-5 py-6 flex items-center gap-3 text-sm text-[var(--text-secondary)]">
          <Loader2 className="w-4 h-4 animate-spin text-[#202020]" aria-hidden="true" />
          Loading showtime…
        </div>
      ) : null}

      {!isLoading && loadError ? (
        <div role="alert" className="max-w-2xl rounded-2xl border-2 border-[#202020] bg-[#FFF43B]/45 p-5 space-y-3">
          <p className="text-sm text-[#202020]">{loadError}</p>
          <Button type="button" variant="primary" size="sm" onClick={() => void loadShowtime()}>
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Retry
          </Button>
        </div>
      ) : null}

      {!isLoading && showtime ? (
        <form onSubmit={(e) => void handleSave(e)} noValidate className="max-w-3xl space-y-6">
          {serverError ? (
            <div role="alert" className="rounded-xl border-2 border-[#202020] bg-[#FFF43B]/45 px-4 py-3.5 flex items-start gap-2.5 text-sm text-[#202020]">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{serverError}</span>
            </div>
          ) : null}

          <div className="rounded-2xl border border-[#202020]/15 bg-white p-5 sm:p-6 shadow-[var(--shadow-paper-sm)] space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-[#202020]/15 bg-[#F5F1E9] p-4 text-xs">
              <div className="sm:col-span-2">
                <p className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  <Lock className="w-3 h-3" aria-hidden="true" /> Canonical Showtime ID (Immutable)
                </p>
                <p className="mt-1 font-mono font-bold text-[#202020] break-all">{showtime.showtimeId}</p>
              </div>
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-secondary)]">Movie</p>
                <p className="mt-1 font-bold text-[#202020]">{showtime.movieTitle} ({showtime.durationMinutes} min)</p>
              </div>
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-secondary)]">Cinema &amp; Auditorium</p>
                <p className="mt-1 font-bold text-[#202020]">{showtime.cinemaName} · {showtime.auditoriumName} ({showtime.auditoriumCode})</p>
              </div>
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-secondary)]">Format &amp; Base Price</p>
                <p className="mt-1 font-bold text-[#202020]">{showtime.format} · ₹{showtime.basePriceInr}</p>
              </div>
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-secondary)]">IST Window</p>
                <p className="mt-1 font-bold text-[#202020]">{showtime.screeningDateIst} {showtime.screeningTimeIst} IST</p>
              </div>
              <div className="sm:col-span-2 pt-2 border-t border-[#202020]/10 flex flex-wrap gap-x-4 gap-y-1">
                <span>Total <strong>{showtime.totalSeats}</strong></span>
                <span>Available <strong>{showtime.availableSeats}</strong></span>
                <span>Held <strong>{showtime.heldSeats}</strong></span>
                <span>Booked <strong>{showtime.bookedSeats}</strong></span>
                <span>Blocked <strong>{showtime.blockedSeats}</strong></span>
              </div>
            </div>

            <div>
              <label htmlFor="st-edit-language" className="block text-xs font-extrabold uppercase tracking-[0.08em] text-[#202020] mb-1.5">
                Language * (Safe Display Metadata)
              </label>
              <input
                id="st-edit-language"
                type="text"
                required
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full rounded-[10px] border border-[#202020]/25 bg-white px-3.5 py-2.5 text-sm text-[#202020] focus:border-[#202020] focus:outline-none focus:ring-2 focus:ring-[#FFF43B]"
              />
              <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
                Movie, cinema, auditorium, format, schedule, and base price are immutable to protect initialized seat inventory, active holds, and historical booking snapshots.
              </p>
            </div>

            <div className="flex flex-wrap justify-end gap-3 pt-4 border-t border-[#202020]/10">
              <Button type="button" variant="outline" size="md" onClick={() => navigate('/admin/showtimes')}>
                Cancel
              </Button>
              <Button type="submit" variant="yellow" size="md" disabled={isSubmitting || !patch}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    Saving…
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" aria-hidden="true" />
                    Save language
                  </>
                )}
              </Button>
            </div>
          </div>
        </form>
      ) : null}
    </div>
  );
}

export function AdminShowtimeEditPage() {
  const { showtimeId = '' } = useParams();
  usePageTitle('Edit Showtime · Admin');
  return (
    <AdminAccessGate returnPath={`/admin/showtimes/${encodeURIComponent(showtimeId)}/edit`}>
      {(user) => (
        <div className="relative pt-6 pb-16 sm:pt-10 sm:pb-20">
          <PaperTexture variant="cream" />
          <Container className="relative z-10">
            <AdminShowtimeEditContent key={`${user.id}:${showtimeId}`} showtimeId={showtimeId} />
          </Container>
        </div>
      )}
    </AdminAccessGate>
  );
}
