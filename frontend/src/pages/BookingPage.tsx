import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Clock } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { BookingBreadcrumbs } from '../components/booking/BookingBreadcrumbs';
import { BookingProgress } from '../components/booking/BookingProgress';
import { BookingScreeningHeader } from '../components/booking/BookingScreeningHeader';
import {
  BookingSummary,
  MobileBookingBar,
} from '../components/booking/BookingSummary';
import { BookingUnavailableState } from '../components/booking/BookingUnavailableState';
import { SeatMap } from '../components/booking/SeatMap';
import { PaperTexture } from '../components/brand/PaperTexture';
import { DiscoveryErrorCard } from '../components/discovery/DiscoveryStatusCard';
import { DetailPageSkeleton } from '../components/discovery/DiscoverySkeletons';
import { Container } from '../components/ui/Container';
import { useAuth } from '../contexts/AuthContext';
import {
  clearPendingHoldIdempotencyKey,
  generateIdempotencyKey,
  getOrCreateHoldIdempotencyKey,
  loadActiveHoldPointer,
  saveActiveHoldPointer,
  type ActiveHoldPointer,
} from '../data/activeHoldStorage';
import {
  isLegacySampleAlias,
  reconcileSeatSelectionWithMap,
  resolveSeatMapBookingEligibility,
} from '../data/bookingBackendBridge';
import {
  clearBookingDraft,
  loadBookingDraft,
  saveBookingDraft,
  type DraftSeatPriceChange,
} from '../data/bookingDraft';
import {
  calculateBookingTotals,
  getSortedSelectedSeats,
  MAX_BOOKING_SEATS,
  toggleSeatSelection,
  type Seat,
} from '../data/seats';
import { useDiscoveryQuery } from '../hooks/useDiscovery';
import { CheckoutApiError, checkoutClient } from '../lib/checkoutClient';
import { formatIstDateOption } from '../lib/discoveryAdapters';
import { discoveryClient, isAbortError } from '../lib/discoveryClient';
import { usePageTitle } from '../lib/usePageTitle';
import { DiscoveryApiError, type ShowtimeSeatMap } from '../types/discovery';

