import { ArrowLeft } from 'lucide-react';
import { motion } from 'motion/react';
import { Container } from '../components/ui/Container';
import { Button } from '../components/ui/Button';
import { TicketCard } from '../components/ui/TicketCard';
import { Sticker } from '../components/ui/Sticker';
import { PaperTexture } from '../components/brand/PaperTexture';
import { revealUp } from '../lib/motion';
import { usePageTitle } from '../lib/usePageTitle';

export function NotFoundPage() {
  usePageTitle('404 — Reel Not Found');

  return (
    <div className="relative py-14 sm:py-20 overflow-hidden">
      <PaperTexture variant="cream" />

      <Container className="relative z-10">
        <motion.div
          variants={revealUp}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
        >
          {/* Left editorial white ticket card */}
          <div className="lg:col-span-5">
            <TicketCard variant="corners" tone="white" elevated>
              <div className="py-6 sm:py-10 text-center lg:text-left">
                <h1 className="text-[length:var(--text-h1)] font-extrabold leading-[1.03] tracking-[var(--tracking-display)] text-[var(--color-ink-black)]">
                  Something didn&apos;t screen right.
                </h1>
                <p className="mt-4 font-serif text-lg text-[var(--text-secondary)]">
                  The reel you requested isn&apos;t in today&apos;s projector queue.
                </p>
                <div className="mt-7">
                  <Button
                    to="/"
                    variant="primary"
                    size="lg"
                    leftIcon={<ArrowLeft className="h-4 w-4" />}
                  >
                    Return my ticket
                  </Button>
                </div>
              </div>
            </TicketCard>
          </div>

          {/* Center playful stacked ticket stubs */}
          <div className="lg:col-span-4 flex flex-col items-center gap-5 py-4">
            <Sticker tone="yellow" shape="ticket" rotation={4} className="w-64">
              <div className="py-1">
                <p className="font-serif text-sm">Sorry,</p>
                <p className="text-4xl font-extrabold tracking-[-0.03em] leading-none my-1">
                  404
                </p>
                <p className="font-serif text-xs">is not what you were looking for.</p>
              </div>
            </Sticker>

            <Sticker tone="lavender" shape="stamp" rotation={-3} className="w-60">
              <p className="text-sm font-bold leading-snug">
                We checked the projection booth. Nothing.
              </p>
            </Sticker>

            <Sticker tone="black" shape="ticket" rotation={2} className="w-64">
              <div className="py-1">
                <p className="text-2xl font-extrabold tracking-[-0.02em]">Sorry</p>
                <p className="mt-1 font-serif text-xs text-white/85">
                  The usher says this URL is not on the tonight list.
                </p>
              </div>
            </Sticker>
          </div>

          {/* Right dark cinema spotlight ticket */}
          <div className="lg:col-span-3">
            <TicketCard variant="corners" tone="black" elevated>
              <div className="py-8 text-center">
                <p className="font-serif italic text-white/75 text-sm">
                  Your seat. Your story.
                </p>
                <p className="mt-2 text-2xl font-extrabold text-white tracking-[-0.025em]">
                  Let&apos;s find a real showtime.
                </p>
                <div className="mt-6">
                  <Button to="/movies" variant="yellow" size="md" fullWidth>
                    Browse Movies
                  </Button>
                </div>
              </div>
            </TicketCard>
          </div>
        </motion.div>
      </Container>
    </div>
  );
}
