import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, Lock, RefreshCw, Save } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AdminAccessGate } from '../components/admin/AdminAccessGate';
import { PaperTexture } from '../components/brand/PaperTexture';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { useAuth } from '../contexts/AuthContext';
import {
  ADMIN_AUDITORIUM_FORMATS,
  AdminCinemaApiError,
  adminCinemasClient,
  type AdminAuditoriumDto,
  type UpdateAdminAuditoriumPayload,
} from '../lib/adminCinemasClient';
import { usePageTitle } from '../lib/usePageTitle';

function AdminAuditoriumEditContent({
  cinemaId,
  auditoriumCode,
}: {
  cinemaId: string;
  auditoriumCode: string;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { ensureCsrfToken, clearCsrfToken, refreshSession } = useAuth();

  const initialNotice =
    typeof (location.state as { notice?: unknown } | null)?.notice === 'string'
      ? (location.state as { notice: string }).notice
      : null;

  const [audi, setAudi] = useState<AdminAuditoriumDto | null>(null);
  const [name, setName] = useState('');
  const [formats, setFormats] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(initialNotice);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const loadAudi = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await adminCinemasClient.getAuditorium(cinemaId, auditoriumCode, controller.signal);
      if (controller.signal.aborted) return;
      setAudi(data);
      setName(data.name);
      setFormats([...data.supportedFormats]);
      setIsLoading(false);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof AdminCinemaApiError && err.code === 'AUTHENTICATION_REQUIRED') {
        void refreshSession();
        return;
      }
      setLoadError(err instanceof AdminCinemaApiError ? err.message : 'Unable to load auditorium.');
      setIsLoading(false);
    }
  }, [auditoriumCode, cinemaId, refreshSession]);

  useEffect(() => {
    void loadAudi();
    return () => abortRef.current?.abort();
  }, [loadAudi]);

  const isDirty = audi
    ? name.trim() !== audi.name.trim() ||
      [...formats].sort().join(',') !== [...audi.supportedFormats].sort().join(',')
    : false;

  const toggleFormat = (fmt: string) => {
    setFormats((prev) => (prev.includes(fmt) ? prev.filter((x) => x !== fmt) : [...prev, fmt]));
  };

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!audi || !isDirty || isSubmitting) return;
    if (!name.trim()) {
      setServerError('Auditorium name is required.');
      return;
    }
    if (formats.length === 0) {
      setServerError('Select at least one supported format.');
      return;
    }

    const patch: UpdateAdminAuditoriumPayload = {};
    if (name.trim() !== audi.name.trim()) patch.name = name.trim();
    if ([...formats].sort().join(',') !== [...audi.supportedFormats].sort().join(',')) {
      patch.supportedFormats = [...formats];
    }

    setIsSubmitting(true);
    setServerError(null);
    setSuccessNotice(null);
    try {
      const updated = await adminCinemasClient.updateAuditorium(
        cinemaId,
        audi.code,
        patch,
        { ensureCsrfToken, clearCsrfToken },
      );
      setAudi(updated);
      setName(updated.name);
      setFormats([...updated.supportedFormats]);
      setSuccessNotice(`Saved changes to "${updated.name}".`);
    } catch (err) {
      if (err instanceof AdminCinemaApiError && err.code === 'AUTHENTICATION_REQUIRED') {
        void refreshSession();
        return;
      }
      setServerError(
        err instanceof AdminCinemaApiError ? err.message : 'Unable to save auditorium changes.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <Link
          to={`/admin/cinemas/${encodeURIComponent(cinemaId)}/auditoriums`}
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] text-[var(--text-secondary)] hover:text-[#202020]"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to Auditoriums
        </Link>
        <h1 className="text-[length:var(--text-3xl)] sm:text-[length:var(--text-4xl)] font-medium tracking-[-0.03em] text-[#202020]">
          {audi ? `Edit ${audi.name}` : 'Edit Auditorium'}
        </h1>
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
          Loading auditorium…
        </div>
      ) : null}

      {!isLoading && loadError ? (
        <div role="alert" className="max-w-2xl rounded-2xl border-2 border-[#202020] bg-[#FFF43B]/45 p-5 space-y-3">
          <p className="text-sm text-[#202020]">{loadError}</p>
          <Button type="button" variant="primary" size="sm" onClick={() => void loadAudi()}>
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Retry
          </Button>
        </div>
      ) : null}

      {!isLoading && audi ? (
        <form onSubmit={(e) => void handleSave(e)} noValidate className="max-w-3xl space-y-6">
          {serverError ? (
            <div role="alert" className="rounded-xl border-2 border-[#202020] bg-[#FFF43B]/45 px-4 py-3.5 flex items-start gap-2.5 text-sm text-[#202020]">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{serverError}</span>
            </div>
          ) : null}

          <div className="rounded-2xl border border-[#202020]/15 bg-white p-5 sm:p-6 shadow-[var(--shadow-paper-sm)] space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-[#202020]/15 bg-[#F5F1E9] p-4 text-xs">
              <div>
                <p className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  <Lock className="w-3 h-3" aria-hidden="true" /> Cinema ID (Immutable)
                </p>
                <p className="mt-1 font-mono font-bold text-[#202020] break-all">{audi.cinemaId}</p>
              </div>
              <div>
                <p className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  <Lock className="w-3 h-3" aria-hidden="true" /> Auditorium Code (Immutable)
                </p>
                <p className="mt-1 font-mono font-bold text-[#202020]">{audi.code}</p>
              </div>
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  Geometry (Immutable)
                </p>
                <p className="mt-1 font-bold text-[#202020]">
                  {audi.totalRows} rows × {audi.seatsPerRow} seats ({audi.physicalSeatCount} physical seats)
                </p>
              </div>
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  Aisle Position (Immutable)
                </p>
                <p className="mt-1 font-bold text-[#202020]">
                  {audi.aisleAfterSeat !== null ? `After seat ${audi.aisleAfterSeat}` : 'None'}
                </p>
              </div>
            </div>

            <div>
              <label htmlFor="audi-edit-name" className="block text-xs font-extrabold uppercase tracking-[0.08em] text-[#202020] mb-1.5">
                Auditorium Name *
              </label>
              <input
                id="audi-edit-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-[10px] border border-[#202020]/25 bg-white px-3.5 py-2.5 text-sm text-[#202020] focus:border-[#202020] focus:outline-none focus:ring-2 focus:ring-[#FFF43B]"
              />
            </div>

            <fieldset>
              <legend className="block text-xs font-extrabold uppercase tracking-[0.08em] text-[#202020] mb-1.5">
                Supported Formats *
              </legend>
              <div className="flex flex-wrap gap-2.5">
                {ADMIN_AUDITORIUM_FORMATS.map((fmt) => {
                  const checked = formats.includes(fmt);
                  return (
                    <label
                      key={fmt}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold cursor-pointer ${
                        checked
                          ? 'bg-[#FFF43B] border-[#202020] text-[#202020]'
                          : 'bg-white border-[#202020]/25 text-[var(--text-secondary)]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleFormat(fmt)}
                        className="accent-[#202020]"
                      />
                      {fmt}
                    </label>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] text-[var(--text-secondary)]">
                Removing a format used by upcoming screenings will be rejected by the server (<code>409 AUDITORIUM_FORMAT_IN_USE</code>).
              </p>
            </fieldset>

            <div className="flex flex-wrap justify-end gap-3 pt-4 border-t border-[#202020]/10">
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={() => navigate(`/admin/cinemas/${encodeURIComponent(cinemaId)}/auditoriums`)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="yellow" size="md" disabled={isSubmitting || !isDirty}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    Saving…
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" aria-hidden="true" />
                    Save changes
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

export function AdminAuditoriumEditPage() {
  const { cinemaId = '', auditoriumCode = '' } = useParams();
  usePageTitle('Edit Auditorium · Admin');
  return (
    <AdminAccessGate
      returnPath={`/admin/cinemas/${encodeURIComponent(cinemaId)}/auditoriums/${encodeURIComponent(auditoriumCode)}/edit`}
    >
      {(user) => (
        <div className="relative pt-6 pb-16 sm:pt-10 sm:pb-20">
          <PaperTexture variant="cream" />
          <Container className="relative z-10">
            <AdminAuditoriumEditContent
              key={`${user.id}:${cinemaId}:${auditoriumCode}`}
              cinemaId={cinemaId}
              auditoriumCode={auditoriumCode}
            />
          </Container>
        </div>
      )}
    </AdminAccessGate>
  );
}
