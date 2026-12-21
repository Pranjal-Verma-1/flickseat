import { useParams } from 'react-router-dom';
import { Container } from '../components/ui/Container';
import { PaperTexture } from '../components/brand/PaperTexture';
import { MovieBreadcrumbs } from '../components/movie-detail/MovieBreadcrumbs';
import { MovieDetailHero } from '../components/movie-detail/MovieDetailHero';
import { ShowtimeDiscoverySection } from '../components/movie-detail/ShowtimeDiscoverySection';
import { ComingSoonPanel } from '../components/movie-detail/ComingSoonPanel';
import { RelatedMoviesSection } from '../components/movie-detail/RelatedMoviesSection';
import { MovieNotFoundState } from '../components/movie-detail/MovieNotFoundState';
import { DiscoveryErrorCard } from '../components/discovery/DiscoveryStatusCard';
import { DetailPageSkeleton } from '../components/discovery/DiscoverySkeletons';
import { useDiscoveryQuery } from '../hooks/useDiscovery';
import { discoveryClient } from '../lib/discoveryClient';
import { usePageTitle } from '../lib/usePageTitle';

export function MovieDetailPage() {
  const { slug } = useParams();
  const normalizedSlug = slug?.trim() ?? '';

  const {
    data: movie,
    isLoading,
    error,
    retry,
  } = useDiscoveryQuery(
    (signal) => discoveryClient.getMovieBySlug(normalizedSlug, signal),
    [normalizedSlug],
    { enabled: normalizedSlug.length > 0, resetKey: normalizedSlug },
  );

  usePageTitle(
    movie
      ? `${movie.title} — Programme`
      : error?.code === 'NOT_FOUND' || normalizedSlug.length === 0
        ? 'Reel Not Found'
        : 'Loading Programme…',
  );

  return (
    <div className="relative pt-6 pb-16 sm:pt-8 sm:pb-20 overflow-hidden">
      <PaperTexture variant="cream" />

      <Container className="relative z-10">
        {normalizedSlug.length === 0 || error?.code === 'NOT_FOUND' ? (
          <MovieNotFoundState slug={slug} />
        ) : error ? (
          <DiscoveryErrorCard
            error={error}
            contextLabel="Movie Details API"
            onRetry={retry}
            secondaryAction={{ label: 'Browse movies', to: '/movies' }}
          />
        ) : isLoading || !movie ? (
          <DetailPageSkeleton label="Loading movie details" />
        ) : (
          <div className="space-y-10 sm:space-y-14">
            <div>
              <MovieBreadcrumbs movieTitle={movie.title} movieSlug={movie.slug} />
              <MovieDetailHero movie={movie} />
            </div>

            {movie.releaseStatus === 'now-showing' ? (
              <ShowtimeDiscoverySection movie={movie} />
            ) : (
              <ComingSoonPanel movie={movie} />
            )}

            <RelatedMoviesSection currentMovie={movie} />
          </div>
        )}
      </Container>
    </div>
  );
}
