import { AlertCircle, Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { resolveAdminViewMode } from '../../lib/adminClient';
import type { AuthUser } from '../../lib/authClient';
import { PaperTexture } from '../brand/PaperTexture';
import { Button } from '../ui/Button';
import { Container } from '../ui/Container';
import { Sticker } from '../ui/Sticker';
import { TicketCard } from '../ui/TicketCard';

interface AdminAccessGateProps {
  returnPath: string;
  children: (user: AuthUser) => ReactNode;
}

/**
 * Shared client-side gate for `/admin/*` screens.
 * Backend Spring Security remains the authoritative authorization boundary.
 */
export function AdminAccessGate({ returnPath, children }: AdminAccessGateProps) {
  const { status, user, sessionError, refreshSession } = useAuth();
  const viewMode = resolveAdminViewMode(status, user);

  if (viewMode === 'guest') {
    return <Navigate to="/login" replace state={{ from: returnPath }} />;
  }

  if (viewMode === 'loading') {
    return (
      <div className="relative pt-10 pb-20">
        <PaperTexture variant="cream" />
        <Container className="relative z-10">
          <div
            role="status"
            aria-live="polite"
            className="max-w-2xl rounded-2xl border border-[#202020]/15 bg-white/85 px-5 py-6 flex items-center gap-3 text-sm font-medium text-[var(--text-secondary)]"
          >
            <Loader2 className="w-4 h-4 animate-spin text-[#202020]" aria-hidden="true" />
            Verifying administrator session…
          </div>
        </Container>
      </div>
    );
  }

  if (viewMode === 'session-error') {
    return (
      <div className="relative pt-10 pb-20">
        <PaperTexture variant="cream" />
        <Container className="relative z-10">
          <div
            role="alert"
            className="max-w-2xl rounded-2xl border-2 border-[#202020] bg-[#FFF43B]/45 px-5 py-5 space-y-4"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[#202020] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h1 className="text-base font-bold text-[#202020]">Could not verify your session</h1>
                <p className="text-sm text-[#202020]/85">
                  {sessionError ?? 'Unable to reach the FlickSeat backend right now.'}
                </p>
              </div>
            </div>
            <Button type="button" variant="primary" size="sm" onClick={() => void refreshSession()}>
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Retry session check
            </Button>
          </div>
        </Container>
      </div>
    );
  }

  if (viewMode === 'forbidden' || !user) {
    return (
      <div className="relative pt-10 pb-20">
        <PaperTexture variant="cream" />
        <Container className="relative z-10">
          <div className="max-w-2xl">
            <TicketCard
              variant="arch"
              notchSize="lg"
              tone="white"
              elevated
              className="border border-[#202020]/15"
            >
              <div className="p-3 sm:p-5 text-center space-y-5">
                <div className="flex justify-center">
                  <Sticker tone="yellow" shape="stamp" rotation={-1.5}>
                    403 · Access Denied
                  </Sticker>
                </div>

                <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#202020] text-[#FFF43B] mx-auto">
                  <ShieldAlert className="h-6 w-6" aria-hidden="true" />
                </div>

                <h1 className="text-[length:var(--text-2xl)] sm:text-[length:var(--text-3xl)] font-medium tracking-[-0.02em] text-[#202020]">
                  Administrator access required.
                </h1>

                <p className="font-serif text-base text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
                  Your account ({user?.email}) does not have{' '}
                  <strong className="font-semibold text-[#202020]">ADMIN</strong> permissions. This
                  boundary is enforced on the server by Spring Security.
                </p>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <Button to="/my-bookings" variant="yellow" size="md">
                    View my bookings
                  </Button>
                  <Button to="/" variant="outline" size="md">
                    Back to home
                  </Button>
                </div>
              </div>
            </TicketCard>
          </div>
        </Container>
      </div>
    );
  }

  return <>{children(user)}</>;
}
