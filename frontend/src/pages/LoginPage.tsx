import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, LogOut, Ticket } from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthPageFrame } from '../components/auth/AuthPageFrame';
import { Button } from '../components/ui/Button';
import { useAuth } from '../contexts/AuthContext';
import { AuthApiError } from '../lib/authClient';
import { getSafeInternalRedirect } from '../lib/authRedirect';
import { usePageTitle } from '../lib/usePageTitle';

interface LoginLocationState {
  registeredEmail?: string;
  registeredNotice?: string;
  from?: string;
}

export { getSafeInternalRedirect };

export function LoginPage() {
  usePageTitle('Login');

  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const locationState = (location.state as LoginLocationState | null) ?? null;

  const { status, user, login, logout, isLoggingOut, logoutError } = useAuth();

  const [email, setEmail] = useState(locationState?.registeredEmail ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  const submittingRef = useRef(false);
  const errorBannerRef = useRef<HTMLDivElement>(null);

  const returnTarget = getSafeInternalRedirect(
    locationState?.from ?? searchParams.get('redirect'),
  );

  useEffect(() => {
    if (formError) {
      errorBannerRef.current?.focus();
    }
  }, [formError]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submittingRef.current) return;

    const trimmedEmail = email.trim();
    const nextFieldErrors: { email?: string; password?: string } = {};

    if (!trimmedEmail) {
      nextFieldErrors.email = 'Email is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextFieldErrors.email = 'Please enter a valid email address.';
    }

    if (!password) {
      nextFieldErrors.password = 'Password is required.';
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setFormError('Please check the highlighted fields and try again.');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setFormError(null);
    setFieldErrors({});

    try {
      await login({ email: trimmedEmail, password });
      setPassword('');
      navigate(returnTarget, { replace: true });
    } catch (err) {
      if (err instanceof AuthApiError) {
        if (err.code === 'INVALID_CREDENTIALS') {
          setFormError('Invalid email or password. Double-check your details and try again.');
        } else if (err.code === 'VALIDATION_FAILED') {
          setFieldErrors({
            email: err.fieldErrors?.email,
            password: err.fieldErrors?.password,
          });
          setFormError(err.message);
        } else if (err.code === 'NETWORK_ERROR' || err.code === 'SERVER_ERROR') {
          setFormError(
            'Unable to reach the FlickSeat server right now. Check that the backend is running and try again.',
          );
        } else {
          setFormError(err.message);
        }
      } else {
        setFormError('Unable to sign in right now. Please try again.');
      }
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  if (status === 'signed-in' && user) {
    return (
      <AuthPageFrame
        eyebrow="FlickSeat Member Pass"
        stickerText="Signed in"
        stickerTone="lime"
        title="You're already signed in."
        subtitle="Your browser holds an active HttpOnly session with the FlickSeat API."
        asideNote={
          <p className="text-xs text-[var(--text-secondary)]">
            Local demo tickets saved in <code className="bg-[#F5F1E9] px-1 py-0.5 rounded">sessionStorage</code> remain separate from your signed-in account.
          </p>
        }
      >
        <div className="space-y-5">
          <div className="rounded-xl border border-[#202020]/15 bg-[#F5F1E9] p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                Active Account
              </p>
              <p className="text-base font-bold text-[#202020] truncate mt-0.5">{user.email}</p>
            </div>
            <span className="inline-flex items-center px-2.5 py-1 rounded bg-[#FFF43B] border border-[#202020] text-[11px] font-extrabold uppercase tracking-wider text-[#202020] shrink-0">
              {user.role}
            </span>
          </div>

          {logoutError ? (
            <div
              role="alert"
              className="rounded-xl border-2 border-[#202020] bg-[#FFF43B] px-4 py-3 text-xs sm:text-sm font-semibold text-[#202020]"
            >
              {logoutError}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button to="/movies" variant="yellow" size="md">
              Explore movies
            </Button>
            <Button to="/my-bookings" variant="outline" size="md" leftIcon={<Ticket className="w-4 h-4" />}>
              My Demo Bookings
            </Button>
            <Button
              variant="secondary"
              size="md"
              disabled={isLoggingOut}
              onClick={() => void logout()}
              leftIcon={<LogOut className="w-4 h-4" />}
            >
              {isLoggingOut ? 'Signing out…' : 'Sign out'}
            </Button>
          </div>
        </div>
      </AuthPageFrame>
    );
  }

  return (
    <AuthPageFrame
      eyebrow="FlickSeat Member Pass"
      stickerText="Welcome back"
      stickerTone="yellow"
      title="Sign in to FlickSeat."
      subtitle="Access your session pass with your registered email and password."
      asideNote={
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-[var(--text-secondary)]">
          <span>New to FlickSeat?</span>
          <Link
            to="/register"
            className="inline-flex min-h-11 items-center font-bold text-[#202020] underline underline-offset-4 hover:opacity-75"
          >
            Create a customer account
          </Link>
        </div>
      }
    >
      <div className="space-y-5">
        {locationState?.registeredNotice ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-start gap-2.5 rounded-xl border-2 border-[#202020] bg-[#C5F34B]/45 px-4 py-3 text-xs sm:text-sm font-semibold text-[#202020]"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{locationState.registeredNotice}</span>
          </div>
        ) : null}

        {formError ? (
          <div
            ref={errorBannerRef}
            role="alert"
            tabIndex={-1}
            className="flex items-start gap-2.5 rounded-xl border-2 border-[#991B1B] bg-[#FEF2F2] px-4 py-3 text-xs sm:text-sm font-semibold text-[#991B1B] outline-none"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{formError}</span>
          </div>
        ) : null}

        <form noValidate onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="login-email"
              className="block text-sm font-bold text-[#202020]"
            >
              Email address
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="username"
              spellCheck={false}
              enterKeyHint="next"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) {
                  setFieldErrors((prev) => ({ ...prev, email: undefined }));
                }
              }}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
              placeholder="patron@example.com"
              className={`mt-1.5 min-h-11 w-full rounded-[10px] px-3.5 py-2.5 text-sm text-[#202020] placeholder:text-[var(--text-muted)] transition-colors ${
                fieldErrors.email
                  ? 'border-2 border-[#B91C1C] bg-[#FEF2F2]'
                  : 'border border-[var(--border-strong)] bg-white focus:border-[#202020]'
              }`}
            />
            {fieldErrors.email ? (
              <p id="login-email-error" className="mt-1.5 text-xs font-semibold text-[#991B1B]">
                {fieldErrors.email}
              </p>
            ) : null}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="login-password"
                className="block text-sm font-bold text-[#202020]"
              >
                Password
              </label>
            </div>
            <div className="relative mt-1.5">
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                enterKeyHint="done"
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
                placeholder="Enter your password"
                className={`min-h-11 w-full rounded-[10px] pl-3.5 pr-12 py-2.5 text-sm text-[#202020] placeholder:text-[var(--text-muted)] transition-colors ${
                  fieldErrors.password
                    ? 'border-2 border-[#B91C1C] bg-[#FEF2F2]'
                    : 'border border-[var(--border-strong)] bg-white focus:border-[#202020]'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-0 my-auto inline-flex h-11 w-11 items-center justify-center rounded-md text-[var(--text-secondary)] hover:text-[#202020] hover:bg-[#F5F1E9] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {fieldErrors.password ? (
              <p id="login-password-error" className="mt-1.5 text-xs font-semibold text-[#991B1B]">
                {fieldErrors.password}
              </p>
            ) : null}
          </div>

          <Button
            type="submit"
            variant="yellow"
            size="lg"
            fullWidth
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
      </div>
    </AuthPageFrame>
  );
}
