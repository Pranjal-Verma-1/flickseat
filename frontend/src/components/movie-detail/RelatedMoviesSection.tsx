import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { SectionHeading } from '../ui/SectionHeading';
import { MovieCatalogCard } from '../movies/MovieCatalogCard';
import { DiscoveryErrorCard } from '../discovery/DiscoveryStatusCard';
import { MovieGridSkeleton } from '../discovery/DiscoverySkeletons';
import { useDiscoveryQuery } from '../../hooks/useDiscovery';
import { selectRelatedMovies } from '../../lib/discoveryAdapters';
import { discoveryClient } from '../../lib/discoveryClient';
import type { MovieDetail } from '../../types/discovery';

interface RelatedMoviesSectionProps {
  currentMovie: MovieDetail;
}

export function RelatedMoviesSection({ currentMovie }: RelatedMoviesSectionProps) {
  const { data, isLoading, error, retry } = useDiscoveryQuery(
    (signal) => discoveryClient.listMovies({}, signal),
    [currentMovie.id],
    { resetKey: currentMovie.id },
  );

  const related = data ? selectRelatedMovies(currentMovie, data.movies, 4) : [];

  return (
    <section
      aria-labelledby="related-movies-heading"
      className="pt-12 sm:pt-16 border-t border-dashed border-[var(--border-strong)]"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <SectionHeading
          id="related-movies-heading"
          title="Another story worth watching."
          description="Companion titles from the live FlickSeat programme."
        />

        <Link
          to="/movies"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-[var(--color-ink-black)] underline underline-offset-4 hover:opacity-75 transition-opacity shrink-0"
        >
          <span>Full programme</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-8">
        {error ? (
          <DiscoveryErrorCard
            error={error}
            contextLabel="Related Programme"
            onRetry={retry}
          />
        ) : isLoading && !data ? (
          <MovieGridSkeleton count={4} showColdStartNotice={false} />
        ) : related.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-6 items-stretch">
            {related.map((movie) => (
              <MovieCatalogCard key={movie.id} movie={movie} headingLevel="h3" />
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
