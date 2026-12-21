import {
  Armchair,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Film,
  Info,
  ShieldCheck,
  Ticket,
  UserCheck,
} from 'lucide-react';
import { motion } from 'motion/react';
import { PaperTexture } from '../components/brand/PaperTexture';
import { Button } from '../components/ui/Button';
import { Container } from '../components/ui/Container';
import { Sticker } from '../components/ui/Sticker';
import { TicketCard } from '../components/ui/TicketCard';
import { EDITORIAL_EASE } from '../lib/motion';
import { usePageTitle } from '../lib/usePageTitle';

const BOOKING_STEPS = [
  {
    step: '01',
    title: 'Discover movies and cinemas',
    description:
      'Browse the live programme by release status, genre, language, or explore FlickSeat demo cinemas and their individual screening rooms.',
    actionLabel: 'Browse movies',
    actionTo: '/movies',
    icon: Film,
    tone: 'yellow',
  },
  {
    step: '02',
    title: 'Choose a showtime',
    description:
      'Filter upcoming IST screenings across formats (2D, IMAX, 70mm) with live seat counts and starting prices directly from PostgreSQL.',
    actionLabel: 'Explore cinemas',
    actionTo: '/cinemas',
    icon: CalendarClock,
    tone: 'cream',
  },
  {
    step: '03',
    title: 'Select available seats',
    description:
      'Inspect the auditorium chart from the curved screen back through Classic, Premium, Royal, and wheelchair-accessible rows. Pick up to 6 seats.',
    icon: Armchair,
    tone: 'lavender',
  },
  {
    step: '04',
    title: 'Sign in as a customer and hold seats',
    description:
      'Sign in or register a customer pass to lock your chosen seats exclusively with a server-side temporary hold protected against concurrent booking races.',
    actionLabel: 'Customer login',
    actionTo: '/login',
    icon: UserCheck,
    tone: 'cream',
  },
  {
    step: '05',
    title: 'Review and confirm a DEMO booking',
    description:
      'Verify your screening details, persisted ticket subtotal, and hold countdown timer, then confirm a demonstration booking without entering payment details.',
    icon: CheckCircle2,
    tone: 'lime',
  },
  {
    step: '06',
    title: 'View the confirmation in My Bookings',
    description:
      'Receive an immutable digital ticket stub immediately upon confirmation and revisit your account booking history anytime.',
    actionLabel: 'Open My Bookings',
    actionTo: '/my-bookings',
    icon: Ticket,
    tone: 'yellow',
  },
] as const;

const DEMO_SAFEGUARDS = [
  {
    heading: 'No real payment is collected',
    detail:
      'FlickSeat runs in DEMO checkout mode. No credit card, UPI, wallet, or billing details are ever requested or charged.',
  },
  {
    heading: 'Not valid for cinema admission',
    detail:
      'Confirmed ticket stubs are portfolio demonstration records only and cannot be redeemed at physical theatres.',
  },
  {
    heading: 'Holds are temporary',
    detail:
      'Seat holds remain active for a short window (5 minutes by default, capped at showtime start). Unconfirmed holds expire and return seats to inventory automatically.',
  },
  {
    heading: 'Seat availability can change',
    detail:
      'Seat maps reflect live database state. If another customer holds or books a seat first, FlickSeat refreshes the layout before your hold completes.',
  },
] as const;

