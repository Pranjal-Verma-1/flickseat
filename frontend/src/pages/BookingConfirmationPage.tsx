import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Clock,
  Film,
  MapPin,
  Printer,
  RefreshCw,
  Ticket,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { BookingBreadcrumbs } from '../components/booking/BookingBreadcrumbs';
import { BookingProgress } from '../components/booking/BookingProgress';
import { PaperTexture } from '../components/brand/PaperTexture';
import { DetailPageSkeleton } from '../components/discovery/DiscoverySkeletons';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { Sticker } from '../components/ui/Sticker';
import { TicketCard } from '../components/ui/TicketCard';
import { useAuth } from '../contexts/AuthContext';
import { getDemoBookingById } from '../data/demoBookings';
import { getCategoryLabel, type SeatCategory } from '../data/seats';
import {
  CheckoutApiError,
  checkoutClient,
  isPersistentBookingId,
  type PersistentBookingDto,
  type SeatCategoryUpper,
} from '../lib/checkoutClient';
import { formatIstDateOption } from '../lib/discoveryAdapters';
import { discoveryClient, isAbortError } from '../lib/discoveryClient';
import { usePageTitle } from '../lib/usePageTitle';

function toLowerCategory(cat: SeatCategoryUpper): SeatCategory {
  if (cat === 'ROYAL') return 'royal';
  if (cat === 'PREMIUM') return 'premium';
  return 'classic';
}

function formatIstTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function DecorativeTicketBarcode({ seed }: { seed: string }) {
  // Deterministic decorative vertical bars (strictly non-scannable paper stub detail)
  const bars = Array.from({ length: 24 }, (_, idx) => {
    const code = seed.charCodeAt(idx % seed.length) + idx * 7;
    const width = (code % 3) + 1.5;
    return { idx, width, gap: (code % 2) + 1.5 };
  });

  return (
    <div
      aria-hidden="true"
      className="flex items-center justify-center gap-[2.5px] h-10 px-3 py-1.5 bg-[#F5F1E9] border border-[#202020]/15 rounded-lg"
    >
      {bars.map((bar) => (
        <span
          key={bar.idx}
          className="inline-block h-full bg-[#202020] rounded-[1px]"
          style={{ width: `${bar.width}px` }}
        />
      ))}
    </div>
  );
}

interface NormalizedTicketView {
  source: 'persistent' | 'legacy';
  bookingId: string;
  showtimeId: string;
  movieSlug: string;
  movieTitle: string;
  posterUrl: string;
  cinemaName: string;
  auditorium: string;
  dateKey: string;
  timeLabel: string;
  format: string;
  language: string;
  seats: Array<{ id: string; label: string; category: SeatCategory; priceInr: number }>;
  ticketSubtotalInr: number;
  legacyDemoFeeInr: number | null;
  confirmedAt: string;
}

