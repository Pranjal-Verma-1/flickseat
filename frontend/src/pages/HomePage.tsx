import { HeroSection } from '../components/home/HeroSection';
import { CinematicShowcase } from '../components/home/CinematicShowcase';
import { NowShowingSection } from '../components/home/NowShowingSection';
import { BookingExperienceSection } from '../components/home/BookingExperienceSection';
import { HowItWorksSection } from '../components/home/HowItWorksSection';
import { ComingSoonSection } from '../components/home/ComingSoonSection';
import { FAQSection } from '../components/home/FAQSection';
import { FinalCTASection } from '../components/home/FinalCTASection';
import { useDiscoveryQuery } from '../hooks/useDiscovery';
import { discoveryClient } from '../lib/discoveryClient';
import { usePageTitle } from '../lib/usePageTitle';

export function HomePage() {
  usePageTitle('Your seat. Your story.');

  const { data: movieCatalog, isLoading, error, retry } = useDiscoveryQuery(
    (signal) => discoveryClient.listMovies({}, signal),
    [],
  );

  const movies = movieCatalog?.movies ?? [];
  const nowShowing = movies.filter((m) => m.releaseStatus === 'now-showing');
  const comingSoon = movies.filter((m) => m.releaseStatus === 'coming-soon');
  const firstBookableShowtimeId =
    nowShowing.find((m) => m.firstBookableShowtimeId !== null)?.firstBookableShowtimeId ?? null;

  return (
    <div className="relative">
      <HeroSection />
      <CinematicShowcase />
      <NowShowingSection
        movies={nowShowing}
        isLoading={isLoading}
        error={error}
        onRetry={retry}
      />
      <BookingExperienceSection firstBookableShowtimeId={firstBookableShowtimeId} />
      <HowItWorksSection />
      <ComingSoonSection
        movies={comingSoon}
        isLoading={isLoading}
        error={error}
        onRetry={retry}
      />
      <FAQSection />
      <FinalCTASection />
    </div>
  );
}