export function HowItWorksPage() {
  usePageTitle('How It Works — FlickSeat');

  return (
    <div className="relative pt-6 pb-16 sm:pt-8 sm:pb-20 overflow-hidden">
      <PaperTexture variant="cream" />

      <div className="relative z-10 space-y-12 sm:space-y-14">
        {/* Editorial Hero */}
        <section aria-labelledby="how-it-works-heading">
          <Container>
            <motion.div
              initial={{ y: 8 }}
              animate={{ y: 0 }}
              transition={{ duration: 0.4, ease: EDITORIAL_EASE }}
              className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-dashed border-[var(--border-strong)] pb-7 sm:pb-9"
            >
              <div className="max-w-2xl">
                <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  HOW FLICKSEAT WORKS
                </p>

                <h1
                  id="how-it-works-heading"
                  className="mt-2.5 text-[length:var(--text-h1)] font-extrabold leading-[1.03] tracking-[var(--tracking-display)] text-[var(--color-ink-black)]"
                >
                  From movie discovery to your ticket stub.
                </h1>

                <p className="mt-4 font-serif text-[length:var(--text-lead)] leading-[1.55] text-[var(--text-secondary)] max-w-[54ch]">
                  Six transparent steps backed by live PostgreSQL seat inventory, server-enforced
                  temporary holds, and instant DEMO checkout confirmation.
                </p>
              </div>

              <div className="shrink-0 self-start md:self-end">
                <Sticker tone="yellow" shape="ticket" rotation={-2}>
                  <div className="text-left px-1">
                    <p className="text-[0.65rem] font-extrabold uppercase tracking-[0.08em] text-[#202020]/70">
                      6-Step Guide
                    </p>
                    <p className="mt-0.5 text-lg sm:text-xl font-extrabold tracking-[-0.02em] leading-none">
                      DEMO Checkout
                    </p>
                    <p className="mt-1 font-serif italic text-xs text-[#202020]/80">
                      No payment collected
                    </p>
                  </div>
                </Sticker>
              </div>
            </motion.div>
          </Container>
        </section>

        {/* Six Steps Grid */}
        <section aria-labelledby="steps-heading">
          <Container>
            <h2 id="steps-heading" className="sr-only">
              Reservation steps
            </h2>

            <ol className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
              {BOOKING_STEPS.map((item) => {
                const Icon = item.icon;
                const badgeBg =
                  item.tone === 'yellow'
                    ? 'bg-[#FFF43B]'
                    : item.tone === 'lavender'
                      ? 'bg-[#EFEAFF]'
                      : item.tone === 'lime'
                        ? 'bg-[#C5F34B]'
                        : 'bg-[#F5F1E9]';

                return (
                  <li
                    key={item.step}
                    className="flex flex-col justify-between rounded-2xl border border-[#202020]/15 bg-white p-5 sm:p-6 shadow-[var(--shadow-paper-sm)]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <span
                          className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#202020]/20 ${badgeBg} text-[#202020]`}
                        >
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <span className="font-mono text-xs font-extrabold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                          Step {item.step}
                        </span>
                      </div>

                      <h3 className="mt-4 text-lg sm:text-xl font-extrabold tracking-[-0.02em] text-[#202020]">
                        {item.title}
                      </h3>

                      <p className="mt-2 font-serif text-sm sm:text-[0.9375rem] leading-relaxed text-[var(--text-secondary)]">
                        {item.description}
                      </p>
                    </div>

                    {'actionTo' in item && item.actionTo ? (
                      <div className="mt-5 pt-3.5 border-t border-dashed border-[#202020]/15">
                        <Button
                          to={item.actionTo}
                          variant="outline"
                          size="sm"
                          className="min-h-11 font-bold"
                          rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
                        >
                          {item.actionLabel}
                        </Button>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </Container>
        </section>

        {/* Demo Reservation Rules & Notices */}
        <section aria-labelledby="demo-rules-heading">
          <Container>
            <TicketCard
              variant="sides"
              notchSize="md"
              tone="white"
              elevated
              className="border border-[#202020]/15"
              stub={
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-2.5 text-xs sm:text-sm text-[var(--text-secondary)]">
                    <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-[#3F6212]" aria-hidden="true" />
                    <span>
                      Customer reservations require a customer-role account (`CUSTOMER`); administrator accounts manage the programme.
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0 w-full sm:w-auto">
                    <Button to="/movies" variant="yellow" size="md" className="min-h-11 font-bold">
                      Browse Movies
                    </Button>
                    <Button to="/my-bookings" variant="outline" size="md" className="min-h-11">
                      My Bookings
                    </Button>
                  </div>
                </div>
              }
            >
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Info className="h-5 w-5 text-[#202020]" aria-hidden="true" />
                    <h2
                      id="demo-rules-heading"
                      className="text-xl sm:text-2xl font-extrabold tracking-[-0.02em] text-[#202020]"
                    >
                      Before you hold &amp; confirm seats
                    </h2>
                  </div>
                  <Sticker tone="lavender" shape="stamp" rotation={1}>
                    Important DEMO Rules
                  </Sticker>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {DEMO_SAFEGUARDS.map((rule) => (
                    <div
                      key={rule.heading}
                      className="rounded-xl border border-[#202020]/12 bg-[#FAF8F4] p-4"
                    >
                      <h3 className="text-sm font-extrabold text-[#202020]">{rule.heading}</h3>
                      <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-[var(--text-secondary)]">
                        {rule.detail}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </TicketCard>
          </Container>
        </section>
      </div>
    </div>
  );
}
