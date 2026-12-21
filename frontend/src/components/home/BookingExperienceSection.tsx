import { ArrowRight, Check } from 'lucide-react';
import { motion } from 'motion/react';
import { Container } from '../ui/Container';
import { Button } from '../ui/Button';
import { TicketCard } from '../ui/TicketCard';
import { Sticker } from '../ui/Sticker';
import { EDITORIAL_EASE } from '../../lib/motion';

const AUDITORIUM_TIERS = [
  {
    name: 'Balcony Tier',
    rows: 'Rows A–B',
    seats: [true, true, false, false, true, true, true, false],
  },
  {
    name: 'Center Circle',
    rows: 'Rows C–E',
    seats: [true, false, 'selected', 'selected', true, true, false, true],
  },
  {
    name: 'Front Stalls',
    rows: 'Rows F–G',
    seats: [true, true, true, true, false, false, true, true],
  },
] as const;

interface BookingExperienceSectionProps {
  firstBookableShowtimeId?: string | null;
}

export function BookingExperienceSection({
  firstBookableShowtimeId = null,
}: BookingExperienceSectionProps) {
  return (
    <section
      aria-labelledby="booking-experience-heading"
      className="py-12 sm:py-16 lg:py-24"
    >
      <Container>
        <motion.div
          initial={{ opacity: 0.94, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.48, ease: EDITORIAL_EASE }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center"
        >
          {/* Left Editorial Column */}
          <div className="lg:col-span-5 space-y-5">
            <h2
              id="booking-experience-heading"
              className="text-[length:var(--text-h1)] font-bold leading-[1.06] tracking-[var(--tracking-display)] text-[var(--color-ink-black)]"
            >
              The best seat in the house is yours.
            </h2>

            <p className="font-serif text-[length:var(--text-lead)] leading-[1.58] text-[var(--text-secondary)] max-w-[44ch]">
              See the screen, explore the seating layout and choose exactly where your story
              begins.
            </p>

            <div className="pt-2">
              <Button
                to={firstBookableShowtimeId ? `/booking/${firstBookableShowtimeId}` : '/movies'}
                variant="primary"
                size="lg"
                rightIcon={<ArrowRight className="h-4 w-4" />}
              >
                Explore the booking experience
              </Button>
            </div>
          </div>

          {/* Right Original Booking Interface Illustration */}
          <div className="lg:col-span-7">
            <div className="relative overflow-hidden rounded-[18px] border border-[var(--border-subtle)] bg-[var(--color-paper-beige)] p-5 sm:p-8 shadow-[var(--shadow-paper-md)]">
              {/* Accent background wash */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-14 -top-14 h-56 w-56 rounded-full bg-[var(--color-lavender)]/45"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-10 -bottom-12 h-44 w-44 rounded-full bg-[var(--color-cinema-yellow)]/50"
              />

              <div className="relative z-10 grid grid-cols-1 sm:grid-cols-12 gap-5 items-end">
                {/* Architectural Auditorium Tier Map */}
                <div className="sm:col-span-7 rounded-[14px] border border-[var(--border-subtle)] bg-white p-4 sm:p-5 shadow-[var(--shadow-paper-sm)]">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-dashed border-[var(--border-strong)]">
                    <span className="text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      Hall Architecture · Demo View
                    </span>
                    <span className="rounded bg-[var(--color-lavender)] px-2 py-0.5 text-[0.6875rem] font-extrabold text-[var(--color-ink-black)]">
                      Screen 02
                    </span>
                  </div>

                  {/* Curved Cinema Screen */}
                  <div className="mt-4 mb-5 flex flex-col items-center">
                    <svg
                      viewBox="0 0 240 24"
                      className="w-4/5 h-5"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M8 18C65 4 175 4 232 18"
                        stroke="#202020"
                        strokeWidth="4"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="text-[0.625rem] font-extrabold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                      Curved Screen
                    </span>
                  </div>

                  {/* Tier rows */}
                  <div className="space-y-3" aria-hidden="true">
                    {AUDITORIUM_TIERS.map((tier) => (
                      <div
                        key={tier.name}
                        className="rounded-[10px] bg-[var(--color-warm-cream)] px-3 py-2.5"
                      >
                        <div className="flex items-center justify-between text-[0.6875rem] font-bold text-[var(--color-ink-black)] mb-2">
                          <span>{tier.name}</span>
                          <span className="text-[var(--text-muted)]">{tier.rows}</span>
                        </div>
                        <div className="grid grid-cols-8 gap-1.5">
                          {tier.seats.map((state, index) => (
                            <span
                              key={index}
                              className={
                                state === 'selected'
                                  ? 'h-4 rounded-[3px] border border-[var(--color-ink-black)] bg-[var(--color-cinema-yellow)]'
                                  : state
                                    ? 'h-4 rounded-[3px] border border-[var(--border-strong)] bg-white'
                                    : 'h-4 rounded-[3px] bg-[var(--color-paper-beige)]'
                              }
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Layered Selected-Seat Ticket Summary + Accent Sticker */}
                <div className="sm:col-span-5 flex flex-col gap-4 items-stretch">
                  <div className="self-end">
                    <Sticker tone="lime" shape="seal" rotation={5}>
                      <span className="text-[0.6875rem] font-extrabold uppercase leading-tight block">
                        Clear<br />sightlines
                      </span>
                    </Sticker>
                  </div>

                  <TicketCard
                    variant="corners"
                    notchSize="sm"
                    tone="white"
                    elevated
                    stub={
                      <div className="flex items-center justify-between text-xs font-extrabold">
                        <span>Illustrative Pass</span>
                        <span className="inline-flex items-center gap-1 text-[var(--color-ink-black)]">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Selected
                        </span>
                      </div>
                    }
                  >
                    <p className="text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      Selected Seat Summary
                    </p>
                    <p className="mt-1.5 text-xl font-extrabold tracking-[-0.025em]">
                      Row D · Seats 3–4
                    </p>
                    <p className="mt-1 font-serif text-xs text-[var(--text-secondary)]">
                      Center Circle · Acoustic sweet spot
                    </p>
                  </TicketCard>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </Container>
    </section>
  );
}
