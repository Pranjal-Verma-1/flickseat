import { AlertCircle, ArrowLeft, CheckCircle2, ExternalLink, LayoutGrid, Loader2, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AdminAccessGate } from '../components/admin/AdminAccessGate';
import { AdminCinemaForm } from '../components/admin/AdminCinemaForm';
import { PaperTexture } from '../components/brand/PaperTexture';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { useAuth } from '../contexts/AuthContext';
import {
  AdminCinemaApiError,
  adminCinemasClient,
  buildUpdateCinemaPayload,
  cinemaDtoToFormValues,
  type AdminCinemaDto,
  type AdminCinemaFormValues,
} from '../lib/adminCinemasClient';
import { usePageTitle } from '../lib/usePageTitle';

function AdminCinemaEditContent({ cinemaId }: { cinemaId: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { ensureCsrfToken, clearCsrfToken, refreshSession } = useAuth();

  const initialNotice =
    typeof (location.state as { notice?: unknown } | null)?.notice === 'string'
      ? (location.state as { notice: string }).notice
      : null;

  const [cinema, setCinema] = useState<AdminCinemaDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverFieldErrors, setServerFieldErrors] = useState<Record<string, string>>({});
  const [successNotice, setSuccessNotice] = useState<string | null>(initialNotice);
  const abortRef = useRef<AbortController | null>(null);

  const loadCinema = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await adminCinemasClient.getCinema(cinemaId, controller.signal);
      if (controller.signal.aborted) return;
      setCinema(data);
      setIsLoading(false);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof AdminCinemaApiError && err.code === 'AUTHENTICATION_REQUIRED') {
        void refreshSession();
        return;
      }
      setLoadError(err instanceof AdminCinemaApiError ? err.message : 'Unable to load cinema.');
      setIsLoading(false);
    }
  }, [cinemaId, refreshSession]);

  useEffect(() => {
    void loadCinema();
    return () => abortRef.current?.abort();
  }, [loadCinema]);

  const initialValues = useMemo(() => (cinema ? cinemaDtoToFormValues(cinema) : null), [cinema]);

  const handleSave = async (values: AdminCinemaFormValues) => {
    if (!cinema || !initialValues) return;
    const patch = buildUpdateCinemaPayload(initialValues, values);
    if (Object.keys(patch).length === 0) return;

    setIsSubmitting(true);
    setServerError(null);
    setServerFieldErrors({});
    setSuccessNotice(null);
    try {
      const updated = await adminCinemasClient.updateCinema(cinema.cinemaId, patch, {
        ensureCsrfToken,
        clearCsrfToken,
      });
      setCinema(updated);
      setSuccessNotice(`Saved changes to "${updated.name}".`);
    } catch (err) {
      if (err instanceof AdminCinemaApiError && err.code === 'AUTHENTICATION_REQUIRED') {
        void refreshSession();
        return;
      }
      if (err instanceof AdminCinemaApiError) {
        setServerError(err.message);
        setServerFieldErrors(err.fieldErrors);
      } else {
        setServerError('Unable to save cinema changes.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <Link
            to="/admin/cinemas"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] text-[var(--text-secondary)] hover:text-[#202020]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back to Cinemas Management
          </Link>
          <h1 className="text-[length:var(--text-3xl)] sm:text-[length:var(--text-4xl)] font-medium tracking-[-0.03em] text-[#202020]">
            {cinema ? `Edit ${cinema.name}` : 'Edit Cinema'}
          </h1>
        </div>
        {cinema ? (
          <div className="flex flex-wrap gap-2">
            <Button
              to={`/admin/cinemas/${encodeURIComponent(cinema.cinemaId)}/auditoriums`}
              variant="secondary"
              size="sm"
              leftIcon={<LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Manage auditoriums
            </Button>
            <Button
              to={`/cinemas/${encodeURIComponent(cinema.slug)}`}
              variant="outline"
              size="sm"
              rightIcon={<ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              View public page
            </Button>
          </div>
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
          Loading cinema details…
        </div>
      ) : null}

      {!isLoading && loadError ? (
        <div role="alert" className="max-w-2xl rounded-2xl border-2 border-[#202020] bg-[#FFF43B]/45 p-5 space-y-4">
          <div className="flex items-start gap-2.5 text-sm text-[#202020]">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <p>{loadError}</p>
          </div>
          <Button type="button" variant="primary" size="sm" onClick={() => void loadCinema()}>
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Retry
          </Button>
        </div>
      ) : null}

      {!isLoading && cinema && initialValues ? (
        <AdminCinemaForm
          mode="edit"
          initialValues={initialValues}
          existingCinema={cinema}
          isSubmitting={isSubmitting}
          serverError={serverError}
          serverFieldErrors={serverFieldErrors}
          onSubmit={handleSave}
          onCancel={() => navigate('/admin/cinemas')}
        />
      ) : null}
    </div>
  );
}

export function AdminCinemaEditPage() {
  const { cinemaId = '' } = useParams();
  usePageTitle('Edit Cinema · Admin');
  return (
    <AdminAccessGate returnPath={`/admin/cinemas/${encodeURIComponent(cinemaId)}/edit`}>
      {(user) => (
        <div className="relative pt-6 pb-16 sm:pt-10 sm:pb-20">
          <PaperTexture variant="cream" />
          <Container className="relative z-10">
            <AdminCinemaEditContent key={`${user.id}:${cinemaId}`} cinemaId={cinemaId} />
          </Container>
        </div>
      )}
    </AdminAccessGate>
  );
}
