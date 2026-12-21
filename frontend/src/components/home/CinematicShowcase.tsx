import { motion } from 'motion/react';
import { Container } from '../ui/Container';
import { Sticker } from '../ui/Sticker';
import { BrandLogo } from '../brand/BrandLogo';
import { SeatPreview } from './SeatPreview';
import { EDITORIAL_EASE } from '../../lib/motion';

export function CinematicShowcase() {
  return (
    <section
      aria-label="FlickSeat interactive cinema showcase"
      className="pb-16 sm:pb-24"
    >
      <Container>
        <motion.div
          initial={{ opacity: 0.92, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: EDITORIAL_EASE }}
          className="relative overflow-hidden rounded-[18px] border border-[var(--border-subtle)] bg-[var(--color-paper-beige)] px-5 py-7 sm:px-10 sm:py-11 lg:px-12 lg:py-12 shadow-[var(--shadow-paper-lg)]"
        >
          {/* Original Vector Paper Collage Backdrop */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1200 680"
            preserveAspectRatio="xMidYMid slice"
            className="pointer-events-none absolute inset-0 h-full w-full select-none"
            fill="none"
          >
            <path
              d="M-60 40C160 -10 290 160 470 90C650 20 790 -40 1010 30C1120 65 1200 40 1260 10V-40H-60V40Z"
              fill="#F5F1E9"
              opacity="0.72"
            />
            <path
              d="M1240 520C1020 450 860 660 620 590C380 520 240 690 -40 600V720H1240V520Z"
              fill="#D8CEBC"
              opacity="0.65"
            />
            <circle cx="1070" cy="145" r="130" fill="#FFF43B" opacity="0.22" />
          </svg>

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center">
            {/* Left Art-Directed Editorial Typography & Overlapping Poster Collage */}
            <div className="lg:col-span-6 flex flex-col items-start">
              <div className="flex w-full items-start justify-between gap-4">
                <BrandLogo size="sm" theme="dark" />

                <Sticker tone="lavender" shape="stamp" rotation={4} className="shrink-0">
                  <span className="text-xs sm:text-sm font-extrabold">Movie night!</span>
                </Sticker>
              </div>

              <h2 className="mt-5 text-[clamp(2.25rem,4.6vw,4.15rem)] font-extrabold uppercase leading-[0.94] tracking-[-0.035em] text-[var(--color-ink-black)]">
                The big screen is back.
              </h2>

              <p className="mt-3 font-serif italic text-base sm:text-lg text-[var(--color-ink-soft)]">
                Pick your film, claim your row, skip the box-office queue.
              </p>

              {/* Overlapping Poster + Yellow Ticket Composition */}
              <div className="mt-7 flex flex-wrap sm:flex-nowrap items-end gap-4 sm:gap-5 w-full">
                {/* Rotated Film Poster Specimen */}
                <div className="ticket-shadow-wrap w-36 sm:w-44 shrink-0 sm:-rotate-2 transition-transform duration-300 hover:rotate-0">
                  <div className="overflow-hidden rounded-[12px] border-2 border-[var(--color-ink-black)] bg-[var(--color-ink-black)]">
                    <img
                      src="/posters/last-matinee.svg"
                      alt="Last Matinee — fictional 70mm archive screening demo poster"
                      width={600}
                      height={840}
                      loading="eager"
                      className="block w-full aspect-[5/7] object-cover"
                    />
                  </div>
                </div>

                {/* Overlapping Cinema Yellow Ticket Stub */}
                <div className="sm:-ml-8 sm:mb-4 z-10 flex-1 min-w-[190px] max-w-[260px]">
                  <Sticker tone="yellow" shape="ticket" rotation={-3} className="w-full">
                    <div className="text-left px-1 py-0.5">
                      <p className="text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-[var(--color-ink-black)]/70">
                        Admit Two · Demo Pass
                      </p>
                      <p className="mt-1 text-2xl font-extrabold tracking-[-0.03em] leading-none">
                        Row C · 19:30
                      </p>
                      <p className="mt-1.5 font-serif text-xs text-[var(--color-ink-black)]/85">
                        Screen 04 · Grand Lumiere
                      </p>
                    </div>
                  </Sticker>
                </div>
              </div>
            </div>

            {/* Right Interactive Seat Selection Preview */}
            <div className="lg:col-span-6 lg:rotate-[1.1deg] transition-transform duration-300 lg:hover:rotate-0">
              <SeatPreview />
            </div>
          </div>
        </motion.div>
      </Container>
    </section>
  );
}
