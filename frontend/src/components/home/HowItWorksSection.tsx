import { motion } from 'motion/react';
import { Container } from '../ui/Container';
import { SectionHeading } from '../ui/SectionHeading';
import { TicketCard } from '../ui/TicketCard';
import { Sticker } from '../ui/Sticker';
import { EDITORIAL_EASE } from '../../lib/motion';

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="py-12 sm:py-16 lg:py-24 scroll-mt-28"
    >
      <Container>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <SectionHeading
            id="how-it-works-heading"
            title="Three tickets from browse to curtain call."
            description="No crowded checkout funnels. Just pick the screening, claim your seats, and carry a crisp stub into the dark."
          />

          <Sticker tone="lavender" shape="stamp" rotation={-3} className="self-start md:self-end">
            <span className="text-xs font-extrabold uppercase tracking-[0.04em]">
              3 simple stubs
            </span>
          </Sticker>
        </div>

        <motion.div
          initial={{ opacity: 0.94, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.48, ease: EDITORIAL_EASE }}
          className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-7 md:gap-6 items-stretch"
        >
          {/* Step 01: White Concave Corner Ticket */}
          <TicketCard
            variant="corners"
            tone="white"
            elevated
            interactive
            className="flex flex-col"
            innerClassName="h-full flex flex-col justify-between"
            stub={
              <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                <span>Step 01</span>
                <span>Curated Slate</span>
              </div>
            }
          >
            <div>
              <div className="flex items-start justify-between gap-4">
                <span className="text-5xl sm:text-6xl font-extrabold leading-none tracking-[-0.04em] text-[var(--color-ink-black)]">
                  01
                </span>
                {/* Mini ticket film frame motif */}
                <svg
                  viewBox="0 0 64 42"
                  className="w-16 h-10 shrink-0"
                  fill="none"
                  aria-hidden="true"
                >
                  <rect x="2" y="2" width="60" height="38" rx="6" fill="#F5F1E9" stroke="#202020" strokeWidth="2" />
                  <rect x="10" y="9" width="18" height="24" rx="3" fill="#B6A2F5" />
                  <rect x="34" y="12" width="20" height="5" rx="2.5" fill="#202020" />
                  <rect x="34" y="22" width="14" height="4" rx="2" fill="#202020" opacity="0.45" />
                </svg>
              </div>

              <h3 className="mt-6 text-2xl font-extrabold tracking-[-0.025em]">
                Find your movie.
              </h3>
              <p className="mt-2 font-serif text-base leading-relaxed text-[var(--text-secondary)]">
                Explore films by format, runtime, and neighborhood cinema without wading through
                flashy banners.
              </p>
            </div>
          </TicketCard>

          {/* Step 02: Cinema Yellow Side-Notch Ticket */}
          <TicketCard
            variant="sides"
            tone="yellow"
            elevated
            interactive
            className="flex flex-col"
            innerClassName="h-full flex flex-col justify-between"
            stub={
              <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-[0.08em] text-[var(--color-ink-black)]/75">
                <span>Step 02</span>
                <span>Row &amp; Sightline</span>
              </div>
            }
          >
            <div>
              <div className="flex items-start justify-between gap-4">
                <span className="text-5xl sm:text-6xl font-extrabold leading-none tracking-[-0.04em] text-[var(--color-ink-black)]">
                  02
                </span>
                {/* Mini 3x2 seat selection glyph */}
                <svg
                  viewBox="0 0 64 42"
                  className="w-16 h-10 shrink-0"
                  fill="none"
                  aria-hidden="true"
                >
                  <path d="M10 8C24 2 40 2 54 8" stroke="#202020" strokeWidth="2.5" strokeLinecap="round" />
                  <rect x="12" y="16" width="10" height="9" rx="2" fill="#FFFFFF" stroke="#202020" strokeWidth="1.5" />
                  <rect x="27" y="16" width="10" height="9" rx="2" fill="#202020" />
                  <rect x="42" y="16" width="10" height="9" rx="2" fill="#202020" />
                  <rect x="12" y="29" width="10" height="9" rx="2" fill="#FFFFFF" stroke="#202020" strokeWidth="1.5" />
                  <rect x="27" y="29" width="10" height="9" rx="2" fill="#FFFFFF" stroke="#202020" strokeWidth="1.5" />
                  <rect x="42" y="29" width="10" height="9" rx="2" fill="#FFFFFF" stroke="#202020" strokeWidth="1.5" />
                </svg>
              </div>

              <h3 className="mt-6 text-2xl font-extrabold tracking-[-0.025em]">
                Pick your perfect seat.
              </h3>
              <p className="mt-2 font-serif text-base leading-relaxed text-[var(--color-ink-black)]/85">
                Inspect every row relative to the screen and lock in the exact seats you want for
                your group.
              </p>
            </div>
          </TicketCard>

          {/* Step 03: Ink Black Arch-Top Ticket */}
          <TicketCard
            variant="arch"
            tone="black"
            elevated
            interactive
            className="flex flex-col"
            innerClassName="h-full flex flex-col justify-between"
            stub={
              <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-[0.08em] text-[var(--color-cinema-yellow)]">
                <span>Step 03</span>
                <span>Admit One</span>
              </div>
            }
          >
            <div>
              <div className="flex items-start justify-between gap-4">
                <span className="text-5xl sm:text-6xl font-extrabold leading-none tracking-[-0.04em] text-[var(--color-cinema-yellow)]">
                  03
                </span>
                {/* Decorative stub barcode lines */}
                <svg
                  viewBox="0 0 64 42"
                  className="w-16 h-10 shrink-0"
                  fill="none"
                  aria-hidden="true"
                >
                  <rect x="8" y="6" width="3" height="30" fill="#F5F1E9" />
                  <rect x="14" y="6" width="6" height="30" fill="#F5F1E9" />
                  <rect x="24" y="6" width="2" height="30" fill="#F5F1E9" />
                  <rect x="30" y="6" width="5" height="30" fill="#C5F34B" />
                  <rect x="39" y="6" width="2" height="30" fill="#F5F1E9" />
                  <rect x="45" y="6" width="7" height="30" fill="#F5F1E9" />
                  <rect x="55" y="6" width="3" height="30" fill="#FFF43B" />
                </svg>
              </div>

              <h3 className="mt-6 text-2xl font-extrabold tracking-[-0.025em] text-white">
                Enjoy the show.
              </h3>
              <p className="mt-2 font-serif text-base leading-relaxed text-white/80">
                Arrive at the theater with a clean digital pass ready for the usher—lights down,
                curtain up.
              </p>
            </div>
          </TicketCard>
        </motion.div>
      </Container>
    </section>
  );
}
