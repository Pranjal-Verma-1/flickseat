import { ArrowRight } from 'lucide-react';
import { motion } from 'motion/react';
import { Container } from '../ui/Container';
import { Button } from '../ui/Button';
import { TicketCard } from '../ui/TicketCard';
import { Sticker } from '../ui/Sticker';
import { BrandLogo } from '../brand/BrandLogo';
import { PaperTexture } from '../brand/PaperTexture';
import { EDITORIAL_EASE } from '../../lib/motion';

const BARCODE_BARS = [4, 2, 6, 3, 2, 5, 4, 2, 7, 2, 4, 3, 6, 2, 3, 5, 2, 4, 6, 3] as const;

export function FinalCTASection() {
  return (
    <section
      aria-labelledby="final-cta-heading"
      className="relative overflow-hidden py-14 sm:py-20 border-y border-[var(--border-subtle)]"
    >
      <PaperTexture variant="yellow" />

      <Container className="relative z-10">
        <div className="mx-auto max-w-2xl text-center">
          <h2
            id="final-cta-heading"
            className="text-[length:var(--text-h1)] font-extrabold leading-[1.04] tracking-[var(--tracking-display)] text-[var(--color-ink-black)]"
          >
            See you at the movies.
          </h2>
          <p className="mt-4 font-serif text-[length:var(--text-lead)] text-[var(--color-ink-black)]/85">
            Good stories. Great seats. A night to remember.
          </p>
        </div>

        {/* Centerpiece Poster-Ticket Composition */}
        <motion.div
          initial={{ opacity: 0.94, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5, ease: EDITORIAL_EASE }}
          className="mt-10 sm:mt-12 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
        >
          {/* Left Lavender Stamp */}
          <div className="lg:col-span-3 flex justify-center lg:justify-end order-2 lg:order-1">
            <Sticker tone="lavender" shape="stamp" rotation={-6}>
              <div className="px-2 py-1">
                <p className="font-serif italic text-sm">Your seat.</p>
                <p className="text-base font-extrabold tracking-[-0.02em]">Your story.</p>
              </div>
            </Sticker>
          </div>

          {/* Oversized Centerpiece White Ticket */}
          <div className="lg:col-span-6 order-1 lg:order-2">
            <TicketCard
              variant="corners"
              notchSize="lg"
              tone="white"
              elevated
              stub={
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  {/* Original Decorative Barcode Geometry */}
                  <div className="flex items-center gap-1" aria-hidden="true">
                    {BARCODE_BARS.map((width, index) => (
                      <span
                        key={index}
                        className="inline-block h-8 bg-[var(--color-ink-black)]"
                        style={{ width: `${width}px` }}
                      />
                    ))}
                  </div>
                  <span className="text-xs font-extrabold uppercase tracking-[0.1em] text-[var(--text-muted)]">
                    FS-02 · ADMIT ONE
                  </span>
                </div>
              }
            >
              <div className="flex flex-col items-center text-center py-2 sm:py-4">
                <BrandLogo size="lg" theme="dark" />

                <p className="mt-5 font-serif text-lg sm:text-xl text-[var(--text-secondary)] max-w-md">
                  Step into the cinema with a ticket designed for the big screen experience.
                </p>

                <div className="mt-7 w-full sm:w-auto">
                  <Button
                    to="/movies"
                    variant="primary"
                    size="lg"
                    fullWidth
                    rightIcon={<ArrowRight className="h-4 w-4" />}
                    className="sm:w-auto min-h-12 px-8"
                  >
                    Find your next movie
                  </Button>
                </div>
              </div>
            </TicketCard>
          </div>

          {/* Right Arch-Top Mini Ticket */}
          <div className="lg:col-span-3 flex justify-center lg:justify-start order-3">
            <div className="w-56 sm:rotate-3">
              <TicketCard variant="arch" tone="white" elevated>
                <div className="text-center py-1">
                  <p className="font-serif text-xs text-[var(--text-secondary)]">FlickSeat takes</p>
                  <p className="mt-1 text-3xl font-extrabold tracking-[-0.03em] text-[var(--color-ink-black)]">
                    0%
                  </p>
                  <p className="mt-0.5 font-serif text-xs text-[var(--text-secondary)]">
                    unnecessary clutter
                  </p>
                </div>
              </TicketCard>
            </div>
          </div>
        </motion.div>
      </Container>
    </section>
  );
}
