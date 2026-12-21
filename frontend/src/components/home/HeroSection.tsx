import { motion } from 'motion/react';
import { Container } from '../ui/Container';
import { Button } from '../ui/Button';
import { EDITORIAL_EASE } from '../../lib/motion';

export function HeroSection() {
  return (
    <section className="relative pt-7 pb-8 sm:pt-10 sm:pb-10 lg:pt-12 lg:pb-10">
      <Container>
        <motion.div
          initial={{ y: 10 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.48, ease: EDITORIAL_EASE }}
          className="mx-auto max-w-4xl text-center flex flex-col items-center"
        >
          <h1 className="text-[length:var(--text-display)] font-medium leading-[1.06] tracking-[var(--tracking-display)] text-[var(--color-ink-black)]">
            <span className="sm:block">Life happens.</span>{' '}
            <span className="sm:block">Movies make it</span>{' '}
            <span className="sm:block">better.</span>
          </h1>

          <p className="mt-5 sm:mt-6 font-serif text-[length:var(--text-lead)] leading-[1.58] text-[var(--text-secondary)] max-w-[52ch]">
            From the first frame to the final credits. Find your movie, choose your seat and make
            tonight a story worth telling.
          </p>

          <div className="mt-7 sm:mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button to="/movies" variant="primary" size="lg" className="min-h-12 px-6">
              Explore movies
            </Button>
            <a
              href="#how-it-works"
              className="inline-flex min-h-12 items-center justify-center rounded-[12px] border border-[var(--border-strong)] bg-white px-6 py-3 text-base font-semibold tracking-[-0.01em] text-[var(--color-ink-black)] transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-px hover:border-[var(--color-ink-black)] hover:bg-[var(--color-warm-cream)] active:translate-y-0"
            >
              See how it works
            </a>
          </div>
        </motion.div>
      </Container>
    </section>
  );
}
