import { AlertCircle, ArrowLeft, Info, RefreshCw, Ticket } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AdminAccessGate } from '../components/admin/AdminAccessGate';
import { PaperTexture } from '../components/brand/PaperTexture';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { Sticker } from '../components/ui/Sticker';
import { TicketCard } from '../components/ui/TicketCard';
import { useAuth } from '../contexts/AuthContext';
import {
  AdminBookingApiError,
  adminBookingsClient,
  formatAdminBookingDateTimeIst,
  formatAdminScreeningIst,
  formatPaymentCollectedLabel,
  type AdminBookingDetailDto,
} from '../lib/adminBookingsClient';
import { formatAdminInr } from '../lib/adminClient';
import { formatSeatCategoryLabel } from '../lib/bookingHistory';
import { usePageTitle } from '../lib/usePageTitle';

function AdminBookingDetailContent({
  adminUserId,
  bookingId,
}: {
  adminUserId: string;
  bookingId: string;
}) {
  const { refreshSession } = useAuth();
  const [ownerUserId, setOwnerUserId] = useState<string | null>(null);
  const [booking, setBooking] = useState<AdminBookingDetailDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const seqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const fetchDetail = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++seqRef.current;

    setIsLoading(true);
    setErrorStatus(null);
    setErrorMessage(null);
    setOwnerUserId(adminUserId);
    setBooking(null);

    try {
      const detail = await adminBookingsClient.getBooking(bookingId, controller.signal);
      if (controller.signal.aborted || seqRef.current !== seq) return;
      setBooking(detail);
      setIsLoading(false);
    } catch (err) {
      if (controller.signal.aborted || seqRef.current !== seq) return;
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof AdminBookingApiError && err.code === 'AUTHENTICATION_REQUIRED') {
        setBooking(null);
        void refreshSession();
        return;
      }
      setErrorStatus(err instanceof AdminBookingApiError ? err.status : null);
      setErrorMessage(
        err instanceof AdminBookingApiError
          ? err.message
          : 'Unable to load booking details right now.',
      );
      setIsLoading(false);
    }
  }, [adminUserId, bookingId, refreshSession]);

  useEffect(() => {
    void fetchDetail();
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchDetail]);

  const visible = ownerUserId === adminUserId ? booking : null;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="space-y-2">
        <Link
          to="/admin/bookings"
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] text-[var(--text-secondary)] hover:text-[#202020]"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to Bookings
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[length:var(--text-3xl)] sm:text-[length:var(--text-4xl)] font-medium tracking-[-0.03em] text-[#202020]">
            Booking Details
          </h1>
          <Sticker tone="lavender" shape="stamp" rotation={-1}>
            Read-Only Snapshot
          </Sticker>
        </div>
      </div>

      {isLoading ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-[#202020]/15 bg-white/85 p-6 space-y-3 animate-pulse"
        >
          <div className="h-6 w-56 rounded bg-[#E5DDCF]" />
          <div className="h-4 w-72 max-w-full rounded bg-[#E5DDCF]" />
          <div className="h-24 w-full rounded bg-[#E5DDCF]" />
          <span className="sr-only">Loading booking details…</span>
        </div>
      ) : null}

      {!isLoading && errorStatus === 404 ? (
        <div role="alert" className="max-w-2xl">
          <TicketCard
            variant="arch"
            notchSize="lg"
            tone="white"
            elevated
            className="border border-[#202020]/15"
          >
            <div className="p-4 sm:p-6 text-center space-y-4">
              <div className="flex justify-center">
                <Sticker tone="yellow" shape="stamp" rotation={-1}>
                  404 · Not Found
                </Sticker>
              </div>
              <Ticket className="w-8 h-8 mx-auto text-[#202020]/50" aria-hidden="true" />
              <h2 className="text-xl font-bold text-[#202020]">Booking record not found</h2>
              <p className="font-serif text-sm sm:text-base text-[var(--text-secondary)]">
                No booking exists with ID <span className="font-mono text-xs break-all">{bookingId}</span>.
              </p>
              <Button to="/admin/bookings" variant="primary" size="md">
                Back to bookings list
              </Button>
            </div>
          </TicketCard>
        </div>
      ) : null}

      {!isLoading && errorMessage && errorStatus !== 404 ? (
        <div
          role="alert"
          className="rounded-2xl border-2 border-[#202020] bg-[#FFF43B]/45 p-5 space-y-3"
        >
          <div className="flex items-start gap-2.5 text-sm text-[#202020]">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <p>{errorMessage}</p>
          </div>
          <Button type="button" variant="primary" size="sm" onClick={() => void fetchDetail()}>
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Retry
          </Button>
        </div>
      ) : null}

      {!isLoading && !errorMessage && visible ? (
        <div className="space-y-6">
          <div
            role="note"
            className="flex items-start gap-2.5 rounded-xl border border-[#202020]/20 bg-[#FFF43B]/40 px-4 py-3 text-xs sm:text-sm text-[#202020]"
          >
            <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong>{visible.checkoutMode} checkout.</strong> {visible.demoNotice} Payment
              collected: <strong>{formatPaymentCollectedLabel(visible.paymentCollected)}</strong>.
            </span>
          </div>

          <section
            aria-labelledby="admin-booking-summary-heading"
            className="rounded-2xl border border-[#202020]/15 bg-white p-5 sm:p-6 shadow-[var(--shadow-paper-sm)] space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-dashed border-[#202020]/20 pb-4">
              <div className="min-w-0 space-y-1">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                  Booking Public ID
                </p>
                <h2
                  id="admin-booking-summary-heading"
                  className="font-mono text-sm sm:text-base font-bold text-[#202020] break-all"
                >
                  {visible.bookingId}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center px-2.5 py-1 rounded bg-[#C5F34B]/70 border border-[#202020]/20 text-[11px] font-extrabold text-[#202020]">
                  {visible.status}
                </span>
                <span className="inline-flex items-center px-2.5 py-1 rounded bg-[#FFF43B]/80 border border-[#202020]/20 text-[11px] font-extrabold text-[#202020]">
                  {visible.checkoutMode} · Payment Collected: {visible.paymentCollected ? 'Yes' : 'No'}
                </span>
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="min-w-0">
                <dt className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Movie Snapshot
                </dt>
                <dd className="mt-1 font-bold text-[#202020] break-words">{visible.movieTitle}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Cinema Snapshot
                </dt>
                <dd className="mt-1 font-bold text-[#202020] break-words">{visible.cinemaName}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Auditorium
                </dt>
                <dd className="mt-1 text-[#202020] break-words">
                  {visible.auditoriumName} ({visible.auditoriumCode})
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Screening ({visible.timezone})
                </dt>
                <dd className="mt-1 font-semibold text-[#202020]">
                  {formatAdminScreeningIst(
                    visible.screeningDateIst,
                    visible.screeningTimeIst,
                    visible.showtimeStartsAt,
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Format &amp; Language
                </dt>
                <dd className="mt-1 text-[#202020]">
                  {visible.format} · {visible.language}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                  Timestamps
                </dt>
                <dd className="mt-1 text-xs text-[var(--text-secondary)] space-y-0.5">
                  <div>Created: {formatAdminBookingDateTimeIst(visible.createdAt)}</div>
                  <div>Confirmed: {formatAdminBookingDateTimeIst(visible.confirmedAt)}</div>
                </dd>
              </div>
            </dl>
          </section>

          <section
            aria-labelledby="admin-booking-seats-heading"
            className="rounded-2xl border border-[#202020]/15 bg-white p-5 sm:p-6 shadow-[var(--shadow-paper-sm)] space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="admin-booking-seats-heading"
                className="text-lg font-bold tracking-tight text-[#202020]"
              >
                Booked Seats ({visible.seatCount})
              </h2>
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Ordered by row &amp; seat number
              </span>
            </div>

            <div className="divide-y divide-[#202020]/10 border border-[#202020]/15 rounded-xl overflow-hidden">
              {visible.seats.map((seat) => (
                <div
                  key={seat.seatId}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#F5F1E9]/45 text-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="inline-flex items-center justify-center min-w-[2.5rem] px-2 py-1 rounded bg-[#202020] text-[#FFF43B] font-mono text-xs font-bold">
                      {seat.seatCode}
                    </span>
                    <span className="font-semibold text-[#202020]">
                      {formatSeatCategoryLabel(seat.category)}
                    </span>
                  </div>
                  <span className="font-bold text-[#202020]">
                    {formatAdminInr(seat.priceInr)}{' '}
                    <span className="text-[10px] font-semibold uppercase text-[var(--text-secondary)]">
                      DEMO
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section
            aria-labelledby="admin-booking-amounts-heading"
            className="rounded-2xl border border-[#202020]/15 bg-[#F5F1E9] p-5 sm:p-6 space-y-3"
          >
            <h2
              id="admin-booking-amounts-heading"
              className="text-lg font-bold tracking-tight text-[#202020]"
            >
              DEMO Totals ({visible.currency})
            </h2>
            <dl className="space-y-2 text-sm">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-[var(--text-secondary)]">Seat count</dt>
                <dd className="font-semibold text-[#202020]">{visible.seatCount}</dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-[var(--text-secondary)]">Ticket subtotal (DEMO)</dt>
                <dd className="font-semibold text-[#202020]">
                  {formatAdminInr(visible.ticketSubtotalInr)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 pt-2 border-t border-dashed border-[#202020]/25 text-base">
                <dt className="font-bold text-[#202020]">Total amount (DEMO · Not Collected)</dt>
                <dd className="font-extrabold text-[#202020]">
                  {formatAdminInr(visible.totalAmountInr)} {visible.currency}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 text-xs text-[var(--text-secondary)]">
                <dt>Payment collected</dt>
                <dd className="font-semibold text-[#202020]">
                  {formatPaymentCollectedLabel(visible.paymentCollected)}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      ) : null}
    </div>
  );
}

export function AdminBookingDetailPage() {
  usePageTitle('Admin Booking Details');
  const { bookingId = '' } = useParams();
  const returnPath = `/admin/bookings/${encodeURIComponent(bookingId)}`;

  return (
    <AdminAccessGate returnPath={returnPath}>
      {(user) => (
        <div className="relative pt-6 pb-16 sm:pt-10 sm:pb-20">
          <PaperTexture variant="cream" />
          <Container className="relative z-10">
            <AdminBookingDetailContent
              key={`${user.id}:${bookingId}`}
              adminUserId={user.id}
              bookingId={bookingId}
            />
          </Container>
        </div>
      )}
    </AdminAccessGate>
  );
}
