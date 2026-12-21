import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthPageFrame } from '../components/auth/AuthPageFrame';
import { Button } from '../components/ui/Button';
import { useAuth } from '../contexts/AuthContext';
import { AuthApiError } from '../lib/authClient';
import { usePageTitle } from '../lib/usePageTitle';

export function RegisterPage() {
  usePageTitle('Create Account');

  const navigate = useNavigate();
  const { status, user, registerCustomer } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isDuplicateEmail, setIsDuplicateEmail] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});

  const submittingRef = useRef(false);
  const errorBannerRef = useRef<HTMLDivElement>(null);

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
    } else if (trimmedEmail.length > 320) {
      nextFieldErrors.email = 'Email must not exceed 320 characters.';
    }

    if (!password) {
      nextFieldErrors.password = 'Password is required.';
    } else if (password.length < 8 || password.length > 72) {
      nextFieldErrors.password = 'Password must be between 8 and 72 characters.';
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setIsDuplicateEmail(false);
      setFormError('Please check the highlighted fields and try again.');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setFormError(null);
    setIsDuplicateEmail(false);
    setFieldErrors({});

    try {
      const created = await registerCustomer({ email: trimmedEmail, password });
      setPassword('');
      navigate('/login', {
        replace: true,
        state: {
          registeredEmail: created.email,
          registeredNotice: 'Account created! Sign in with your new credentials.',
        },
      });
    } catch (err) {
      if (err instanceof AuthApiError) {
        if (err.code === 'EMAIL_ALREADY_REGISTERED') {
          setIsDuplicateEmail(true);
          setFieldErrors({ email: 'An account with this email already exists.' });
          setFormError('An account with this email already exists. Try signing in instead.');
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
        setFormError('Could not create your account right now. Please try again.');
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
        stickerText="Active pass"
        stickerTone="lime"
        title="You're already signed in."
        subtitle="Sign out first if you want to register a different customer account."
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-secondary)]">
            Currently signed in as <strong className="text-[#202020]">{user.email}</strong>.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button to="/" variant="yellow" size="md">
              Go to homepage
            </Button>
            <Button to="/login" variant="outline" size="md">
              Manage session
            </Button>
          </div>
        </div>
      </AuthPageFrame>
    );
  }

  return (
    <AuthPageFrame
      eyebrow="FlickSeat Member Pass"
      stickerText="Free signup"
      stickerTone="lavender"
      title="Create your FlickSeat account."
      subtitle="Join the programme in one step. Public signup creates a standard customer account."
      asideNote={
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-[var(--text-secondary)]">
          <span>Already registered?</span>
          <Link
            to="/login"
            className="inline-flex min-h-11 items-center font-bold text-[#202020] underline underline-offset-4 hover:opacity-75"
          >
            Sign in instead
          </Link>
        </div>
      }
    >
      <div className="space-y-5">
        {formError ? (
          <div
            ref={errorBannerRef}
            role="alert"
            tabIndex={-1}
            className="flex items-start gap-2.5 rounded-xl border-2 border-[#991B1B] bg-[#FEF2F2] px-4 py-3 text-xs sm:text-sm font-semibold text-[#991B1B] outline-none"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p>{formError}</p>
              {isDuplicateEmail ? (
                <p>
                  <Link
                    to="/login"
                    state={{ registeredEmail: email.trim() }}
                    className="inline-flex min-h-11 items-center underline underline-offset-4 font-bold hover:opacity-80"
                  >
                    Go to sign in
                  </Link>
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        <form noValidate onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="register-email"
              className="block text-sm font-bold text-[#202020]"
            >
              Email address
            </label>
            <input
              id="register-email"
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
              aria-describedby={fieldErrors.email ? 'register-email-error' : undefined}
              placeholder="patron@example.com"
              className={`mt-1.5 min-h-11 w-full rounded-[10px] px-3.5 py-2.5 text-sm text-[#202020] placeholder:text-[var(--text-muted)] transition-colors ${
                fieldErrors.email
                  ? 'border-2 border-[#B91C1C] bg-[#FEF2F2]'
                  : 'border border-[var(--border-strong)] bg-white focus:border-[#202020]'
              }`}
            />
            {fieldErrors.email ? (
              <p id="register-email-error" className="mt-1.5 text-xs font-semibold text-[#991B1B]">
                {fieldErrors.email}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="register-password"
              className="block text-sm font-bold text-[#202020]"
            >
              Password
            </label>
            <div className="relative mt-1.5">
              <input
                id="register-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={8}
                maxLength={72}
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
                aria-describedby={
                  fieldErrors.password
                    ? 'register-password-error register-password-hint'
                    : 'register-password-hint'
                }
                placeholder="Choose 8–72 characters"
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
            <p id="register-password-hint" className="mt-1.5 text-xs text-[var(--text-secondary)]">
              Use 8 to 72 characters. Passwords are hashed on the server with BCrypt.
            </p>
            {fieldErrors.password ? (
              <p id="register-password-error" className="mt-1 text-xs font-semibold text-[#991B1B]">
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
            {isSubmitting ? 'Creating account…' : 'Create account'}
          </Button>
        </form>
      </div>
    </AuthPageFrame>
  );
}
