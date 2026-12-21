import { Link } from 'react-router-dom';
import { MapPin, Ticket } from 'lucide-react';
import { motion } from 'motion/react';
import { Button } from '../ui/Button';
import type { CinemaSummary } from '../../types/discovery';
import { EDITORIAL_EASE } from '../../lib/motion';

interface CinemaCatalogCardProps {
  cinema: CinemaSummary;
}

export function CinemaCatalogCard({ cinema }: CinemaCatalogCardProps) {
  return (
    <motion.article
      initial={{ opacity: 0.96, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: EDITORIAL_EASE }}
      className="group h-full flex flex-col justify-between rounded-[16px] border border-[var(--border-subtle)] bg-white p-3.5 sm:p-4 shadow-[var(--shadow-paper-sm)] transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-1 hover:shadow-[var(--shadow-paper-md)] hover:border-[var(--color-ink-black)]/35"
    >
      <div>
        <Link
          to={`/cinemas/${cinema.slug}`}
          className="block overflow-hidden rounded-[12px] border border-[var(--border-subtle)] bg-[var(--color-warm-cream)]"
        >
          <img
            src={cinema.illustrationUrl}
            alt={cinema.illustrationAlt}
            width={800}
            height={500}
            loading="eager"
            className="block w-full aspect-[16/10] object-cover transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.025]"
          />
        </Link>

        <div className="mt-4 px-0.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--color-warm-cream)] px-2 py-0.5 text-[0.6875rem] font-extrabold uppercase tracking-[0.05em] text-[var(--color-ink-black)]">
              <MapPin className="h-3 w-3" aria-hidden="true" />
              {cinema.area}
            </span>

            <span className="inline-flex items-center gap-1 rounded border border-[var(--color-ink-black)]/15 bg-[var(--color-lime-green)]/45 px-2 py-0.5 text-[0.6875rem] font-extrabold text-[var(--color-ink-black)]">
              <Ticket className="h-3 w-3" aria-hidden="true" />
              {cinema.todayShowtimeCount} today ({cinema.todayBookableCount} open)
            </span>
          </div>

          <div>
            <h2 className="text-xl font-extrabold leading-tight tracking-[-0.02em] text-[var(--color-ink-black)]">
              <Link to={`/cinemas/${cinema.slug}`} className="hover:underline underline-offset-4">
                {cinema.name}
              </Link>
            </h2>
            <p className="mt-1.5 font-serif text-sm leading-relaxed text-[var(--text-secondary)]">
              {cinema.shortDescription}
            </p>
            <p className="mt-2 text-xs font-bold text-[#202020]">
              {cinema.todayStartingPriceInr !== null ? (
                <span>From ₹{cinema.todayStartingPriceInr} today</span>
              ) : (
                <span className="text-[var(--text-muted)] font-semibold">
                  No bookable slots open today
                </span>
              )}
            </p>
          </div>

          {/* Supported Formats */}
          <div className="flex flex-wrap items-center gap-1.5">
            {cinema.supportedFormats.map((format) => (
              <span
                key={format}
                className="rounded border border-[var(--border-strong)] bg-white px-2 py-0.5 text-[0.6875rem] font-extrabold text-[var(--color-ink-black)]"
              >
                {format}
              </span>
            ))}
          </div>

          {/* Selected Amenities */}
          <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-medium text-[var(--text-muted)]">
            {cinema.amenities.slice(0, 3).map((amenity) => (
              <li key={amenity} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[var(--color-ink-black)]/40" />
                {amenity}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-dashed border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <Button
          to={`/cinemas/${cinema.slug}`}
          variant="yellow"
          size="sm"
          fullWidth
          className="min-h-11 font-bold"
        >
          View cinema
        </Button>
        <Button
          to={`/cinemas/${cinema.slug}#screenings`}
          variant="outline"
          size="sm"
          fullWidth
          className="min-h-11 font-semibold"
        >
          Explore showtimes
        </Button>
      </div>
    </motion.article>
  );
}
