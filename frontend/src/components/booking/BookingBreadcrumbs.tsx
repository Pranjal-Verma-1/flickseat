import { Link } from 'react-router-dom';

interface BookingBreadcrumbsProps {
  movieTitle?: string;
  movieSlug?: string;
  currentLabel?: string;
  seatsLink?: string;
}

export function BookingBreadcrumbs({
  movieTitle,
  movieSlug,
  currentLabel = 'Select seats',
  seatsLink,
}: BookingBreadcrumbsProps) {
  return (
    <nav aria-label="Breadcrumbs" className="mb-3 sm:mb-5 print-hidden">
      <ol className="breadcrumb-list flex flex-wrap items-center gap-2 text-xs sm:text-sm">
        <li>
          <Link
            to="/"
            className="font-medium text-[var(--text-secondary)] underline-offset-4 hover:text-[var(--color-ink-black)] hover:underline transition-colors"
          >
            Home
          </Link>
        </li>
        <li>
          <Link
            to="/movies"
            className="font-medium text-[var(--text-secondary)] underline-offset-4 hover:text-[var(--color-ink-black)] hover:underline transition-colors"
          >
            Movies
          </Link>
        </li>
        {movieTitle && movieSlug ? (
          <li>
            <Link
              to={`/movies/${movieSlug}`}
              className="font-medium text-[var(--text-secondary)] underline-offset-4 hover:text-[var(--color-ink-black)] hover:underline transition-colors"
            >
              {movieTitle}
            </Link>
          </li>
        ) : null}
        {seatsLink ? (
          <li>
            <Link
              to={seatsLink}
              className="font-medium text-[var(--text-secondary)] underline-offset-4 hover:text-[var(--color-ink-black)] hover:underline transition-colors"
            >
              Select seats
            </Link>
          </li>
        ) : null}
        <li>
          <span
            aria-current="page"
            className="font-bold text-[var(--color-ink-black)] underline decoration-2 decoration-[var(--color-ink-black)]/40 underline-offset-4"
          >
            {currentLabel}
          </span>
        </li>
      </ol>
    </nav>
  );
}
