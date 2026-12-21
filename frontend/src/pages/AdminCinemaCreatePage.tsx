import { ArrowLeft } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AdminAccessGate } from '../components/admin/AdminAccessGate';
import { AdminCinemaForm } from '../components/admin/AdminCinemaForm';
import { PaperTexture } from '../components/brand/PaperTexture';
import { Container } from '../components/ui/Container';
import { Sticker } from '../components/ui/Sticker';
import { useAuth } from '../contexts/AuthContext';
import {
  AdminCinemaApiError,
  adminCinemasClient,
  buildCreateCinemaPayload,
  emptyCinemaFormValues,
  type AdminCinemaFormValues,
} from '../lib/adminCinemasClient';
import { usePageTitle } from '../lib/usePageTitle';

function AdminCinemaCreateContent() {
  const navigate = useNavigate();
  const { ensureCsrfToken, clearCsrfToken, refreshSession } = useAuth();
  const initialValues = useMemo(() => emptyCinemaFormValues(), []);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverFieldErrors, setServerFieldErrors] = useState<Record<string, string>>({});

  const handleCreate = async (values: AdminCinemaFormValues) => {
    setIsSubmitting(true);
    setServerError(null);
    setServerFieldErrors({});
    try {
      const created = await adminCinemasClient.createCinema(buildCreateCinemaPayload(values), {
        ensureCsrfToken,
        clearCsrfToken,
      });
      navigate(`/admin/cinemas/${encodeURIComponent(created.cinemaId)}/edit`, {
        replace: true,
        state: { notice: `Created cinema "${created.name}" successfully.` },
      });
    } catch (err) {
      if (err instanceof AdminCinemaApiError && err.code === 'AUTHENTICATION_REQUIRED') {
        void refreshSession();
        return;
      }
      if (err instanceof AdminCinemaApiError) {
        setServerError(err.message);
        setServerFieldErrors(err.fieldErrors);
      } else {
        setServerError('Unable to create cinema right now.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <Link
          to="/admin/cinemas"
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] text-[var(--text-secondary)] hover:text-[#202020]"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to Cinemas Management
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[length:var(--text-3xl)] sm:text-[length:var(--text-4xl)] font-medium tracking-[-0.03em] text-[#202020]">
            Create Cinema
          </h1>
          <Sticker tone="lime" shape="stamp" rotation={-1}>New Venue</Sticker>
        </div>
      </header>
      <AdminCinemaForm
        mode="create"
        initialValues={initialValues}
        isSubmitting={isSubmitting}
        serverError={serverError}
        serverFieldErrors={serverFieldErrors}
        onSubmit={handleCreate}
        onCancel={() => navigate('/admin/cinemas')}
      />
    </div>
  );
}

export function AdminCinemaCreatePage() {
  usePageTitle('Create Cinema · Admin');
  return (
    <AdminAccessGate returnPath="/admin/cinemas/new">
      {() => (
        <div className="relative pt-6 pb-16 sm:pt-10 sm:pb-20">
          <PaperTexture variant="cream" />
          <Container className="relative z-10">
            <AdminCinemaCreateContent />
          </Container>
        </div>
      )}
    </AdminAccessGate>
  );
}
