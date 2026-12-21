import { ArrowLeft } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AdminAccessGate } from '../components/admin/AdminAccessGate';
import { AdminMovieForm } from '../components/admin/AdminMovieForm';
import { PaperTexture } from '../components/brand/PaperTexture';
import { Container } from '../components/ui/Container';
import { Sticker } from '../components/ui/Sticker';
import { useAuth } from '../contexts/AuthContext';
import {
  AdminMovieApiError,
  adminMoviesClient,
  buildCreateMoviePayload,
  emptyMovieFormValues,
  type AdminMovieFormValues,
} from '../lib/adminMoviesClient';
import { usePageTitle } from '../lib/usePageTitle';

function AdminMovieCreateContent() {
  const navigate = useNavigate();
  const { ensureCsrfToken, clearCsrfToken, refreshSession } = useAuth();
  const initialValues = useMemo(() => emptyMovieFormValues(), []);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverFieldErrors, setServerFieldErrors] = useState<Record<string, string>>({});

  const handleCreate = async (values: AdminMovieFormValues) => {
    setIsSubmitting(true);
    setServerError(null);
    setServerFieldErrors({});

    try {
      const payload = buildCreateMoviePayload(values);
      const created = await adminMoviesClient.createMovie(payload, {
        ensureCsrfToken,
        clearCsrfToken,
      });
      navigate(`/admin/movies/${created.movieId}/edit`, {
        replace: true,
        state: { notice: `Created "${created.title}" successfully.` },
      });
    } catch (err) {
      if (err instanceof AdminMovieApiError && err.code === 'AUTHENTICATION_REQUIRED') {
        void refreshSession();
        return;
      }
      if (err instanceof AdminMovieApiError) {
        setServerError(err.message);
        setServerFieldErrors(err.fieldErrors);
      } else {
        setServerError('Unable to create movie right now. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <Link
          to="/admin/movies"
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] text-[var(--text-secondary)] hover:text-[#202020]"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to Movies Management
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[length:var(--text-3xl)] sm:text-[length:var(--text-4xl)] font-medium tracking-[-0.03em] text-[#202020]">
            Create Movie
          </h1>
          <Sticker tone="lime" shape="stamp" rotation={-1}>
            New Entry
          </Sticker>
        </div>
        <p className="font-serif text-sm sm:text-base text-[var(--text-secondary)]">
          Add a film to the FlickSeat catalog. Public IDs are generated server-side and slugs cannot be changed after creation.
        </p>
      </header>

      <AdminMovieForm
        mode="create"
        initialValues={initialValues}
        isSubmitting={isSubmitting}
        serverError={serverError}
        serverFieldErrors={serverFieldErrors}
        onSubmit={handleCreate}
        onCancel={() => navigate('/admin/movies')}
      />
    </div>
  );
}

export function AdminMovieCreatePage() {
  usePageTitle('Create Movie · Admin');
  return (
    <AdminAccessGate returnPath="/admin/movies/new">
      {() => (
        <div className="relative pt-6 pb-16 sm:pt-10 sm:pb-20">
          <PaperTexture variant="cream" />
          <Container className="relative z-10">
            <AdminMovieCreateContent />
          </Container>
        </div>
      )}
    </AdminAccessGate>
  );
}
