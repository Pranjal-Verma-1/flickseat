import { ArrowLeftRight, Calendar, Clock, Film, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../ui/Button';
import { Sticker } from '../ui/Sticker';
import { MoviePoster } from '../movies/MoviePoster';
import type { IstDateOption } from '../../types/discovery';
import type { DemoCinema } from '../../data/cinemas';
import type { MovieListing } from '../../data/movies';
import type { DemoShowtime } from '../../data/showtimes';

interface BookingScreeningHeaderProps {
  movie: MovieListing;
  cinema: DemoCinema;
  showtime: DemoShowtime;
  dateMeta?: IstDateOption;
  auditoriumName: string;
  availableSeats: number;
  totalSeats: number;
}

export function BookingScreeningHeader({
  movie,
  cinema,
  showtime,
  dateMeta,
  auditoriumName,
  availableSeats,
  totalSeats,
}: BookingScreeningHeaderProps) {
  const dateDisplay = dateMeta
    ? `${dateMeta.relativeLabel ? `${dateMeta.relativeLabel} · ` : ''}${dateMeta.fullLabel}`
    : showtime.dateKey;

  return (
    <header className="mb-4 sm:mb-7">
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 mb-2 sm:mb-3">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
          Live Database Seat Inventory · Local Demo Selection (Max 6)
        </p>
        <Sticker tone="lavender" shape="stamp" rotation={-1}>
          {showtime.availability === 'filling-fast' ? 'Filling fast' : 'Seats open'}
        </Sticker>
      </div>

      <h1 className="text-[length:var(--text-3xl)] sm:text-[length:var(--text-4xl)] font-medium tracking-[-0.03em] leading-[1.05] text-[#202020] mb-3.5 sm:mb-5">
        Find your perfect seat.
      </h1>

      <div className="bg-white border border-[#202020]/15 rounded-2xl p-3.5 sm:p-5 shadow-[0_6px_20px_rgba(32,32,32,0.05)]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 sm:gap-4 min-w-0">
            <Link
              to={`/movies/${movie.slug}`}
              className="shrink-0 block w-14 sm:w-16 aspect-[2/3] rounded-lg overflow-hidden border border-[#202020]/15 bg-[#202020] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#202020]"
            >
              <MoviePoster
                slug={movie.slug}
                src={movie.posterUrl}
                alt={`${movie.title} poster`}
                title={movie.title}
                eager
                compact
              />
            </Link>

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  to={`/movies/${movie.slug}`}
                  className="text-lg sm:text-xl font-bold tracking-tight text-[#202020] hover:underline underline-offset-4"
                >
                  {movie.title}
                </Link>
                <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider rounded bg-[#F5F1E9] border border-[#202020]/15 text-[#202020]">
                  {movie.ageRating}
                </span>
                <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider rounded bg-[#FFF43B] border border-[#202020]/30 text-[#202020]">
                  {showtime.format}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#202020]">
                  <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <Link
                    to={`/cinemas/${cinema.slug}`}
                    className="hover:underline underline-offset-4"
                  >
                    {cinema.name}
                  </Link>
                  <span className="text-[var(--text-secondary)] font-normal">· {auditoriumName}</span>
                </span>

                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {dateDisplay}
                </span>

                <span className="inline-flex items-center gap-1.5 font-semibold text-[#202020]">
                  <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {showtime.timeLabel} IST
                </span>

                <span className="inline-flex items-center gap-1.5">
                  <Film className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {showtime.language} · {availableSeats}/{totalSeats} seats open
                </span>
              </div>
            </div>
          </div>

          <div className="shrink-0 flex flex-wrap items-center gap-2">
            <Button
              to={`/movies/${movie.slug}?date=${showtime.dateKey}#showtimes`}
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />}
            >
              Change showtime
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}
