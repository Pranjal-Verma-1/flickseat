import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Layers } from 'lucide-react';
import { motion } from 'motion/react';
import { Container } from '../components/ui/Container';
import { TicketCard } from '../components/ui/TicketCard';
import { Button } from '../components/ui/Button';
import { Sticker } from '../components/ui/Sticker';
import { PaperTexture } from '../components/brand/PaperTexture';
import { revealUp } from '../lib/motion';

interface PlaceholderShellProps {
  routePath: string;
  title: string;
  summary: string;
  phaseNote: string;
  stickerText?: string;
  children?: ReactNode;
}

export function PlaceholderShell({
  routePath,
  title,
  summary,
  phaseNote,
  stickerText = 'Phase 1 Placeholder',
  children,
}: PlaceholderShellProps) {
  return (
    <div className="relative py-12 sm:py-16 lg:py-20 overflow-hidden">
      <PaperTexture variant="cream" />

      <Container size="narrow" className="relative z-10">
        <motion.div variants={revealUp} initial="hidden" animate="visible">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-white px-3.5 py-1 text-xs font-bold tracking-[0.04em] uppercase text-[var(--color-ink-black)]">
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Route: {routePath}
            </span>

            <Sticker tone="lavender" shape="stamp" rotation={3} className="hidden sm:inline-block">
              <span className="text-xs font-extrabold uppercase tracking-[0.04em]">
                {stickerText}
              </span>
            </Sticker>
          </div>

          <TicketCard
            variant="sides"
            tone="white"
            elevated
            stub={
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <p className="text-sm text-[var(--text-muted)]">
                  Scheduled for upcoming phase — no mock reservations or backend logic active here yet.
                </p>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <Button to="/" variant="outline" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />}>
                    Lobby
                  </Button>
                  {import.meta.env.DEV && (
                    <Button to="/design-system" variant="yellow" size="sm">
                      Design System
                    </Button>
                  )}
                </div>
              </div>
            }
          >
            <div className="space-y-4">
              <h1 className="text-[length:var(--text-h1)] font-extrabold leading-[1.06] tracking-[var(--tracking-display)] text-[var(--color-ink-black)]">
                {title}
              </h1>

              <p className="font-serif text-[length:var(--text-lead)] leading-relaxed text-[var(--text-secondary)] max-w-[58ch]">
                {summary}
              </p>

              <div className="rounded-[10px] bg-[var(--color-warm-cream)] border border-[var(--border-subtle)] p-4 sm:p-5">
                <p className="text-xs font-extrabold uppercase tracking-[0.06em] text-[var(--color-ink-black)]">
                  Phase 1 Architectural Boundary
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  {phaseNote}
                </p>
              </div>

              {children && <div className="pt-2">{children}</div>}
            </div>
          </TicketCard>

          <p className="mt-6 text-center text-sm text-[var(--text-muted)]">
            Need to explore the programme?{' '}
            <Link to="/movies/last-matinee" className="font-semibold text-[var(--color-ink-black)] underline underline-offset-4">
              Browse film details
            </Link>{' '}
            ·{' '}
            <Link to="/cinemas/grand-lumiere" className="font-semibold text-[var(--color-ink-black)] underline underline-offset-4">
              Explore cinema halls
            </Link>
          </p>
        </motion.div>
      </Container>
    </div>
  );
}
