import { motion } from 'motion/react';
import { Container } from '../ui/Container';
import { Sticker } from '../ui/Sticker';
import { EDITORIAL_EASE } from '../../lib/motion';

export function CinemasHero() {
  return (
    <section className="relative pt-6 pb-6 sm:pt-8 sm:pb-8 lg:pt-10 lg:pb-8">
      <Container>
        <motion.div
          initial={{ y: 8 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.42, ease: EDITORIAL_EASE }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-dashed border-[var(--border-strong)] pb-6 sm:pb-8"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--text-muted)]">
              THE FLICKSEAT VENUES
            </p>

            <h1 className="mt-2.5 text-[length:var(--text-h1)] font-extrabold leading-[1.03] tracking-[var(--tracking-display)] text-[var(--color-ink-black)]">
              Every great story deserves a great room.
            </h1>

            <p className="mt-3.5 font-serif text-[length:var(--text-lead)] leading-[1.52] text-[var(--text-secondary)] max-w-[50ch]">
              Discover the spaces where stories come to life.
            </p>
          </div>

          <div className="shrink-0 self-start md:self-end">
            <Sticker tone="lavender" shape="ticket" rotation={-2}>
              <div className="text-left px-1">
                <p className="text-[0.65rem] font-extrabold uppercase tracking-[0.08em] text-[var(--color-ink-black)]/75">
                  Fictional Demo Houses
                </p>
                <p className="mt-0.5 text-lg sm:text-xl font-extrabold tracking-[-0.02em] leading-none">
                  3 Screening Rooms
                </p>
                <p className="mt-1 font-serif italic text-xs text-[var(--color-ink-black)]/85">
                  Grand Lumiere · Metro · Arcade
                </p>
              </div>
            </Sticker>
          </div>
        </motion.div>
      </Container>
    </section>
  );
}
