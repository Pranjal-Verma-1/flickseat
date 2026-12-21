import type { ReactNode } from 'react';
import { PaperTexture } from '../brand/PaperTexture';
import { Container } from '../ui/Container';
import { Sticker } from '../ui/Sticker';
import { TicketCard } from '../ui/TicketCard';

interface AuthPageFrameProps {
  eyebrow: string;
  stickerText: string;
  stickerTone?: 'yellow' | 'lavender' | 'lime' | 'black';
  title: string;
  subtitle: string;
  children: ReactNode;
  asideNote?: ReactNode;
}

export function AuthPageFrame({
  eyebrow,
  stickerText,
  stickerTone = 'lavender',
  title,
  subtitle,
  children,
  asideNote,
}: AuthPageFrameProps) {
  return (
    <div className="relative pt-6 pb-16 sm:pt-10 sm:pb-20">
      <PaperTexture variant="cream" />

      <Container className="relative z-10">
        <div className="max-w-xl mx-auto">
          <header className="mb-6 sm:mb-8">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                {eyebrow}
              </p>
              <Sticker tone={stickerTone} shape="stamp" rotation={-1.5}>
                {stickerText}
              </Sticker>
            </div>

            <h1 className="text-[length:var(--text-3xl)] sm:text-[length:var(--text-4xl)] font-medium tracking-[-0.03em] leading-[1.06] text-[#202020]">
              {title}
            </h1>

            <p className="font-serif text-base sm:text-lg text-[var(--text-secondary)] mt-2.5 leading-relaxed">
              {subtitle}
            </p>
          </header>

          <TicketCard
            variant="sides"
            notchSize="lg"
            tone="white"
            elevated
            className="border border-[#202020]/15"
            stub={asideNote}
          >
            {children}
          </TicketCard>
        </div>
      </Container>
    </div>
  );
}