export function BookingConfirmationPage() {
  const { showId, bookingId } = useParams();
  const auth = useAuth();
  const headingRef = useRef<HTMLHeadingElement>(null);

  const trimmedShowId = showId?.trim() ?? '';
  const trimmedBookingId = bookingId?.trim() ?? '';
  const isPersistent = isPersistentBookingId(trimmedBookingId);

  const [persistentBooking, setPersistentBooking] = useState<PersistentBookingDto | null>(null);
  const [posterUrl, setPosterUrl] = useState<string>('');
  const [isLoadingPersistent, setIsLoadingPersistent] = useState(isPersistent);
  const [persistentError, setPersistentError] = useState<CheckoutApiError | null>(null);
  const [reloadCounter, setReloadCounter] = useState(0);

  // Fetch persistent backend booking for owning customer
  useEffect(() => {
    if (!isPersistent || !trimmedBookingId) {
      setIsLoadingPersistent(false);
      return;
    }
    if (auth.status === 'loading') return;
    if (auth.status !== 'signed-in' || !auth.user) {
      setIsLoadingPersistent(false);
      return;
    }

    const controller = new AbortController();
    setIsLoadingPersistent(true);
    setPersistentError(null);

    checkoutClient
      .getBooking(trimmedBookingId, controller.signal)
      .then((booking) => {
        if (controller.signal.aborted) return;
        setPersistentBooking(booking);
        discoveryClient
          .getMovieBySlug(booking.movieSlug, controller.signal)
          .then((movie) => {
            if (!controller.signal.aborted && movie.posterUrl) {
              setPosterUrl(movie.posterUrl);
            }
          })
          .catch(() => undefined);
      })
      .catch((err) => {
        if (isAbortError(err)) return;
        setPersistentBooking(null);
        setPersistentError(
          err instanceof CheckoutApiError
            ? err
            : new CheckoutApiError(
                'NETWORK_ERROR',
                'Unable to reach the FlickSeat server to load your booking.',
                0,
              ),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingPersistent(false);
        }
      });

    return () => controller.abort();
  }, [isPersistent, trimmedBookingId, auth.status, auth.user, reloadCounter]);

  const legacyLookup = useMemo(() => {
    if (isPersistent) return null;
    if (!trimmedShowId || !trimmedBookingId) {
      return { found: false as const, reason: 'not-found' as const };
    }
    const { booking, storageAvailable } = getDemoBookingById(trimmedBookingId);
    if (!storageAvailable) {
      return { found: false as const, reason: 'storage-unavailable' as const };
    }
    if (!booking) {
      return { found: false as const, reason: 'not-found' as const };
    }
    if (booking.showtimeId !== trimmedShowId) {
      return { found: false as const, reason: 'showtime-mismatch' as const };
    }
    return { found: true as const, booking };
  }, [isPersistent, trimmedShowId, trimmedBookingId]);

  const ticket: NormalizedTicketView | null = useMemo(() => {
    if (isPersistent) {
      if (!persistentBooking || persistentBooking.showtimeId !== trimmedShowId) return null;
      return {
        source: 'persistent',
        bookingId: persistentBooking.bookingId,
        showtimeId: persistentBooking.showtimeId,
        movieSlug: persistentBooking.movieSlug,
        movieTitle: persistentBooking.movieTitle,
        posterUrl,
        cinemaName: persistentBooking.cinemaName,
        auditorium: persistentBooking.auditoriumName,
        dateKey: persistentBooking.screeningDateIst,
        timeLabel: formatIstTime(persistentBooking.showtimeStartsAt),
        format: persistentBooking.format.replace('FORMAT_', ''),
        language: persistentBooking.language,
        seats: persistentBooking.seats.map((s) => ({
          id: s.seatId,
          label: s.seatCode,
          category: toLowerCategory(s.category),
          priceInr: s.priceInr,
        })),
        ticketSubtotalInr: persistentBooking.ticketSubtotalInr,
        legacyDemoFeeInr: null,
        confirmedAt: persistentBooking.confirmedAt,
      };
    }

    if (legacyLookup?.found) {
      const b = legacyLookup.booking;
      return {
        source: 'legacy',
        bookingId: b.bookingId,
        showtimeId: b.showtimeId,
        movieSlug: b.movieSlug,
        movieTitle: b.movieTitle,
        posterUrl: b.posterUrl,
        cinemaName: b.cinemaName,
        auditorium: b.auditorium,
        dateKey: b.dateKey,
        timeLabel: b.timeLabel,
        format: b.format,
        language: b.language,
        seats: b.seats.map((s) => ({
          id: s.id,
          label: s.label,
          category: s.category,
          priceInr: s.priceInr,
        })),
        ticketSubtotalInr: b.ticketSubtotalInr,
        legacyDemoFeeInr: b.demoFeeInr,
        confirmedAt: b.createdAt,
      };
    }

    return null;
  }, [isPersistent, persistentBooking, trimmedShowId, posterUrl, legacyLookup]);

  useEffect(() => {
    headingRef.current?.focus();
  }, [bookingId]);

  usePageTitle(
    ticket ? `Confirmed (${ticket.bookingId}) — ${ticket.movieTitle}` : 'Confirmation Lookup',
  );

  // Persistent loading state
  if (isPersistent && (auth.status === 'loading' || isLoadingPersistent)) {
    return (
      <div className="relative pt-4 pb-16 sm:pt-7">
        <PaperTexture variant="cream" />
        <Container className="relative z-10">
          <BookingBreadcrumbs currentLabel="Confirmation" />
          <DetailPageSkeleton label="Loading your confirmed booking" />
        </Container>
      </div>
    );
  }

  // Persistent requires sign-in to prevent leaking booking details
  if (isPersistent && (auth.status !== 'signed-in' || !auth.user)) {
    return (
      <div className="relative pt-4 pb-16 sm:pt-7">
        <PaperTexture variant="cream" />
        <Container className="relative z-10">
          <BookingBreadcrumbs currentLabel="Confirmation" />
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
                <h1
                  ref={headingRef}
                  tabIndex={-1}
                  className="text-[length:var(--text-3xl)] font-medium tracking-[-0.03em] text-[#202020] outline-none"
                >
                  Sign in to view this booking.
                </h1>
                <p className="font-serif text-base text-[var(--text-secondary)]">
                  Confirmed bookings are private and accessible only to the owning FlickSeat customer account.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <Button
                    to="/login"
                    state={{ from: `/booking/${trimmedShowId}/confirmation/${trimmedBookingId}` }}
                    variant="yellow"
                    size="md"
                  >
                    Sign in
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

  if (!ticket) {
    const isMismatch =
      (isPersistent && persistentBooking !== null && persistentBooking.showtimeId !== trimmedShowId) ||
      (!isPersistent && legacyLookup?.reason === 'showtime-mismatch');
    const isStorageDown = !isPersistent && legacyLookup?.reason === 'storage-unavailable';
    const isRetryableError =
      isPersistent &&
      persistentError !== null &&
      persistentError.code !== 'NOT_FOUND' &&
      persistentError.code !== 'AUTHENTICATION_REQUIRED';

    return (
      <div className="relative pt-4 pb-16 sm:pt-7">
        <PaperTexture variant="cream" />
        <Container className="relative z-10">
          <BookingBreadcrumbs currentLabel="Confirmation" />

          <div className="max-w-2xl mx-auto py-6 sm:py-10">
            <TicketCard
              variant="arch"
              notchSize="lg"
              tone="white"
              elevated
              className="border border-[#202020]/15"
            >
              <div className="p-2 sm:p-4 text-center space-y-5">
                <div className="flex justify-center">
                  <Sticker tone="lavender" shape="stamp" rotation={-1.5}>
                    {isMismatch ? 'Mismatched stub' : isRetryableError ? 'Unable to load' : 'Not found'}
                  </Sticker>
                </div>

                <h1
                  ref={headingRef}
                  tabIndex={-1}
                  className="text-[length:var(--text-3xl)] font-medium tracking-[-0.03em] leading-[1.1] text-[#202020] outline-none"
                >
                  {isStorageDown
                    ? 'Browser session storage is unavailable.'
                    : isMismatch
                      ? 'This booking belongs to a different screening.'
                      : isRetryableError
                        ? 'Could not load booking right now.'
                        : 'Booking confirmation could not be found.'}
                </h1>

                <p className="font-serif text-base sm:text-lg text-[var(--text-secondary)] max-w-lg mx-auto leading-relaxed">
                  {isStorageDown
                    ? 'Session storage must be accessible to read legacy local demo confirmations.'
                    : isMismatch
                      ? 'The screening identifier in this URL does not match the booking record.'
                      : isRetryableError
                        ? persistentError?.message
                        : isPersistent
                          ? 'This booking reference does not exist or belongs to another customer account.'
                          : 'Legacy demo bookings exist only within the current browser session and cannot be restored from an expired or unknown reference.'}
                </p>

                {bookingId ? (
                  <p className="text-xs font-mono text-[var(--text-secondary)] break-all">
                    Reference: {bookingId}
                  </p>
                ) : null}

                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  {isRetryableError ? (
                    <Button
                      variant="yellow"
                      size="md"
                      onClick={() => setReloadCounter((c) => c + 1)}
                      leftIcon={<RefreshCw className="w-4 h-4" aria-hidden="true" />}
                    >
                      Retry
                    </Button>
                  ) : (
                    <Button to="/my-bookings" variant="yellow" size="md">
                      View My Bookings
                    </Button>
                  )}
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

  const matchedDate = formatIstDateOption(ticket.dateKey);
  const dateDisplay = matchedDate.relativeLabel
    ? `${matchedDate.relativeLabel} · ${matchedDate.fullLabel}`
    : matchedDate.fullLabel;

  const confirmedIstDisplay = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(ticket.confirmedAt));

  return (
    <div className="relative pt-4 pb-16 sm:pt-7 print:pt-0 print:pb-0">
      <div className="print-hidden">
        <PaperTexture variant="cream" />
      </div>

      <Container className="relative z-10">
        <BookingBreadcrumbs
          movieTitle={ticket.movieTitle}
          movieSlug={ticket.movieSlug}
          currentLabel="Confirmation"
        />

        <BookingProgress currentStep="confirmation" />

        <div className="max-w-3xl mx-auto">
          <header className="mb-6 sm:mb-8 text-center print-hidden">
            <div className="flex justify-center mb-3">
              <Sticker tone="lime" shape="stamp" rotation={-1.5}>
                {ticket.source === 'persistent' ? 'Demo Confirmed · Saved' : 'Legacy Demo Record'}
              </Sticker>
            </div>

            <h1
              ref={headingRef}
              tabIndex={-1}
              className="text-[length:var(--text-4xl)] sm:text-[length:var(--text-5xl)] font-medium tracking-[-0.03em] leading-[1.03] text-[#202020] outline-none"
            >
              You&apos;re on the list.
            </h1>

            <p className="font-serif text-base sm:text-lg text-[var(--text-secondary)] mt-2.5 max-w-xl mx-auto">
              {ticket.source === 'persistent'
                ? 'Your demo booking is saved to your FlickSeat account. No real payment was collected.'
                : 'This is a legacy session-only demo ticket from before live backend confirmation.'}
            </p>
          </header>

          {/* Printable Physical-Ticket-Style Confirmation Stub */}
          <article
            aria-label={`Booking confirmation ${ticket.bookingId}`}
            className="printable-demo-ticket"
          >
            <TicketCard
              variant="sides"
              notchSize="lg"
              tone="white"
              elevated
              className="border border-[#202020]/20 print:border-[#202020] print:shadow-none"
              stub={
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                        {ticket.source === 'persistent'
                          ? 'Persistent Booking Reference'
                          : 'Legacy Demo Reference'}
                      </p>
                      <p
                        data-testid="confirmation-booking-id"
                        className="text-xl sm:text-2xl font-extrabold font-mono tracking-tight text-[#202020] break-all"
                      >
                        {ticket.bookingId}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                        Confirmed {confirmedIstDisplay} IST ·{' '}
                        {ticket.source === 'persistent'
                          ? 'Database record (DEMO)'
                          : 'Legacy session-only record'}
                      </p>
                    </div>

                    <DecorativeTicketBarcode seed={ticket.bookingId} />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#202020] text-[#FFF43B] text-[11px] font-extrabold uppercase tracking-[0.08em]">
                      Not valid for admission
                    </span>
                    <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#F5F1E9] border border-[#202020]/25 text-[#202020] text-[11px] font-bold uppercase tracking-[0.08em]">
                      No payment collected
                    </span>
                    <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#C5F34B]/60 border border-[#202020]/25 text-[#202020] text-[11px] font-bold uppercase tracking-[0.08em]">
                      {ticket.source === 'persistent' ? 'DEMO checkout' : 'Legacy session demo'}
                    </span>
                  </div>
                </div>
              }
            >
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#202020]/20 pb-3">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.12em] text-[#202020]">
                    <Ticket className="w-4 h-4" aria-hidden="true" />
                    {ticket.source === 'persistent'
                      ? 'FlickSeat Demo Ticket Stub'
                      : 'FlickSeat Legacy Demo Stub'}
                  </span>
                  <span className="text-xs font-bold uppercase tracking-[0.08em] px-2.5 py-0.5 rounded bg-[#C5F34B] border border-[#202020]/25 text-[#202020]">
                    {ticket.source === 'persistent' ? 'DEMO Confirmed' : 'Legacy Demo'}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row items-start gap-4 sm:gap-5">
                  {ticket.posterUrl ? (
                    <img
                      src={ticket.posterUrl}
                      alt={`${ticket.movieTitle} poster`}
                      width={96}
                      height={128}
                      className="w-20 sm:w-24 aspect-[3/4] rounded-xl object-cover border border-[#202020]/15 bg-[#E5DDCF] shrink-0"
                    />
                  ) : (
                    <div className="w-20 sm:w-24 aspect-[3/4] rounded-xl border border-[#202020]/15 bg-[#E5DDCF] flex items-center justify-center shrink-0">
                      <Film className="w-6 h-6 text-[#202020]/50" aria-hidden="true" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div>
                      <Link
                        to={`/movies/${ticket.movieSlug}`}
                        className="text-2xl sm:text-3xl font-bold tracking-tight text-[#202020] hover:underline underline-offset-4 print:no-underline"
                      >
                        {ticket.movieTitle}
                      </Link>
                      <p className="text-xs font-bold uppercase tracking-[0.1em] text-[var(--text-secondary)] mt-1">
                        {ticket.format} · {ticket.language}
                      </p>
                    </div>

                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs sm:text-sm pt-1">
                      <div>
                        <dt className="text-[11px] uppercase tracking-[0.08em] font-bold text-[var(--text-secondary)]">
                          Cinema &amp; Hall
                        </dt>
                        <dd className="font-semibold text-[#202020] flex items-center gap-1.5 mt-0.5">
                          <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            {ticket.cinemaName} · {ticket.auditorium}
                          </span>
                        </dd>
                      </div>

                      <div>
                        <dt className="text-[11px] uppercase tracking-[0.08em] font-bold text-[var(--text-secondary)]">
                          Date &amp; Time
                        </dt>
                        <dd className="font-semibold text-[#202020] flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            {dateDisplay}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            {ticket.timeLabel} IST
                          </span>
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>

                {/* Seat Details & Authoritative Ticket Subtotal */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-dashed border-[#202020]/20 pt-4">
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)] mb-2">
                      Seats ({ticket.seats.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {ticket.seats.map((seat) => (
                        <span
                          key={seat.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FFF43B] border border-[#202020] text-xs font-extrabold text-[#202020]"
                        >
                          <span>{seat.label}</span>
                          <span className="font-semibold text-[11px] opacity-80">
                            {getCategoryLabel(seat.category)} · ₹{seat.priceInr}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="sm:text-right space-y-1">
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                      {ticket.source === 'persistent'
                        ? 'Persisted Ticket Subtotal'
                        : 'Total Illustrative Amount'}
                    </p>
                    <p className="text-2xl font-extrabold tracking-tight text-[#202020]">
                      ₹{ticket.source === 'persistent'
                        ? ticket.ticketSubtotalInr
                        : ticket.ticketSubtotalInr + (ticket.legacyDemoFeeInr ?? 0)}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {ticket.source === 'persistent'
                        ? 'Demo checkout. No payment collected.'
                        : `Tickets ₹${ticket.ticketSubtotalInr} + Legacy demo fee ₹${ticket.legacyDemoFeeInr ?? 0}`}
                    </p>
                  </div>
                </div>
              </div>
            </TicketCard>
          </article>

          {/* Post-Confirmation Actions (hidden when printing) */}
          <div className="mt-6 sm:mt-8 flex flex-wrap items-center justify-center gap-3 print-hidden">
            <Button to="/my-bookings" variant="yellow" size="lg">
              View My Bookings
            </Button>
            <Button
              variant="outline"
              size="lg"
              onClick={() => window.print()}
              leftIcon={<Printer className="w-4 h-4" aria-hidden="true" />}
            >
              Print ticket
            </Button>
            <Button
              to="/movies"
              variant="secondary"
              size="lg"
              leftIcon={<Film className="w-4 h-4" aria-hidden="true" />}
            >
              Browse more movies
            </Button>
          </div>
        </div>
      </Container>
    </div>
  );
}
