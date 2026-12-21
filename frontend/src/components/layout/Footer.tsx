import { Link } from 'react-router-dom';
import { BrandLogo } from '../brand/BrandLogo';
import { Container } from '../ui/Container';

const FOOTER_GROUPS = [
  {
    heading: 'Cinema',
    links: [
      { label: 'Movies', to: '/movies' },
      { label: 'Cinemas', to: '/cinemas' },
      { label: 'How it works', to: '/how-it-works' },
    ],
  },
  {
    heading: 'Passes',
    links: [
      { label: 'My Bookings', to: '/my-bookings' },
      { label: 'Login', to: '/login' },
      { label: 'Register', to: '/register' },
    ],
  },
  {
    heading: 'Explore',
    links: [
      { label: 'Home', to: '/' },
      { label: 'Now Showing', to: '/movies?tab=now-showing' },
      { label: 'Coming Soon', to: '/movies?tab=coming-soon' },
    ],
  },
] as const;

const DEV_ONLY_LINKS = import.meta.env.DEV
  ? [
      { label: 'Design System', to: '/design-system' },
      { label: 'Admin Portal', to: '/admin' },
      { label: '404 Screen', to: '/missing-screen' },
    ]
  : [];

export function Footer() {
  return (
    <footer className="mt-10 sm:mt-14 pb-8">
      <Container>
        <div className="ticket-shadow-wrap">
          <div className="ticket-mask-corners ticket-mask-corners-sm bg-white px-6 pt-10 pb-6 sm:px-10 sm:pt-12 sm:pb-8">
            <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
              {/* Brand Column */}
              <div className="md:col-span-5 flex flex-col justify-between gap-6">
                <div>
                  <Link to="/" aria-label="FlickSeat home" className="inline-flex min-h-11 items-center">
                    <BrandLogo size="lg" theme="dark" showTagline />
                  </Link>
                  <p className="mt-4 max-w-sm font-serif text-[0.975rem] leading-relaxed text-[var(--text-secondary)]">
                    An independent cinema reservation experience crafted around tactile paper
                    geometry, clear seating sightlines, and unhurried editorial design.
                  </p>
                </div>

                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Independent Cinema Programme · Local Demo Preview
                </p>
              </div>

              {/* Links Columns */}
              <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8">
                {FOOTER_GROUPS.map((group) => (
                  <div key={group.heading}>
                    <h2 className="text-sm font-extrabold uppercase tracking-[0.06em] text-[var(--color-ink-black)]">
                      {group.heading}
                    </h2>
                    <ul className="mt-2 space-y-0.5">
                      {group.links.map((link) => (
                        <li key={link.to}>
                          <Link
                            to={link.to}
                            className="inline-flex min-h-11 items-center text-[0.9375rem] font-medium text-[var(--text-secondary)] hover:text-[var(--color-ink-black)] hover:underline underline-offset-4 transition-colors"
                          >
                            {link.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-10 pt-6 border-t border-dashed border-[var(--border-strong)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-sm text-[var(--text-muted)]">
              <span>© {new Date().getFullYear()} FlickSeat. Demo cinema catalog &amp; seat preview.</span>
              <span className="font-serif italic">Your seat. Your story.</span>
            </div>

            {/* OMDb API Attribution (CC BY-NC 4.0 non-commercial portfolio use) */}
            <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row items-start sm:items-center gap-3 text-xs text-[var(--text-muted)]">
              <a
                href="https://www.omdbapi.com/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="OMDb API — The Open Movie Database"
                className="inline-flex shrink-0 items-center rounded bg-[#202020] px-2.5 py-1 text-[10px] font-extrabold tracking-[0.12em] text-[#FFF43B] hover:opacity-90 transition-opacity"
              >
                OMDb
              </a>
              <p className="leading-relaxed">
                Movie metadata sourced via the OMDb API under{' '}
                <a
                  href="https://creativecommons.org/licenses/by-nc/4.0/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-2 hover:text-[var(--color-ink-black)]"
                >
                  CC BY-NC 4.0
                </a>
                . Not endorsed by or affiliated with IMDb.
              </p>
            </div>

            {DEV_ONLY_LINKS.length > 0 ? (
              <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--text-muted)]">
                <span className="font-bold uppercase tracking-[0.08em] text-[10px]">
                  Dev preview links:
                </span>
                {DEV_ONLY_LINKS.map((link) => (
                  <Link
                    key={link.to}
                    to={link.to}
                    className="hover:text-[var(--color-ink-black)] hover:underline underline-offset-4 transition-colors"
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            ) : null}

            {/* Oversized Editorial Wordmark Ending */}
            <div
              aria-hidden="true"
              className="mt-6 pt-4 overflow-hidden select-none text-center"
            >
              <p className="text-[clamp(3.25rem,13.5vw,10.5rem)] font-extrabold leading-[0.86] tracking-[-0.04em] text-[var(--color-ink-black)]">
                FlickSeat<span className="text-[var(--color-cinema-yellow)] drop-shadow-[0_2px_0_var(--color-ink-black)]">.</span>
              </p>
            </div>
          </div>
        </div>
      </Container>
    </footer>
  );
}
