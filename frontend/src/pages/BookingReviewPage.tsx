import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Film,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Ticket,
  Trash2,
} from 'lucide-react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BookingBreadcrumbs } from '../components/booking/BookingBreadcrumbs';
import { BookingProgress } from '../components/booking/BookingProgress';
import { PaperTexture } from '../components/brand/PaperTexture';
import { DetailPageSkeleton } from '../components/discovery/DiscoverySkeletons';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { Sticker } from '../components/ui/Sticker';
import { TicketCard } from '../components/ui/TicketCard';
import { useAuth } from '../contexts/AuthContext';
import {
  clearActiveHoldPointer,
  generateIdempotencyKey,
  loadActiveHoldPointer,
  saveActiveHoldPointer,
  type ActiveHoldPointer,
} from '../data/activeHoldStorage';
import { clearBookingDraft } from '../data/bookingDraft';
import { DEMO_FEE_PER_TICKET_INR, getCategoryLabel, type SeatCategory } from '../data/seats';
import {
  CheckoutApiError,
  checkoutClient,
  type SeatHoldDto,
  type SeatCategoryUpper,
} from '../lib/checkoutClient';
import { formatIstDateOption } from '../lib/discoveryAdapters';
import { discoveryClient, isAbortError } from '../lib/discoveryClient';
import {
  computeClockSkewMs,
  computeRemainingSeconds,
  formatCountdown,
} from '../lib/holdCountdown';
import { usePageTitle } from '../lib/usePageTitle';

function toLowerCategory(cat: SeatCategoryUpper): SeatCategory {
  if (cat === 'ROYAL') return 'royal';
  if (cat === 'PREMIUM') return 'premium';
  return 'classic';
}

function formatBackendTimeLabel(isoStartsAt: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(isoStartsAt));
  } catch {
    return isoStartsAt;
  }
}

