import { AlertCircle, ArrowLeft, CheckCircle2, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { AdminAccessGate } from '../components/admin/AdminAccessGate';
import { AdminMovieForm } from '../components/admin/AdminMovieForm';
import { PaperTexture } from '../components/brand/PaperTexture';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { Sticker } from '../components/ui/Sticker';
import { useAuth } from '../contexts/AuthContext';
import {
  AdminMovieApiError,
  adminMoviesClient,
  buildUpdateMoviePayload,
  movieDtoToFormValues,
  type AdminMovieDto,
  type AdminMovieFormValues,
} from '../lib/adminMoviesClient';
import { usePageTitle } from '../lib/usePageTitle';

function AdminMovieEditContent({ movieId }: { movieId: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { ensureCsrfToken, clearCsrfToken, refreshSession } = useAuth();

  const initialNotice =
    typeof (location.state as { notice?: unknown } | null)?.notice === 'string'
      ? (location.state as { notice: string }).notice
      : null;

  const [movie, setMovie] = useState<AdminMovieDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverFieldErrors, setServerFieldErrors] = useState<Record<string, string>>({});
  const [successNotice, setSuccessNotice] = useState<string | null>(initialNotice);

  const abortRef = useRef<AbortController | null>(null);

  const loadMovie = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setLoadError(null);

    try {
      const data = await adminMoviesClient.getMovie(movieId, controller.signal);
      if (controller.signal.aborted) return;
      setMovie(data);
      setIsLoading(false);
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof AdminMovieApiError && err.code === 'AUTHENTICATION_REQUIRED') {
        void refreshSession();
        return;
      }
      setLoadError(
        err instanceof AdminMovieApiError
          ? err.message
          : 'Unable to load this movie from the backend.',
      );
      setIsLoading(false);
    }
  }, [movieId, refreshSession]);

  useEffect(() => {
    void loadMovie();
    return () => abortRef.current?.abort();
  }, [loadMovie]);

  const initialValues = useMemo(
    () => (movie ? movieDtoToFormValues(movie) : null),
    [movie],
  );

  const handleSave = async (values: AdminMovieFormValues) => {
    if (!movie || !initialValues) return;
    const patch = buildUpdateMoviePayload(initialValues, values);
    if (Object.keys(patch).length === 0) return;

    setIsSubmitting(true);
    setServerError(null);
    setServerFieldErrors({});
    setSuccessNotice(null);

    try {
      const updated = await adminMoviesClient.updateMovie(movie.movieId, patch, {
        ensureCsrfToken,
        clearCsrfToken,
      });
      setMovie(updated);
      setSuccessNotice(`Saved changes to "${updated.title}".`);
    } catch (err) {
      if (err instanceof AdminMovieApiError && err.code === 'AUTHENTICATION_REQUIRED') {
        void refreshSession();
        return;
      }
      if (err instanceof AdminMovieApiError) {
        setServerError(err.message);
        setServerFieldErrors(err.fieldErrors);
      } else {
        setServerError('Unable to save movie changes right now. Please try again.');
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
            to="/admin/movies"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] text-[var(--text-secondary)] hover:text-[#202020]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back to Movies Management
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[length:var(--text-3xl)] sm:text-[length:var(--text-4xl)] font-medium tracking-[-0.03em] text-[#202020]">
              {movie ? `Edit ${movie.title}` : 'Edit Movie'}
            </h1>
            <Sticker tone="lavender" shape="stamp" rotation={-1}>
              Metadata Only
            </Sticker>
          </div>
        </div>

        {movie ? (
          <Button
            to={`/movies/${movie.slug}`}
            variant="outline"
            size="sm"
            rightIcon={<ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            View public page
          </Button>
        ) : null}
      </header>

      {successNotice ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-[#202020]/25 bg-[#C5F34B]/45 px-4 py-3 flex items-center gap-2.5 text-sm font-semibold text-[#202020]"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{successNotice}</span>
        </div>
      ) : null}

      {isLoading ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-[#202020]/15 bg-white/85 px-5 py-6 flex items-center gap-3 text-sm font-medium text-[var(--text-secondary)]"
        >
          <Loader2 className="w-4 h-4 animate-spin text-[#202020]" aria-hidden="true" />
          Loading movie details…
        </div>
      ) : null}

      {!isLoading && loadError ? (
        <div
          role="alert"
          className="max-w-2xl rounded-2xl border-2 border-[#202020] bg-[#FFF43B]/45 p-5 space-y-4"
        >
          <div className="flex items-start gap-2.5 text-sm text-[#202020]">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-bold">Could not load movie</p>
              <p>{loadError}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="primary" size="sm" onClick={() => void loadMovie()}>
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Retry
            </Button>
            <Button to="/admin/movies" variant="outline" size="sm">
              Return to list
            </Button>
          </div>
        </div>
      ) : null}

      {!isLoading && movie && initialValues ? (
        <AdminMovieForm
          mode="edit"
          initialValues={initialValues}
          existingMovie={movie}
          isSubmitting={isSubmitting}
          serverError={serverError}
          serverFieldErrors={serverFieldErrors}
          onSubmit={handleSave}
          onCancel={() => navigate('/admin/movies')}
        />
      ) : null}
    </div>
  );
}

export function AdminMovieEditPage() {
  const { movieId = '' } = useParams();
  usePageTitle('Edit Movie · Admin');
  return (
    <AdminAccessGate returnPath={`/admin/movies/${movieId}/edit`}>
      {(user) => (
        <div className="relative pt-6 pb-16 sm:pt-10 sm:pb-20">
          <PaperTexture variant="cream" />
          <Container className="relative z-10">
            <AdminMovieEditContent key={`${user.id}:${movieId}`} movieId={movieId} />
          </Container>
        </div>
      )}
    </AdminAccessGate>
  );
}
