import { ArrowDown, ArrowLeft, Film, MapPin } from 'lucide-react';
import { motion } from 'motion/react';
import { Button } from '../ui/Button';
import { Sticker } from '../ui/Sticker';
import type { CinemaDetail } from '../../types/discovery';
import { EDITORIAL_EASE } from '../../lib/motion';

interface CinemaDetailHeroProps {
  cinema: CinemaDetail;
}

export function CinemaDetailHero({ cinema }: CinemaDetailHeroProps) {
  return (
    <motion.section
      aria-labelledby="cinema-detail-title"
      initial={{ y: 8 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.42, ease: EDITORIAL_EASE }}
      className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 lg:gap-10 items-start"
    >
      {/* Left Architectural Illustration */}
      <div className="md:col-span-5">
        <div className="relative">
          <div className="ticket-shadow-wrap--elevated overflow-hidden rounded-[16px] border-2 border-[var(--color-ink-black)] bg-white">
            <img
              src={cinema.illustrationUrl}
              alt={cinema.illustrationAlt}
              width={800}
              height={500}
              loading="eager"
              className="block w-full aspect-[16/10] max-h-[210px] sm:max-h-none object-cover"
            />
          </div>

          <div className="hidden sm:block absolute -right-3 -bottom-3 z-10">
            <Sticker tone="yellow" shape="stamp" rotation={-3}>
              <span className="text-[0.6875rem] font-extrabold uppercase tracking-[0.05em]">
                {cinema.area}
              </span>
            </Sticker>
          </div>
        </div>
      </div>

      {/* Right Venue Info */}
      <div className="md:col-span-7 space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded border border-[var(--color-ink-black)]/20 bg-[var(--color-lavender)]/45 px-2.5 py-1 text-xs font-extrabold uppercase tracking-[0.06em] text-[var(--color-ink-black)]">
            Independent Venue
          </span>
          <span className="sm:hidden inline-flex items-center gap-1 rounded border border-[var(--color-ink-black)]/20 bg-[#FFF43B] px-2.5 py-1 text-xs font-extrabold uppercase tracking-[0.06em] text-[var(--color-ink-black)]">
            {cinema.area}
          </span>

          {cinema.supportedFormats.map((format) => (
            <span
              key={format}
              className="inline-block rounded border border-[var(--border-strong)] bg-white px-2.5 py-1 text-xs font-extrabold text-[var(--color-ink-black)]"
            >
              {format}
            </span>
          ))}
        </div>

        <div>
          <h1
            id="cinema-detail-title"
            className="text-[length:var(--text-h1)] font-extrabold leading-[1.03] tracking-[var(--tracking-display)] text-[var(--color-ink-black)]"
          >
            {cinema.name}
          </h1>
          <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-[var(--text-secondary)]">
            <MapPin className="h-4 w-4 shrink-0 text-[var(--color-ink-black)]" aria-hidden="true" />
            <span>{cinema.address}</span>
          </p>
        </div>

        <p className="font-serif text-[length:var(--text-lead)] leading-[1.6] text-[var(--text-secondary)] max-w-[60ch]">
          {cinema.description}
        </p>

        {/* Auditorium Geometry & Amenities Box */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-[12px] border border-dashed border-[var(--border-strong)] bg-white p-4 sm:p-5 shadow-[var(--shadow-paper-sm)]">
          <div>
            <p className="flex items-center gap-1.5 text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-[var(--text-muted)]">
              <Film className="h-3.5 w-3.5" aria-hidden="true" />
              Screening Rooms ({cinema.auditoriums.length})
            </p>
            {cinema.auditoriums.length > 0 ? (
              <ul className="mt-1.5 space-y-1.5 text-xs sm:text-sm text-[var(--color-ink-black)]">
                {cinema.auditoriums.map((auditorium) => (
                  <li key={auditorium.code} className="leading-snug">
                    <span className="font-bold">{auditorium.name}</span>{' '}
                    <span className="text-[var(--text-secondary)]">
                      · {auditorium.estimatedSeats} seats ({auditorium.totalRows}×{auditorium.seatsPerRow}) ·{' '}
                      {auditorium.supportedFormats.join(', ')}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm font-bold text-[var(--color-ink-black)]">
                {cinema.screenSummary}
              </p>
            )}
          </div>

          <div>
            <p className="text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Venue Amenities
            </p>
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {cinema.amenities.map((amenity) => (
                <li
                  key={amenity}
                  className="rounded border border-[var(--border-subtle)] bg-[var(--color-warm-cream)] px-2 py-0.5 text-xs font-semibold text-[var(--color-ink-black)]"
                >
                  {amenity}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-1">
          <a
            href="#screenings"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[12px] border border-[var(--color-ink-black)]/15 bg-[var(--color-cinema-yellow)] px-6 py-3 text-base font-bold tracking-[-0.01em] text-[var(--color-ink-black)] transition-[background-color,border-color,transform] duration-150 hover:-translate-y-px hover:bg-[var(--color-cinema-yellow-hover)] hover:border-[var(--color-ink-black)]/35 active:translate-y-0"
          >
            <span>Explore screenings</span>
            <ArrowDown className="h-4 w-4" aria-hidden="true" />
          </a>

          <Button
            to="/cinemas"
            variant="outline"
            size="lg"
            className="w-full sm:w-auto"
            leftIcon={<ArrowLeft className="h-4 w-4" />}
          >
            All cinemas
          </Button>
        </div>
      </div>
    </motion.section>
  );
}
