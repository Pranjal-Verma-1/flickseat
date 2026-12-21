import { Link } from 'react-router-dom';

interface CinemaBreadcrumbsProps {
  cinemaName: string;
  cinemaSlug: string;
}

export function CinemaBreadcrumbs({ cinemaName, cinemaSlug }: CinemaBreadcrumbsProps) {
  return (
    <nav aria-label="Breadcrumbs" className="mb-6">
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
            to="/cinemas"
            className="font-medium text-[var(--text-secondary)] underline-offset-4 hover:text-[var(--color-ink-black)] hover:underline transition-colors"
          >
            Cinemas
          </Link>
        </li>
        <li>
          <Link
            to={`/cinemas/${cinemaSlug}`}
            aria-current="page"
            className="font-bold text-[var(--color-ink-black)] underline decoration-2 decoration-[var(--color-ink-black)]/40 underline-offset-4"
          >
            {cinemaName}
          </Link>
        </li>
      </ol>
    </nav>
  );
}
