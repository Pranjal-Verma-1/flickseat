import type { ReactNode } from 'react';
import { AnnouncementBar } from './AnnouncementBar';
import { Navbar } from './Navbar';
import { Footer } from './Footer';

interface PageShellProps {
  children: ReactNode;
  hideFooter?: boolean;
}

export function PageShell({ children, hideFooter = false }: PageShellProps) {
  return (
    <div className="min-h-dvh flex flex-col bg-[var(--surface-page)] paper-surface-texture">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <AnnouncementBar />
      <Navbar />

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {children}
      </main>

      {!hideFooter && <Footer />}
    </div>
  );
}