export function BookingPage() {
  const { showId } = useParams();
  const navigate = useNavigate();
  const auth = useAuth();

  const trimmedShowId = showId?.trim() ?? '';
  const isLegacy = isLegacySampleAlias(trimmedShowId);

  const {
    data: seatMap,
    isLoading,
    isRefreshing,
    error,
    retry,
    setData: setSeatMap,
  } = useDiscoveryQuery<ShowtimeSeatMap>(
    (signal) => discoveryClient.getShowtimeSeats(trimmedShowId, signal),
    [trimmedShowId],
    {
      enabled: trimmedShowId.length > 0 && !isLegacy,
      resetKey: trimmedShowId,
    },
  );

  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Select up to 6 available seats on the live chart.',
  );
  const [limitWarning, setLimitWarning] = useState(false);
  const [conflictNotice, setConflictNotice] = useState<string | null>(null);
  const [pendingPriceChanges, setPendingPriceChanges] = useState<DraftSeatPriceChange[]>([]);
  const [priceChangeAck, setPriceChangeAck] = useState(false);
  const [revalidationError, setRevalidationError] = useState<DiscoveryApiError | null>(null);
  const [holdError, setHoldError] = useState<string | null>(null);
  const [activeHoldPointer, setActiveHoldPointer] = useState<ActiveHoldPointer | null>(null);
  const [isCheckingContinue, setIsCheckingContinue] = useState(false);

  const continueLockRef = useRef(false);
  const hydratedShowtimeRef = useRef<string | null>(null);
  const knownSeatPricesRef = useRef<Record<string, number>>({});
  const activeSeatIdsRef = useRef<string[]>([]);
  const continueAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    activeSeatIdsRef.current = selectedSeatIds;
  }, [selectedSeatIds]);

  useEffect(() => {
    return () => {
      continueAbortRef.current?.abort();
    };
  }, []);

  // Reset local reconciliation state whenever the route showId changes
  useEffect(() => {
    hydratedShowtimeRef.current = null;
    knownSeatPricesRef.current = {};
    activeSeatIdsRef.current = [];
    setSelectedSeatIds([]);
    setConflictNotice(null);
    setPendingPriceChanges([]);
    setPriceChangeAck(false);
    setRevalidationError(null);
    setHoldError(null);
    setActiveHoldPointer(trimmedShowId ? loadActiveHoldPointer(trimmedShowId) : null);
    setLimitWarning(false);
    setStatusMessage('Select up to 6 available seats on the live chart.');
  }, [trimmedShowId]);

  const eligibility = useMemo(() => {
    if (trimmedShowId.length === 0) {
      return { eligible: false as const, reason: 'not-found' as const, showId };
    }
    if (isLegacy) {
      return { eligible: false as const, reason: 'legacy-alias' as const, showId: trimmedShowId };
    }
    const effectiveError = revalidationError ?? error;
    if (effectiveError?.code === 'NOT_FOUND') {
      return {
        eligible: false as const,
        reason: 'not-found' as const,
        showId: trimmedShowId,
        detailMessage: effectiveError.message,
      };
    }
    if (effectiveError?.code === 'CONFLICT') {
      return {
        eligible: false as const,
        reason: 'missing-inventory' as const,
        showId: trimmedShowId,
        detailMessage: effectiveError.message,
      };
    }
    if (!seatMap) {
      return null;
    }
    return resolveSeatMapBookingEligibility(seatMap);
  }, [trimmedShowId, isLegacy, showId, error, revalidationError, seatMap]);

  const canonicalShowtimeId = eligibility?.eligible ? eligibility.showtime.id : null;
  const layout = eligibility?.eligible ? eligibility.layout : null;

  const dateMeta = useMemo(() => {
    if (!eligibility?.eligible) return undefined;
    return formatIstDateOption(eligibility.showtime.dateKey);
  }, [eligibility]);

  // Synchronize draft loading on initial entry AND live selection reconciliation on refresh
  useEffect(() => {
    setLimitWarning(false);

    if (!canonicalShowtimeId || !layout || !seatMap) {
      return;
    }

    if (hydratedShowtimeRef.current !== canonicalShowtimeId) {
      hydratedShowtimeRef.current = canonicalShowtimeId;
      const loaded = loadBookingDraft(canonicalShowtimeId, layout);
      setSelectedSeatIds(loaded.seatIds);
      activeSeatIdsRef.current = loaded.seatIds;
      knownSeatPricesRef.current = { ...loaded.seatPrices };

      if (loaded.hadCorruptedDraft) {
        setConflictNotice(
          'Your saved seat draft could not be verified and was cleared. Please select your seats again.',
        );
        setStatusMessage(
          'Saved draft could not be verified and was cleared. Select up to 6 seats.',
        );
      } else if (loaded.hadLegacyDraft && loaded.droppedSeatLabels.length > 0) {
        const msg = `Older simulated seat draft (${loaded.droppedSeatLabels.join(', ')}) was cleared because Booking now uses live database seat identifiers.`;
        setConflictNotice(msg);
        setStatusMessage(msg);
      } else if (loaded.droppedSeatLabels.length > 0) {
        const msg = `Previously drafted seat(s) (${loaded.droppedSeatLabels.join(', ')}) became unavailable in live inventory and were removed.`;
        setConflictNotice(msg);
        setStatusMessage(msg);
      } else if (loaded.priceChanges.length > 0) {
        setPendingPriceChanges(loaded.priceChanges);
        setPriceChangeAck(false);
        const list = loaded.priceChanges
          .map((p) => `${p.seatLabel} (₹${p.previousPriceInr} → ₹${p.currentPriceInr})`)
          .join(', ');
        setStatusMessage(`Database pricing changed for ${list}. Review before continuing.`);
      } else if (loaded.seatIds.length > 0) {
        const labels = loaded.seatIds
          .map((id) => layout.seatById[id]?.label ?? id)
          .join(', ');
        setConflictNotice(null);
        setPendingPriceChanges([]);
        setStatusMessage(
          `Restored ${loaded.seatIds.length} saved ${loaded.seatIds.length === 1 ? 'seat' : 'seats'} (${labels}).`,
        );
      } else {
        setConflictNotice(null);
        setPendingPriceChanges([]);
        setStatusMessage('Select up to 6 available seats on the live chart.');
      }
      return;
    }

    // Subsequent refreshes on the same screening: reconcile existing user selection
    const currentIds = activeSeatIdsRef.current;
    if (currentIds.length === 0) {
      return;
    }

    const reconciled = reconcileSeatSelectionWithMap(
      currentIds,
      knownSeatPricesRef.current,
      seatMap,
    );

    if (reconciled.status === 'seats-unavailable') {
      setSelectedSeatIds(reconciled.remainingSeatIds);
      activeSeatIdsRef.current = reconciled.remainingSeatIds;
      const updatedBaseline: Record<string, number> = {};
      for (const seat of reconciled.remainingSeats) {
        updatedBaseline[seat.id] = seat.priceInr;
      }
      knownSeatPricesRef.current = updatedBaseline;
      if (reconciled.remainingSeatIds.length > 0) {
        saveBookingDraft(canonicalShowtimeId, reconciled.remainingSeatIds, layout);
      } else {
        clearBookingDraft(canonicalShowtimeId);
      }
      setConflictNotice(reconciled.message);
      setPendingPriceChanges(reconciled.priceChanges);
      setPriceChangeAck(false);
      setLimitWarning(true);
      setStatusMessage(reconciled.message);
    } else if (reconciled.status === 'price-changed') {
      setPendingPriceChanges(reconciled.priceChanges);
      setPriceChangeAck(false);
      setLimitWarning(true);
      setStatusMessage(reconciled.message);
    }
  }, [canonicalShowtimeId, layout, seatMap]);

  // Clear invalid drafts if a known screening becomes non-bookable
  useEffect(() => {
    if (eligibility && !eligibility.eligible && eligibility.showtime?.id) {
      clearBookingDraft(eligibility.showtime.id);
    }
  }, [eligibility]);

  const effectiveFatalError = revalidationError ?? error;
  const hasFatalFetchError = Boolean(
    effectiveFatalError &&
      effectiveFatalError.code !== 'NOT_FOUND' &&
      effectiveFatalError.code !== 'CONFLICT',
  );

  usePageTitle(
    eligibility?.eligible
      ? `${eligibility.movie.title} — Select Seats`
      : eligibility?.movie
        ? `${eligibility.movie.title} — Unavailable`
        : effectiveFatalError && effectiveFatalError.code !== 'NOT_FOUND'
          ? 'Booking Unavailable'
          : isLoading
            ? 'Loading Screening…'
            : 'Screening Not Found',
  );

  const selectedSeats = useMemo(() => {
    if (!layout) return [];
    return getSortedSelectedSeats(selectedSeatIds, layout);
  }, [selectedSeatIds, layout]);

  const totals = useMemo(() => calculateBookingTotals(selectedSeats), [selectedSeats]);

  const persistSelection = (nextIds: string[]) => {
    if (!canonicalShowtimeId || !layout) return;
    saveBookingDraft(canonicalShowtimeId, nextIds, layout);
  };

  const handleToggleSeat = (seat: Seat) => {
    if (!layout) return;
    const result = toggleSeatSelection(selectedSeatIds, seat, layout);

    if (result.reason === 'unavailable') {
      setLimitWarning(false);
      setStatusMessage(`Seat ${seat.label} is unavailable for this screening.`);
      return;
    }

    if (result.reason === 'limit-reached') {
      setLimitWarning(true);
      setStatusMessage(
        `Maximum ${MAX_BOOKING_SEATS} seats allowed per booking. Deselect a seat before choosing ${seat.label}.`,
      );
      return;
    }

    setLimitWarning(false);
    setConflictNotice(null);
    setSelectedSeatIds(result.nextIds);
    activeSeatIdsRef.current = result.nextIds;

    if (result.reason === 'selected') {
      knownSeatPricesRef.current[seat.id] = seat.priceInr;
      setStatusMessage(
        `Added seat ${seat.label} (${result.nextIds.length}/${MAX_BOOKING_SEATS} selected).`,
      );
    } else {
      delete knownSeatPricesRef.current[seat.id];
      const nextChanges = pendingPriceChanges.filter((p) => p.seatId !== seat.id);
      setPendingPriceChanges(nextChanges);
      if (nextChanges.length === 0) setPriceChangeAck(false);
      setStatusMessage(
        result.nextIds.length === 0
          ? 'All seats cleared. Select up to 6 available seats on the live chart.'
          : `Removed seat ${seat.label} (${result.nextIds.length}/${MAX_BOOKING_SEATS} selected).`,
      );
    }

    persistSelection(result.nextIds);
  };

  const handleRemoveSeat = (seatId: string) => {
    if (!layout) return;
    const seat = layout.seatById[seatId];
    if (!seat) return;
    const nextIds = selectedSeatIds.filter((id) => id !== seatId);
    delete knownSeatPricesRef.current[seatId];
    const nextChanges = pendingPriceChanges.filter((p) => p.seatId !== seatId);
    setPendingPriceChanges(nextChanges);
    if (nextChanges.length === 0) setPriceChangeAck(false);

    setLimitWarning(false);
    setConflictNotice(null);
    setSelectedSeatIds(nextIds);
    activeSeatIdsRef.current = nextIds;
    persistSelection(nextIds);
    setStatusMessage(
      nextIds.length === 0
        ? 'All seats cleared. Select up to 6 available seats on the live chart.'
        : `Removed seat ${seat.label} (${nextIds.length}/${MAX_BOOKING_SEATS} selected).`,
    );
  };

  const handleClearSelection = () => {
    if (!canonicalShowtimeId) return;
    setLimitWarning(false);
    setConflictNotice(null);
    setPendingPriceChanges([]);
    setPriceChangeAck(false);
    knownSeatPricesRef.current = {};
    setSelectedSeatIds([]);
    activeSeatIdsRef.current = [];
    clearBookingDraft(canonicalShowtimeId);
    setStatusMessage('Selection cleared. Select up to 6 available seats on the live chart.');
  };

  const handleRefreshSeats = () => {
    setRevalidationError(null);
    retry();
  };

  const handleContinue = async () => {
    if (!eligibility?.eligible || !layout || continueLockRef.current) return;
    if (pendingPriceChanges.length > 0 && !priceChangeAck) {
      setLimitWarning(true);
      setStatusMessage(
        'Acknowledge the updated database seat price before continuing to booking review.',
      );
      return;
    }

    continueLockRef.current = true;
    setIsCheckingContinue(true);
    setRevalidationError(null);

    continueAbortRef.current?.abort();
    const controller = new AbortController();
    continueAbortRef.current = controller;

    try {
      const freshSeatMap = await discoveryClient.getShowtimeSeats(
        eligibility.showtime.id,
        controller.signal,
      );

      // Update baseline when user already explicitly acknowledged earlier price updates
      const baselinePrices = { ...knownSeatPricesRef.current };
      if (pendingPriceChanges.length > 0 && priceChangeAck) {
        for (const change of pendingPriceChanges) {
          baselinePrices[change.seatId] = change.currentPriceInr;
        }
      }

      // Sync chart immediately with authoritative server state
      setSeatMap(freshSeatMap);

      const reconciled = reconcileSeatSelectionWithMap(
        selectedSeatIds,
        baselinePrices,
        freshSeatMap,
      );

      if (reconciled.status === 'ineligible') {
        clearBookingDraft(eligibility.showtime.id);
        setSelectedSeatIds([]);
        activeSeatIdsRef.current = [];
        return;
      }

      if (reconciled.status === 'empty' || reconciled.status === 'too-many-seats') {
        setLimitWarning(true);
        setStatusMessage(reconciled.message);
        return;
      }

      if (reconciled.status === 'seats-unavailable') {
        setSelectedSeatIds(reconciled.remainingSeatIds);
        activeSeatIdsRef.current = reconciled.remainingSeatIds;
        const nextBaseline: Record<string, number> = {};
        for (const seat of reconciled.remainingSeats) {
          nextBaseline[seat.id] = seat.priceInr;
        }
        knownSeatPricesRef.current = nextBaseline;
        if (reconciled.remainingSeatIds.length > 0) {
          saveBookingDraft(freshSeatMap.showtimeId, reconciled.remainingSeatIds, reconciled.layout);
        } else {
          clearBookingDraft(freshSeatMap.showtimeId);
        }
        setConflictNotice(reconciled.message);
        setPendingPriceChanges(reconciled.priceChanges);
        setPriceChangeAck(false);
        setLimitWarning(true);
        setStatusMessage(reconciled.message);
        return;
      }

      if (reconciled.status === 'price-changed') {
        setPendingPriceChanges(reconciled.priceChanges);
        setPriceChangeAck(false);
        setLimitWarning(true);
        setStatusMessage(reconciled.message);
        return;
      }

      const normalizedIds = reconciled.selectedSeats.map((s) => s.id);
      const updatedBaseline: Record<string, number> = {};
      for (const s of reconciled.selectedSeats) {
        updatedBaseline[s.id] = s.priceInr;
      }
      knownSeatPricesRef.current = updatedBaseline;
      setPendingPriceChanges([]);
      setPriceChangeAck(false);
      setConflictNotice(null);
      setSelectedSeatIds(normalizedIds);
      activeSeatIdsRef.current = normalizedIds;

      const persisted = saveBookingDraft(
        reconciled.eligibility.showtime.id,
        normalizedIds,
        reconciled.layout,
      );
      if (!persisted) {
        setLimitWarning(true);
        setStatusMessage(
          'Unable to save your draft in session storage. Check browser storage settings and try again.',
        );
        return;
      }

      const targetShowId = reconciled.eligibility.showtime.id;
      setHoldError(null);

      // Guests must sign in before acquiring a real backend seat hold.
      // Selected seats are already preserved in sessionStorage and restored on redirect back.
      if (auth.status !== 'signed-in' || !auth.user) {
        navigate('/login', {
          state: { from: `/booking/${targetShowId}` },
        });
        return;
      }

      if (auth.user.role !== 'CUSTOMER') {
        setHoldError('A customer account is required to place seat holds. Please sign in with a customer account.');
        return;
      }

      const holdKey = getOrCreateHoldIdempotencyKey(targetShowId, normalizedIds);
      const { hold } = await checkoutClient.createSeatHold(
        targetShowId,
        normalizedIds,
        holdKey,
        {
          ensureCsrfToken: auth.ensureCsrfToken,
          clearCsrfToken: auth.clearCsrfToken,
        },
        controller.signal,
      );

      clearPendingHoldIdempotencyKey(targetShowId);
      const savedPointer = {
        showtimeId: targetShowId,
        holdId: hold.holdId,
        holdIdempotencyKey: holdKey,
        confirmIdempotencyKey: generateIdempotencyKey('confirm'),
        seatIds: hold.seats.map((s) => s.seatId),
      };
      saveActiveHoldPointer(savedPointer);
      setActiveHoldPointer({
        ...savedPointer,
        version: 1,
        updatedAt: new Date().toISOString(),
      });

      setLimitWarning(false);
      navigate(`/booking/${targetShowId}/review`);
    } catch (err) {
      if (isAbortError(err)) return;

      if (err instanceof CheckoutApiError) {
        const targetShowId = eligibility.showtime.id;
        if (err.code === 'AUTHENTICATION_REQUIRED') {
          navigate('/login', {
            state: { from: `/booking/${targetShowId}` },
          });
          return;
        }
        if (err.code === 'ACTIVE_HOLD_EXISTS' && err.existingHold) {
          const existingPointer = {
            showtimeId: targetShowId,
            holdId: err.existingHold.holdId,
            holdIdempotencyKey: '',
            confirmIdempotencyKey: generateIdempotencyKey('confirm'),
            seatIds: activeSeatIdsRef.current,
          };
          saveActiveHoldPointer(existingPointer);
          setActiveHoldPointer({
            ...existingPointer,
            version: 1,
            updatedAt: new Date().toISOString(),
          });
          setHoldError(
            'You already have an active seat hold for this screening. Resume review to confirm or release it.',
          );
          return;
        }
        if (err.code === 'SEAT_UNAVAILABLE') {
          const conflictIds = new Set((err.conflictingSeats ?? []).map((s) => s.seatId));
          const conflictLabels = (err.conflictingSeats ?? []).map((s) => s.seatCode);
          if (conflictIds.size > 0 && layout) {
            const remaining = activeSeatIdsRef.current.filter((id) => !conflictIds.has(id));
            setSelectedSeatIds(remaining);
            activeSeatIdsRef.current = remaining;
            if (remaining.length > 0) {
              saveBookingDraft(targetShowId, remaining, layout);
            } else {
              clearBookingDraft(targetShowId);
            }
          }
          clearPendingHoldIdempotencyKey(targetShowId);
          setConflictNotice(
            conflictLabels.length > 0
              ? `These seats are no longer available: ${conflictLabels.join(', ')}. Live seat map refreshed.`
              : err.message,
          );
          retry();
          return;
        }
        if (err.code === 'CSRF_TOKEN_INVALID') {
          void auth.fetchFreshCsrfToken().catch(() => undefined);
          setHoldError('Your security token expired and has been refreshed. Click again to hold your seats.');
          return;
        }
        if (err.code === 'SCREENING_NOT_BOOKABLE') {
          clearBookingDraft(targetShowId);
          retry();
          setHoldError(err.message);
          return;
        }
        setHoldError(err.message);
        return;
      }

      const apiErr =
        err instanceof DiscoveryApiError
          ? err
          : new DiscoveryApiError(
              'NETWORK_ERROR',
              'Could not verify live seat inventory with the server. Check your connection and retry.',
              0,
            );
      // Do not keep stale inventory interactive after a failed revalidation
      setRevalidationError(apiErr);
      setSeatMap(null);
    } finally {
      continueLockRef.current = false;
      setIsCheckingContinue(false);
    }
  };

  const priceAckRequired = pendingPriceChanges.length > 0 && !priceChangeAck;
  const isGuest = auth.status !== 'signed-in' || !auth.user;
  const desktopCtaLabel = isGuest
    ? `Sign in to hold (${selectedSeats.length})`
    : `Hold seats (${selectedSeats.length})`;
  const mobileCtaLabel = isGuest ? 'Sign in' : 'Hold seats';

  return (
    <div className="relative pt-4 pb-8 lg:pb-16 sm:pt-7">
      <PaperTexture variant="cream" />

      <Container className="relative z-10">
        <BookingBreadcrumbs
          movieTitle={eligibility?.movie?.title}
          movieSlug={eligibility?.movie?.slug}
        />

        {hasFatalFetchError && effectiveFatalError ? (
          <DiscoveryErrorCard
            error={effectiveFatalError}
            contextLabel="Seat Inventory API"
            onRetry={handleRefreshSeats}
            secondaryAction={{ label: 'Browse movies', to: '/movies' }}
          />
        ) : eligibility && !eligibility.eligible ? (
          <BookingUnavailableState
            reason={eligibility.reason}
            showId={eligibility.showId}
            detailMessage={eligibility.detailMessage}
            movie={eligibility.movie}
            cinema={eligibility.cinema}
            showtime={eligibility.showtime}
            onRetry={handleRefreshSeats}
          />
        ) : isLoading || !eligibility || !layout ? (
          <DetailPageSkeleton label="Loading database seat inventory" />
        ) : (
          <>
            <BookingProgress currentStep="seats" bookingShowId={eligibility.showtime.id} />

            <BookingScreeningHeader
              movie={eligibility.movie}
              cinema={eligibility.cinema}
              showtime={eligibility.showtime}
              dateMeta={dateMeta}
              auditoriumName={layout.auditoriumName}
              availableSeats={layout.availableSeats}
              totalSeats={layout.totalSeats}
            />

            {activeHoldPointer && auth.status === 'signed-in' ? (
              <div
                role="status"
                className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border-2 border-[#202020] bg-[#EFEAFF] px-4 py-3 text-xs sm:text-sm font-semibold text-[#202020] shadow-[3px_3px_0px_#202020]"
              >
                <span className="inline-flex items-center gap-2">
                  <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  You have an existing seat hold for this screening.
                </span>
                <Link
                  to={`/booking/${eligibility.showtime.id}/review`}
                  className="inline-flex items-center justify-center rounded-lg border-2 border-[#202020] bg-[#FFF43B] px-3 py-1.5 text-xs font-extrabold text-[#202020] hover:bg-[#f6ea2b] transition-colors whitespace-nowrap"
                >
                  Resume review
                </Link>
              </div>
            ) : null}

            {holdError ? (
              <div
                role="alert"
                className="scroll-mt-28 mb-5 flex items-start gap-3 rounded-xl border-2 border-[#202020] bg-[#FFE8E6] px-4 py-3 text-xs sm:text-sm font-semibold text-[#202020] shadow-[3px_3px_0px_#202020]"
              >
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#8A1C1C]" aria-hidden="true" />
                <p>{holdError}</p>
              </div>
            ) : null}

            {conflictNotice ? (
              <div
                role="alert"
                className="scroll-mt-28 mb-5 flex items-start gap-3 rounded-xl border-2 border-[#202020] bg-[#FFF43B] px-4 py-3 text-xs sm:text-sm font-semibold text-[#202020] shadow-[3px_3px_0px_#202020]"
              >
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <p>{conflictNotice}</p>
              </div>
            ) : null}

            {pendingPriceChanges.length > 0 ? (
              <div
                role="alert"
                className="mb-5 rounded-xl border-2 border-[#202020] bg-[#EFEAFF] px-4 py-3.5 text-xs sm:text-sm text-[#202020] shadow-[3px_3px_0px_#202020] space-y-2.5"
              >
                <div className="flex items-start gap-2.5 font-semibold">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-bold">Seat pricing updated in FlickSeat database</p>
                    <p className="mt-0.5 font-medium">
                      Updated seats:{' '}
                      {pendingPriceChanges
                        .map((p) => `${p.seatLabel} (₹${p.previousPriceInr} → ₹${p.currentPriceInr})`)
                        .join(', ')}
                      . Revised ticket subtotal: <strong>₹{totals.ticketSubtotalInr}</strong>.
                    </p>
                  </div>
                </div>

                <label
                  htmlFor="booking-price-change-ack"
                  className="inline-flex items-center gap-2.5 rounded-lg border border-[#202020]/30 bg-white px-3 py-2 cursor-pointer"
                >
                  <span className="relative inline-flex items-center justify-center shrink-0">
                    <input
                      id="booking-price-change-ack"
                      type="checkbox"
                      checked={priceChangeAck}
                      onChange={(e) => setPriceChangeAck(e.target.checked)}
                      className="peer appearance-none w-4 h-4 rounded border-2 border-[#202020] bg-white checked:bg-[#FFF43B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#202020] cursor-pointer"
                    />
                    <Check
                      className="pointer-events-none absolute w-3 h-3 text-[#202020] opacity-0 peer-checked:opacity-100"
                      strokeWidth={3}
                      aria-hidden="true"
                    />
                  </span>
                  <span className="text-xs font-bold text-[#202020]">
                    I acknowledge the updated ticket subtotal (₹{totals.ticketSubtotalInr})
                  </span>
                </label>
              </div>
            ) : null}

            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-6 lg:gap-8 items-start">
              <SeatMap
                layout={layout}
                selectedSeatIds={selectedSeatIds}
                statusMessage={statusMessage}
                limitWarning={limitWarning}
                isRefreshing={isRefreshing}
                onRefreshSeats={handleRefreshSeats}
                onToggleSeat={handleToggleSeat}
                onClearSelection={handleClearSelection}
              />

              <BookingSummary
                movie={eligibility.movie}
                cinema={eligibility.cinema}
                showtime={eligibility.showtime}
                dateMeta={dateMeta}
                auditoriumName={layout.auditoriumName}
                selectedSeats={selectedSeats}
                totals={totals}
                isCheckingContinue={isCheckingContinue}
                disableContinue={priceAckRequired}
                ctaLabel={selectedSeats.length > 0 ? desktopCtaLabel : undefined}
                pendingLabel={isGuest ? 'Redirecting…' : 'Holding seats…'}
                onRemoveSeat={handleRemoveSeat}
                onClearSelection={handleClearSelection}
                onContinue={() => void handleContinue()}
              />
            </div>
          </>
        )}
      </Container>

      {!hasFatalFetchError && eligibility?.eligible && layout ? (
        <MobileBookingBar
          selectedSeats={selectedSeats}
          totals={totals}
          isCheckingContinue={isCheckingContinue}
          disableContinue={priceAckRequired}
          ctaLabel={selectedSeats.length > 0 ? mobileCtaLabel : undefined}
          pendingLabel={isGuest ? 'Redirecting…' : 'Holding…'}
          onContinue={() => void handleContinue()}
        />
      ) : null}
    </div>
  );
}