export function BookingReviewPage() {
  const { showId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const auth = useAuth();

  const trimmedShowId = showId?.trim() ?? '';
  const queryHoldId = searchParams.get('holdId')?.trim() || null;

  const [pointer, setPointer] = useState<ActiveHoldPointer | null>(null);
  const [hold, setHold] = useState<SeatHoldDto | null>(null);
  const [posterUrl, setPosterUrl] = useState<string>('');
  const [clockSkewMs, setClockSkewMs] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<CheckoutApiError | null>(null);

  const [acknowledged, setAcknowledged] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isReleasing, setIsReleasing] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [releaseError, setReleaseError] = useState<string | null>(null);

  const submittingRef = useRef(false);
  const releasingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const errorAlertRef = useRef<HTMLDivElement>(null);

  const loadHold = useCallback(
    async (explicitHoldId?: string) => {
      if (!trimmedShowId) {
        setIsLoading(false);
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const stored = loadActiveHoldPointer(trimmedShowId);
      const targetHoldId = explicitHoldId ?? queryHoldId ?? stored?.holdId ?? null;

      if (!targetHoldId) {
        setPointer(null);
        setHold(null);
        setLoadError(null);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setLoadError(null);
      setReleaseError(null);

      try {
        const fetchedHold = await checkoutClient.getSeatHold(targetHoldId, controller.signal);
        if (controller.signal.aborted) return;

        if (fetchedHold.showtimeId !== trimmedShowId) {
          setHold(null);
          setLoadError(
            new CheckoutApiError(
              'NOT_FOUND',
              'This seat hold belongs to a different screening.',
              404,
            ),
          );
          setIsLoading(false);
          return;
        }

        const effectivePointer: ActiveHoldPointer =
          stored && stored.holdId === fetchedHold.holdId
            ? stored
            : {
                version: 1,
                showtimeId: fetchedHold.showtimeId,
                holdId: fetchedHold.holdId,
                holdIdempotencyKey: '',
                confirmIdempotencyKey: generateIdempotencyKey('confirm'),
                seatIds: fetchedHold.seats.map((s) => s.seatId),
                updatedAt: new Date().toISOString(),
              };

        saveActiveHoldPointer(effectivePointer);
        setPointer(effectivePointer);
        setHold(fetchedHold);

        const skew = computeClockSkewMs(fetchedHold.serverTime);
        setClockSkewMs(skew);
        setRemainingSeconds(
          fetchedHold.status === 'ACTIVE'
            ? computeRemainingSeconds(fetchedHold.expiresAt, skew)
            : 0,
        );

        // Fetch poster metadata gracefully without failing review if optional metadata lookup fails
        discoveryClient
          .getShowtimeSeats(trimmedShowId, controller.signal)
          .then((sm) => {
            if (!controller.signal.aborted && sm.moviePosterUrl) {
              setPosterUrl(sm.moviePosterUrl);
            }
          })
          .catch(() => undefined);
      } catch (err) {
        if (isAbortError(err)) return;
        const apiErr =
          err instanceof CheckoutApiError
            ? err
            : new CheckoutApiError(
                'NETWORK_ERROR',
                'Unable to load your seat hold. Check your connection and retry.',
                0,
              );
        setLoadError(apiErr);
        if (apiErr.code === 'NOT_FOUND') {
          clearActiveHoldPointer(trimmedShowId);
          setPointer(null);
          setHold(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    },
    [trimmedShowId, queryHoldId],
  );

  useEffect(() => {
    if (auth.status === 'loading') return;
    if (auth.status !== 'signed-in' || !auth.user) {
      setIsLoading(false);
      return;
    }
    void loadHold();
    return () => {
      abortRef.current?.abort();
    };
  }, [auth.status, auth.user, loadHold]);

  // Informational live countdown tick using backend expiresAt + serverTime clock skew
  useEffect(() => {
    if (!hold || hold.status !== 'ACTIVE') {
      setRemainingSeconds(0);
      return;
    }
    const update = () => {
      setRemainingSeconds(computeRemainingSeconds(hold.expiresAt, clockSkewMs));
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [hold, clockSkewMs]);

  useEffect(() => {
    headingRef.current?.focus();
  }, [trimmedShowId]);

  useEffect(() => {
    if (submitError || releaseError) {
      errorAlertRef.current?.focus();
    }
  }, [submitError, releaseError]);

  const isExpired =
    hold !== null && (hold.status === 'EXPIRED' || (hold.status === 'ACTIVE' && remainingSeconds <= 0));

  const categoryBreakdown = useMemo(() => {
    if (!hold) return [];
    const grouped = new Map<SeatCategoryUpper, { count: number; unitPrice: number; subtotal: number }>();
    for (const s of hold.seats) {
      const existing = grouped.get(s.category);
      if (existing) {
        existing.count += 1;
        existing.subtotal += s.priceInr;
      } else {
        grouped.set(s.category, { count: 1, unitPrice: s.priceInr, subtotal: s.priceInr });
      }
    }
    return [...grouped.entries()].map(([cat, stats]) => ({
      category: toLowerCategory(cat),
      label: getCategoryLabel(toLowerCategory(cat)),
      ...stats,
    }));
  }, [hold]);

  const dateMeta = useMemo(() => {
    if (!hold) return undefined;
    return formatIstDateOption(hold.screeningDateIst);
  }, [hold]);

  usePageTitle(hold ? `Review Hold — ${hold.movieTitle}` : 'Review Booking');

  const handleReleaseHold = async () => {
    if (!hold || releasingRef.current || isSubmitting) return;
    releasingRef.current = true;
    setIsReleasing(true);
    setReleaseError(null);
    setSubmitError(null);

    try {
      await checkoutClient.releaseSeatHold(hold.holdId, {
        ensureCsrfToken: auth.ensureCsrfToken,
        clearCsrfToken: auth.clearCsrfToken,
      });
      clearActiveHoldPointer(trimmedShowId);
      navigate(`/booking/${trimmedShowId}`, { replace: true });
    } catch (err) {
      if (err instanceof CheckoutApiError) {
        if (err.code === 'HOLD_EXPIRED') {
          setHold({ ...hold, status: 'EXPIRED', remainingSeconds: 0 });
          setRemainingSeconds(0);
          clearActiveHoldPointer(trimmedShowId);
          setReleaseError('This hold had already expired. Select seats again to continue.');
          return;
        }
        if (err.code === 'HOLD_ALREADY_CONFIRMED') {
          const confirmedId = err.bookingId;
          setHold({ ...hold, status: 'CONFIRMED', bookingId: confirmedId ?? hold.bookingId });
          setReleaseError('This hold has already been confirmed and cannot be released.');
          return;
        }
        if (err.code === 'CSRF_TOKEN_INVALID') {
          void auth.fetchFreshCsrfToken().catch(() => undefined);
          setReleaseError('Your security token expired and has been refreshed. Click Release hold again.');
          return;
        }
        if (err.code === 'AUTHENTICATION_REQUIRED') {
          navigate('/login', { state: { from: `/booking/${trimmedShowId}/review` } });
          return;
        }
        setReleaseError(err.message);
        return;
      }
      setReleaseError('Could not release your seat hold right now. Your hold was not cleared.');
    } finally {
      releasingRef.current = false;
      setIsReleasing(false);
    }
  };

  const handleConfirmBooking = async () => {
    if (!hold || !pointer || submittingRef.current || releasingRef.current) return;
    if (hold.status !== 'ACTIVE' || isExpired) {
      setSubmitError('This seat hold is no longer active. Please select seats again.');
      return;
    }
    if (!acknowledged) {
      setSubmitError('Please acknowledge that this is a demo checkout with no payment collected.');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);
    setReleaseError(null);

    const confirmKey = pointer.confirmIdempotencyKey || generateIdempotencyKey('confirm');
    if (!pointer.confirmIdempotencyKey) {
      const updated = { ...pointer, confirmIdempotencyKey: confirmKey };
      saveActiveHoldPointer(updated);
      setPointer(updated);
    }

    try {
      const { booking } = await checkoutClient.confirmSeatHold(
        hold.holdId,
        confirmKey,
        {
          ensureCsrfToken: auth.ensureCsrfToken,
          clearCsrfToken: auth.clearCsrfToken,
        },
        { acknowledgment: true },
      );

      clearActiveHoldPointer(trimmedShowId);
      clearBookingDraft(trimmedShowId);
      navigate(`/booking/${booking.showtimeId}/confirmation/${booking.bookingId}`, {
        replace: true,
      });
    } catch (err) {
      if (err instanceof CheckoutApiError) {
        if (err.code === 'TIMEOUT' || err.code === 'NETWORK_ERROR') {
          // Safely reconcile booking outcome after timeout / dropped response without fake success
          const recovery = await checkoutClient.recoverBookingAfterTimeout(hold.holdId);
          if (recovery.outcome === 'confirmed') {
            clearActiveHoldPointer(trimmedShowId);
            clearBookingDraft(trimmedShowId);
            navigate(`/booking/${trimmedShowId}/confirmation/${recovery.bookingId}`, {
              replace: true,
            });
            return;
          }
          if (recovery.outcome === 'expired') {
            setHold(recovery.hold);
            setRemainingSeconds(0);
            setSubmitError('Your seat hold expired before confirmation completed.');
            return;
          }
          if (recovery.outcome === 'released') {
            setHold(recovery.hold);
            setRemainingSeconds(0);
            setSubmitError('This seat hold was already released.');
            return;
          }
          if (recovery.outcome === 'active') {
            setHold(recovery.hold);
            const skew = computeClockSkewMs(recovery.hold.serverTime);
            setClockSkewMs(skew);
            setRemainingSeconds(computeRemainingSeconds(recovery.hold.expiresAt, skew));
            setSubmitError(
              'The request timed out before finishing. Your hold is still active — click Confirm demo booking to retry safely with the same key.',
            );
            return;
          }
          setSubmitError(
            'We could not verify whether confirmation succeeded because the server is unreachable. Retry when connected — the same confirmation key will prevent duplicate bookings.',
          );
          return;
        }

        if (err.code === 'HOLD_ALREADY_CONFIRMED') {
          clearActiveHoldPointer(trimmedShowId);
          clearBookingDraft(trimmedShowId);
          if (err.bookingId) {
            navigate(`/booking/${trimmedShowId}/confirmation/${err.bookingId}`, {
              replace: true,
            });
            return;
          }
          setHold({ ...hold, status: 'CONFIRMED' });
          setSubmitError('This seat hold has already been confirmed.');
          return;
        }

        if (err.code === 'HOLD_EXPIRED') {
          setHold({ ...hold, status: 'EXPIRED', remainingSeconds: 0 });
          setRemainingSeconds(0);
          setSubmitError('Your seat hold has expired. Please return to the seat map to select seats again.');
          return;
        }

        if (err.code === 'HOLD_NOT_ACTIVE') {
          setHold({ ...hold, status: 'RELEASED', remainingSeconds: 0 });
          setRemainingSeconds(0);
          setSubmitError(err.message);
          return;
        }

        if (err.code === 'CSRF_TOKEN_INVALID') {
          void auth.fetchFreshCsrfToken().catch(() => undefined);
          setSubmitError('Your security token expired and has been refreshed. Click Confirm demo booking to retry.');
          return;
        }

        if (err.code === 'AUTHENTICATION_REQUIRED') {
          navigate('/login', { state: { from: `/booking/${trimmedShowId}/review` } });
          return;
        }

        setSubmitError(err.message);
        return;
      }

      setSubmitError('Confirmation could not be completed. Please retry safely.');
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  if (auth.status === 'loading' || isLoading) {
    return (
      <div className="relative pt-4 pb-16 sm:pt-7">
        <PaperTexture variant="cream" />
        <Container className="relative z-10">
          <BookingBreadcrumbs currentLabel="Review booking" />
          <DetailPageSkeleton label="Loading your seat hold" />
        </Container>
      </div>
    );
  }

  if (auth.status !== 'signed-in' || !auth.user) {
    return (
      <div className="relative pt-4 pb-16 sm:pt-7">
        <PaperTexture variant="cream" />
        <Container className="relative z-10">
          <BookingBreadcrumbs currentLabel="Review booking" />
          <div className="max-w-xl mx-auto py-8">
            <TicketCard
              variant="arch"
              notchSize="lg"
              tone="white"
              elevated
              className="border border-[#202020]/15 text-center"
            >
              <div className="p-4 space-y-5">
                <div className="flex justify-center">
                  <Sticker tone="lavender" shape="stamp" rotation={-1.5}>
                    Sign in required
                  </Sticker>
                </div>
                <h1 className="text-[length:var(--text-3xl)] font-medium tracking-[-0.03em] text-[#202020]">
                  Sign in to review your seat hold.
                </h1>
                <p className="font-serif text-base text-[var(--text-secondary)]">
                  Seat holds and booking confirmations are linked to your FlickSeat customer account.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <Button
                    to="/login"
                    state={{ from: `/booking/${trimmedShowId}/review` }}
                    variant="yellow"
                    size="md"
                  >
                    Sign in
                  </Button>
                  <Button to={`/booking/${trimmedShowId}`} variant="outline" size="md">
                    Back to seat map
                  </Button>
                </div>
              </div>
            </TicketCard>
          </div>
        </Container>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="relative pt-4 pb-16 sm:pt-7">
        <PaperTexture variant="cream" />
        <Container className="relative z-10">
          <BookingBreadcrumbs currentLabel="Review booking" />
          <div className="max-w-xl mx-auto py-8">
            <TicketCard
              variant="arch"
              notchSize="lg"
              tone="white"
              elevated
              className="border border-[#202020]/15 text-center"
            >
              <div className="p-4 space-y-5">
                <div className="flex justify-center">
                  <Sticker tone="lavender" shape="stamp" rotation={-1.5}>
                    {loadError.code === 'NOT_FOUND' ? 'Hold not found' : 'Unable to load'}
                  </Sticker>
                </div>
                <h1 className="text-[length:var(--text-3xl)] font-medium tracking-[-0.03em] text-[#202020]">
                  {loadError.code === 'NOT_FOUND'
                    ? 'Active seat hold not found.'
                    : 'Could not verify your seat hold.'}
                </h1>
                <p className="font-serif text-base text-[var(--text-secondary)]">{loadError.message}</p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  {loadError.code !== 'NOT_FOUND' ? (
                    <Button
                      variant="yellow"
                      size="md"
                      onClick={() => void loadHold()}
                      leftIcon={<RefreshCw className="w-4 h-4" aria-hidden="true" />}
                    >
                      Retry
                    </Button>
                  ) : null}
                  <Button to={`/booking/${trimmedShowId}`} variant="outline" size="md">
                    Select seats
                  </Button>
                </div>
              </div>
            </TicketCard>
          </div>
        </Container>
      </div>
    );
  }

  if (!hold) {
    return (
      <div className="relative pt-4 pb-16 sm:pt-7">
        <PaperTexture variant="cream" />
        <Container className="relative z-10">
          <BookingBreadcrumbs currentLabel="Review booking" />
          <div className="max-w-xl mx-auto py-8">
            <TicketCard
              variant="arch"
              notchSize="lg"
              tone="white"
              elevated
              className="border border-[#202020]/15 text-center"
            >
              <div className="p-4 space-y-5">
                <div className="flex justify-center">
                  <Sticker tone="yellow" shape="stamp" rotation={-1.5}>
                    No active hold
                  </Sticker>
                </div>
                <h1 className="text-[length:var(--text-3xl)] font-medium tracking-[-0.03em] text-[#202020]">
                  Choose seats to begin checkout.
                </h1>
                <p className="font-serif text-base text-[var(--text-secondary)]">
                  No active hold was found for this screening in your session. Select seats on the chart to hold them temporarily.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <Button to={`/booking/${trimmedShowId}`} variant="yellow" size="md">
                    Select seats
                  </Button>
                  <Button to="/movies" variant="outline" size="md">
                    Browse movies
                  </Button>
                </div>
              </div>
            </TicketCard>
          </div>
        </Container>
      </div>
    );
  }

  const illustrativeDemoFee = hold.seatCount * DEMO_FEE_PER_TICKET_INR;
  const dateDisplay = dateMeta
    ? `${dateMeta.relativeLabel ? `${dateMeta.relativeLabel}, ` : ''}${dateMeta.fullLabel}`
    : hold.screeningDateIst;
  const timeLabel = formatBackendTimeLabel(hold.showtimeStartsAt);
  const canConfirm = hold.status === 'ACTIVE' && !isExpired && acknowledged && !isSubmitting && !isReleasing;

  return (
    <div className="relative pt-4 pb-24 lg:pb-16 sm:pt-7">
      <PaperTexture variant="cream" />

      <Container className="relative z-10">
        <BookingBreadcrumbs
          movieTitle={hold.movieTitle}
          movieSlug={hold.movieSlug}
          currentLabel="Review booking"
        />

        <BookingProgress currentStep="review" bookingShowId={hold.showtimeId} />

        <header className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="mb-2">
              <Sticker tone="yellow" shape="stamp" rotation={-1.2}>
                Demo Checkout
              </Sticker>
            </div>
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="text-[length:var(--text-3xl)] sm:text-[length:var(--text-4xl)] font-medium tracking-[-0.03em] leading-[1.06] text-[#202020] outline-none"
            >
              Review your seat hold.
            </h1>
            <p className="font-serif text-base text-[var(--text-secondary)] mt-1.5">
              Demo checkout. No payment collected.
            </p>
          </div>

          {hold.status === 'ACTIVE' ? (
            <div
              role="status"
              aria-live="polite"
              data-testid="hold-countdown"
              className={`inline-flex items-center gap-2 rounded-xl border-2 border-[#202020] px-4 py-2.5 text-sm font-extrabold shadow-[3px_3px_0px_#202020] self-start sm:self-auto ${
                isExpired ? 'bg-[#FFE8E6] text-[#8A1C1C]' : 'bg-[#FFF43B] text-[#202020]'
              }`}
            >
              <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {isExpired
                  ? 'Hold expired'
                  : `Hold expires in ${formatCountdown(remainingSeconds)}`}
              </span>
            </div>
          ) : (
            <span className="inline-flex items-center gap-2 rounded-xl border-2 border-[#202020] bg-[#E5DDCF] px-4 py-2 text-xs font-extrabold uppercase tracking-[0.08em] text-[#202020]">
              Status: {hold.status}
            </span>
          )}
        </header>

        {submitError || releaseError ? (
          <div
            ref={errorAlertRef}
            tabIndex={-1}
            role="alert"
            className="mb-5 flex items-start gap-3 rounded-xl border-2 border-[#202020] bg-[#FFE8E6] px-4 py-3 text-xs sm:text-sm font-semibold text-[#202020] shadow-[3px_3px_0px_#202020] outline-none"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#8A1C1C]" aria-hidden="true" />
            <div className="space-y-2">
              <p>{submitError ?? releaseError}</p>
              {hold.status === 'CONFIRMED' && hold.bookingId ? (
                <Link
                  to={`/booking/${hold.showtimeId}/confirmation/${hold.bookingId}`}
                  className="inline-flex items-center rounded-lg border-2 border-[#202020] bg-[#C5F34B] px-3 py-1 text-xs font-extrabold text-[#202020]"
                >
                  View confirmed ticket
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}

        {hold.status === 'CONFIRMED' && hold.bookingId ? (
          <div className="max-w-xl mx-auto py-4">
            <TicketCard
              variant="arch"
              notchSize="lg"
              tone="white"
              elevated
              className="border border-[#202020]/15 text-center"
            >
              <div className="p-4 space-y-4">
                <h2 className="text-2xl font-bold text-[#202020]">This hold is already confirmed.</h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  Reference: <span className="font-mono font-bold text-[#202020]">{hold.bookingId}</span>
                </p>
                <Button
                  to={`/booking/${hold.showtimeId}/confirmation/${hold.bookingId}`}
                  variant="yellow"
                  size="lg"
                >
                  View confirmed ticket
                </Button>
              </div>
            </TicketCard>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-6 lg:gap-8 items-start">
            {/* Left Details Column */}
            <div className="space-y-5">
              <TicketCard
                variant="sides"
                notchSize="md"
                tone="white"
                elevated
                className="border border-[#202020]/15"
              >
                <div className="flex flex-col sm:flex-row items-start gap-4">
                  {posterUrl ? (
                    <img
                      src={posterUrl}
                      alt={`${hold.movieTitle} poster`}
                      width={88}
                      height={118}
                      className="w-20 sm:w-[88px] aspect-[3/4] rounded-xl object-cover border border-[#202020]/15 bg-[#E5DDCF] shrink-0"
                    />
                  ) : (
                    <div className="w-20 sm:w-[88px] aspect-[3/4] rounded-xl border border-[#202020]/15 bg-[#E5DDCF] flex items-center justify-center shrink-0">
                      <Film className="w-6 h-6 text-[#202020]/50" aria-hidden="true" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-2">
                    <h2 className="text-2xl font-bold tracking-tight text-[#202020]">
                      {hold.movieTitle}
                    </h2>
                    <p className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                      {hold.format} · {hold.language}
                    </p>
                    <p className="text-sm font-semibold text-[#202020] flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
                      {hold.cinemaName} · {hold.auditoriumName}
                    </p>
                    <p className="text-sm font-medium text-[#202020] flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-4 h-4 shrink-0" aria-hidden="true" />
                        {dateDisplay}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                        {timeLabel} IST
                      </span>
                    </p>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-dashed border-[#202020]/20">
                  <p className="text-xs font-extrabold uppercase tracking-[0.08em] text-[var(--text-secondary)] mb-2.5">
                    Held Seats ({hold.seatCount})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {hold.seats.map((seat) => (
                      <span
                        key={seat.seatId}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#FFF43B] border border-[#202020] text-xs font-extrabold text-[#202020]"
                      >
                        <span>{seat.seatCode}</span>
                        <span className="font-semibold opacity-80">
                          {getCategoryLabel(toLowerCategory(seat.category))} · ₹{seat.priceInr}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              </TicketCard>

              <div className="rounded-2xl border-2 border-[#202020]/15 bg-[#FFFDF8] p-5 space-y-3">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5 text-[#202020]" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-[#202020]">
                      Demo checkout. No payment collected.
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      Confirming converts your active hold into a persistent database demo booking with immutable seat and price snapshots. No card details or UPI credentials are requested or charged.
                    </p>
                  </div>
                </div>

                <label
                  htmlFor="confirm-demo-ack"
                  className="flex items-start gap-3 rounded-xl border-2 border-[#202020]/25 bg-[#F5F1E9]/60 px-3.5 py-3 cursor-pointer"
                >
                  <span className="relative inline-flex items-center justify-center shrink-0 mt-0.5">
                    <input
                      id="confirm-demo-ack"
                      type="checkbox"
                      checked={acknowledged}
                      onChange={(e) => setAcknowledged(e.target.checked)}
                      disabled={hold.status !== 'ACTIVE' || isExpired || isSubmitting}
                      className="peer appearance-none w-4 h-4 rounded border-2 border-[#202020] bg-white checked:bg-[#FFF43B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#202020] cursor-pointer disabled:opacity-50"
                    />
                    <Check
                      className="pointer-events-none absolute w-3 h-3 text-[#202020] opacity-0 peer-checked:opacity-100"
                      strokeWidth={3}
                      aria-hidden="true"
                    />
                  </span>
                  <span className="text-xs sm:text-sm font-semibold text-[#202020]">
                    I understand this is a demo checkout with no real payment collected.
                  </span>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button
                  to={`/booking/${trimmedShowId}`}
                  variant="outline"
                  size="sm"
                  leftIcon={<ArrowLeft className="w-4 h-4" aria-hidden="true" />}
                >
                  Back to seat map
                </Button>

                {hold.status === 'ACTIVE' && !isExpired ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isReleasing || isSubmitting}
                    onClick={() => void handleReleaseHold()}
                    leftIcon={<Trash2 className="w-4 h-4" aria-hidden="true" />}
                  >
                    {isReleasing ? 'Releasing hold…' : 'Release hold'}
                  </Button>
                ) : null}

                <Button
                  variant="outline"
                  size="sm"
                  disabled={isSubmitting || isReleasing}
                  onClick={() => void loadHold(hold.holdId)}
                  leftIcon={<RefreshCw className="w-4 h-4" aria-hidden="true" />}
                >
                  Refresh hold status
                </Button>
              </div>
            </div>

            {/* Right Sticky Ticket Summary */}
            <aside aria-label="Checkout summary" className="lg:sticky lg:top-28">
              <TicketCard
                variant="sides"
                notchSize="md"
                tone="white"
                elevated
                className="border border-[#202020]/15"
                stub={
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-[var(--text-secondary)]">
                        Booking ticket subtotal
                      </span>
                      <span
                        data-testid="review-ticket-subtotal"
                        className="text-2xl font-extrabold tracking-tight text-[#202020]"
                      >
                        ₹{hold.ticketSubtotalInr}
                      </span>
                    </div>

                    {isExpired || hold.status !== 'ACTIVE' ? (
                      <Button to={`/booking/${trimmedShowId}`} variant="yellow" size="lg" fullWidth>
                        Select seats again
                      </Button>
                    ) : (
                      <Button
                        variant="yellow"
                        size="lg"
                        fullWidth
                        disabled={!canConfirm}
                        onClick={() => void handleConfirmBooking()}
                        rightIcon={<Ticket className="w-4 h-4" aria-hidden="true" />}
                      >
                        {isSubmitting ? 'Confirming booking…' : 'Confirm demo booking'}
                      </Button>
                    )}

                    <p className="text-[11px] leading-relaxed text-[var(--text-secondary)] text-center">
                      Demo checkout. No payment collected.
                    </p>
                  </div>
                }
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                        Hold Reference
                      </p>
                      <p className="text-xs font-mono font-bold text-[#202020] break-all mt-0.5">
                        {hold.holdId}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-dashed border-[#202020]/20 pt-3.5 space-y-2 text-xs sm:text-sm">
                    {categoryBreakdown.map((line) => (
                      <div key={line.category} className="flex items-center justify-between gap-2">
                        <span className="text-[var(--text-secondary)]">
                          {line.count} × {line.label} (₹{line.unitPrice})
                        </span>
                        <span className="font-semibold text-[#202020]">₹{line.subtotal}</span>
                      </div>
                    ))}

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-dashed border-[#202020]/15">
                      <span className="font-bold text-[#202020]">Persisted ticket subtotal</span>
                      <span className="font-extrabold text-[#202020]">₹{hold.ticketSubtotalInr}</span>
                    </div>

                    <div className="rounded-lg bg-[#F5F1E9] border border-[#202020]/10 px-3 py-2 text-[11px] text-[var(--text-secondary)]">
                      <div className="flex items-center justify-between gap-2">
                        <span>Illustrative convenience fee (₹{DEMO_FEE_PER_TICKET_INR}/seat)</span>
                        <span className="font-semibold">₹{illustrativeDemoFee}</span>
                      </div>
                      <p className="mt-1 font-medium text-[#202020]/80">
                        Illustrative only — not charged or saved to the booking record.
                      </p>
                    </div>
                  </div>
                </div>
              </TicketCard>
            </aside>
          </div>
        )}
      </Container>

      {/* Mobile Sticky Action Bar */}
      {hold.status === 'ACTIVE' && !isExpired ? (
        <div
          role="region"
          aria-label="Mobile checkout confirmation bar"
          className="lg:hidden sticky bottom-0 inset-x-0 z-30 mt-6 bg-[#FFFDF8] border-t-2 border-[#202020] shadow-[0_-6px_20px_rgba(32,32,32,0.12)]"
          style={{
            paddingTop: '0.75rem',
            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
            paddingLeft: 'max(1rem, env(safe-area-inset-left, 0px))',
            paddingRight: 'max(1rem, env(safe-area-inset-right, 0px))',
          }}
        >
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-secondary)] truncate">
                {formatCountdown(remainingSeconds)} left · demo
              </p>
              <p className="text-lg font-extrabold tracking-tight text-[#202020]">
                ₹{hold.ticketSubtotalInr}
              </p>
            </div>
            <Button
              variant="yellow"
              size="md"
              disabled={!canConfirm}
              onClick={() => void handleConfirmBooking()}
              className="shrink-0"
            >
              {isSubmitting ? 'Confirming…' : 'Confirm'}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
