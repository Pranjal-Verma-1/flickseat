import { useParams } from 'react-router-dom';
import { Container } from '../components/ui/Container';
import { PaperTexture } from '../components/brand/PaperTexture';
import { CinemaBreadcrumbs } from '../components/cinema-detail/CinemaBreadcrumbs';
import { CinemaDetailHero } from '../components/cinema-detail/CinemaDetailHero';
import { CinemaScreeningsSection } from '../components/cinema-detail/CinemaScreeningsSection';
import { CinemaNotFoundState } from '../components/cinema-detail/CinemaNotFoundState';
import { DiscoveryErrorCard } from '../components/discovery/DiscoveryStatusCard';
import { DetailPageSkeleton } from '../components/discovery/DiscoverySkeletons';
import { useDiscoveryQuery } from '../hooks/useDiscovery';
import { discoveryClient } from '../lib/discoveryClient';
import { usePageTitle } from '../lib/usePageTitle';

export function CinemaDetailPage() {
  const { slug } = useParams();
  const normalizedSlug = slug?.trim() ?? '';

  const {
    data: cinema,
    isLoading,
    error,
    retry,
  } = useDiscoveryQuery(
    (signal) => discoveryClient.getCinemaBySlug(normalizedSlug, signal),
    [normalizedSlug],
    { enabled: normalizedSlug.length > 0, resetKey: normalizedSlug },
  );

  usePageTitle(
    cinema
      ? `${cinema.name} — Cinema Programme`
      : error?.code === 'NOT_FOUND' || normalizedSlug.length === 0
        ? 'Venue Not Found'
        : 'Loading Venue…',
  );

  return (
    <div className="relative pt-6 pb-16 sm:pt-8 sm:pb-20 overflow-hidden">
      <PaperTexture variant="cream" />

      <Container className="relative z-10">
        {normalizedSlug.length === 0 || error?.code === 'NOT_FOUND' ? (
          <CinemaNotFoundState slug={slug} />
        ) : error ? (
          <DiscoveryErrorCard
            error={error}
            contextLabel="Cinema Details API"
            onRetry={retry}
            secondaryAction={{ label: 'Explore all cinemas', to: '/cinemas' }}
          />
        ) : isLoading || !cinema ? (
          <DetailPageSkeleton label="Loading cinema details" />
        ) : (
          <div className="space-y-10 sm:space-y-14">
            <div>
              <CinemaBreadcrumbs cinemaName={cinema.name} cinemaSlug={cinema.slug} />
              <CinemaDetailHero cinema={cinema} />
            </div>

            <CinemaScreeningsSection cinema={cinema} />
          </div>
        )}
      </Container>
    </div>
  );
}
