import { useState } from 'react';
import { ArrowRight, Check, Eye, Film, Sparkles, Ticket } from 'lucide-react';
import { Container } from '../components/ui/Container';
import { SectionHeading } from '../components/ui/SectionHeading';
import { Button } from '../components/ui/Button';
import { TicketCard } from '../components/ui/TicketCard';
import { PerforatedCard } from '../components/ui/PerforatedCard';
import { Sticker } from '../components/ui/Sticker';
import { Modal } from '../components/ui/Modal';
import { BrandIcon, BrandLogo } from '../components/brand/BrandLogo';
import { PaperTexture } from '../components/brand/PaperTexture';
import { usePageTitle } from '../lib/usePageTitle';

const PALETTE = [
  {
    name: 'Cinema Yellow',
    hex: '#FFF43B',
    token: '--color-cinema-yellow',
    role: 'Primary CTA, highlights, editorial wash',
    darkText: true,
  },
  {
    name: 'Ink Black',
    hex: '#202020',
    token: '--color-ink-black',
    role: 'Primary ink, headings, announcement bar',
    darkText: false,
  },
  {
    name: 'Warm Cream',
    hex: '#F5F1E9',
    token: '--color-warm-cream',
    role: 'Primary paper page canvas',
    darkText: true,
  },
  {
    name: 'Paper Beige',
    hex: '#E5DDCF',
    token: '--color-paper-beige',
    role: 'Secondary surfaces & organic sweeps',
    darkText: true,
  },
  {
    name: 'Lavender',
    hex: '#B6A2F5',
    token: '--color-lavender',
    role: 'Playful stamps, badges, editorial notes',
    darkText: true,
  },
  {
    name: 'Lime Green',
    hex: '#C5F34B',
    token: '--color-lime-green',
    role: 'Confirmations, seals, freshness tags',
    darkText: true,
  },
  {
    name: 'White',
    hex: '#FFFFFF',
    token: '--color-white',
    role: 'Floating navbar, elevated ticket cards',
    darkText: true,
  },
] as const;

export function DesignSystemPage() {
  usePageTitle('Design System Preview');
  const [modalOpen, setModalOpen] = useState(false);
  const [sampleChecked, setSampleChecked] = useState(true);

  return (
    <div className="relative pb-16">
      {/* Header Banner */}
      <section className="relative overflow-hidden py-12 sm:py-16 border-b border-[var(--border-subtle)]">
        <PaperTexture variant="yellow" />
        <Container className="relative z-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <span className="inline-block rounded-full bg-[var(--color-ink-black)] px-3.5 py-1 text-xs font-bold uppercase tracking-[0.06em] text-[var(--color-cinema-yellow)]">
                Dev Visual Preview · /design-system
              </span>
              <h1 className="mt-4 text-[length:var(--text-display)] font-extrabold leading-[1.02] tracking-[var(--tracking-display)] text-[var(--color-ink-black)]">
                FlickSeat Design System
              </h1>
              <p className="mt-4 font-serif text-[length:var(--text-lead)] text-[var(--color-ink-black)]/85 max-w-[56ch]">
                Centralized tokens, original SVG ticket marks, concave paper geometry,
                editorial typography, and keyboard-accessible interactive primitives.
              </p>
            </div>

            <Sticker tone="white" shape="ticket" rotation={-3} className="self-start lg:self-end">
              <div className="text-left">
                <p className="text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Tagline
                </p>
                <p className="font-serif italic text-lg font-semibold text-[var(--color-ink-black)]">
                  Your seat. Your story.
                </p>
              </div>
            </Sticker>
          </div>
        </Container>
      </section>

      <Container className="mt-14 space-y-20">
        {/* 1. Color Palette */}
        <section aria-labelledby="ds-colors">
          <SectionHeading
            id="ds-colors"
            title="1. Color Palette"
            description="Warm paper neutrals anchored by high-contrast Ink Black, energetic Cinema Yellow, and playful stamp accents."
          />

          <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {PALETTE.map((swatch) => (
              <div
                key={swatch.token}
                className="overflow-hidden rounded-[12px] border border-[var(--border-subtle)] bg-white shadow-[var(--shadow-paper-sm)]"
              >
                <div
                  className="h-24 p-4 flex items-end justify-between border-b border-[var(--border-subtle)]"
                  style={{ backgroundColor: swatch.hex }}
                >
                  <span
                    className={`text-xs font-extrabold uppercase tracking-[0.06em] ${
                      swatch.darkText ? 'text-[#202020]' : 'text-white'
                    }`}
                  >
                    {swatch.hex}
                  </span>
                </div>
                <div className="p-4">
                  <p className="font-bold text-base text-[var(--color-ink-black)]">
                    {swatch.name}
                  </p>
                  <code className="mt-1 inline-block text-xs text-[var(--text-muted)]">
                    {swatch.token}
                  </code>
                  <p className="mt-2 font-serif text-sm text-[var(--text-secondary)]">
                    {swatch.role}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 2. Typography Hierarchy */}
        <section aria-labelledby="ds-typography">
          <SectionHeading
            id="ds-typography"
            title="2. Typography Hierarchy"
            description="Manrope drives tight geometric display and interface clarity; Source Serif 4 lends editorial warmth to descriptions and notes."
          />

          <div className="mt-8 rounded-[14px] border border-[var(--border-subtle)] bg-white p-6 sm:p-10 shadow-[var(--shadow-paper-sm)] space-y-8">
            <div className="border-b border-dashed border-[var(--border-strong)] pb-6">
              <span className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                Display · clamp(2.5rem, 5.2vw, 4.75rem) · Manrope 800 · -0.03em
              </span>
              <p className="mt-2 text-[length:var(--text-display)] font-extrabold leading-[1.03] tracking-[var(--tracking-display)]">
                Every seat holds a story.
              </p>
            </div>

            <div className="border-b border-dashed border-[var(--border-strong)] pb-6">
              <span className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                Heading H1 · clamp(2.125rem, 4.2vw, 3.75rem) · Manrope 800
              </span>
              <p className="mt-2 text-[length:var(--text-h1)] font-extrabold leading-[1.06] tracking-[var(--tracking-display)]">
                Midnight Retrospectives at Grand Rex
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 border-b border-dashed border-[var(--border-strong)] pb-6">
              <div>
                <span className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Heading H2 · Manrope 700
                </span>
                <p className="mt-2 text-[length:var(--text-h2)] font-bold leading-[1.1] tracking-[var(--tracking-heading)]">
                  Pick your row before curtain call
                </p>
              </div>
              <div>
                <span className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Heading H3 · Manrope 700
                </span>
                <p className="mt-2 text-[length:var(--text-h3)] font-bold leading-[1.18] tracking-[var(--tracking-heading)]">
                  Screen 02 · 70mm Projector Hall
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div>
                <span className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Editorial Serif Lead · Source Serif 4
                </span>
                <p className="mt-2 font-serif text-[length:var(--text-lead)] leading-[1.58] text-[var(--text-secondary)]">
                  Reserved seats are held cleanly while you choose your row, with zero pop-up
                  upsells or flashing countdown gimmicks.
                </p>
              </div>
              <div>
                <span className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Interface Body · Manrope 400/600
                </span>
                <p className="mt-2 text-[length:var(--text-body)] text-[var(--text-primary)]">
                  Standard UI labels, showtime pills, and seat coordinates stay crisp and legible at
                  16px with 1.55 line height and high-contrast ink.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Buttons & Focus States */}
        <section aria-labelledby="ds-buttons">
          <SectionHeading
            id="ds-buttons"
            title="3. Buttons, Hover & Focus States"
            description="Four core button variants across three sizes, plus accessible :focus-visible rings and tactile lift."
          />

          <div className="mt-8 rounded-[14px] border border-[var(--border-subtle)] bg-white p-6 sm:p-8 shadow-[var(--shadow-paper-sm)] space-y-8">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.08em] text-[var(--text-muted)] mb-4">
                Variants (Tab through to verify :focus-visible ring)
              </p>
              <div className="flex flex-wrap items-center gap-3.5">
                <Button variant="primary" rightIcon={<ArrowRight className="h-4 w-4" />}>
                  Primary Ink
                </Button>
                <Button variant="yellow" leftIcon={<Ticket className="h-4 w-4" />}>
                  Book now (Yellow)
                </Button>
                <Button variant="secondary">Secondary Beige</Button>
                <Button variant="outline">Outline</Button>
                <Button variant="primary" disabled>
                  Disabled
                </Button>
              </div>
            </div>

            <div className="pt-6 border-t border-dashed border-[var(--border-strong)]">
              <p className="text-xs font-extrabold uppercase tracking-[0.08em] text-[var(--text-muted)] mb-4">
                Sizes
              </p>
              <div className="flex flex-wrap items-center gap-3.5">
                <Button variant="yellow" size="sm">
                  Small CTA
                </Button>
                <Button variant="yellow" size="md">
                  Medium CTA
                </Button>
                <Button variant="yellow" size="lg">
                  Large CTA
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Ticket Shapes & Perforated Cards */}
        <section aria-labelledby="ds-tickets">
          <SectionHeading
            id="ds-tickets"
            title="4. Ticket Shapes & Perforated Surfaces"
            description="Authentic concave radial-gradient cutouts and serrated postage-stamp edges with contour-following shadows."
          />

          <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-3">
            <TicketCard
              variant="corners"
              tone="white"
              interactive
              stub={
                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-[0.06em]">
                  <span>variant=&quot;corners&quot;</span>
                  <span>Row G · Seat 14</span>
                </div>
              }
            >
              <p className="text-xs font-extrabold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                Corner Cutouts
              </p>
              <h3 className="mt-2 text-2xl font-extrabold tracking-[-0.025em]">
                Concave 4-corner ticket
              </h3>
              <p className="mt-2 font-serif text-sm text-[var(--text-secondary)]">
                Quarter-circle corner notches paired with a dashed tear perforation stub.
              </p>
            </TicketCard>

            <TicketCard
              variant="sides"
              tone="yellow"
              interactive
              stub={
                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-[0.06em]">
                  <span>variant=&quot;sides&quot;</span>
                  <span>Admit One</span>
                </div>
              }
            >
              <p className="text-xs font-extrabold uppercase tracking-[0.08em] text-[var(--color-ink-black)]/70">
                Side Notches
              </p>
              <h3 className="mt-2 text-2xl font-extrabold tracking-[-0.025em]">
                Classic cinema stub
              </h3>
              <p className="mt-2 font-serif text-sm text-[var(--color-ink-black)]/85">
                Semicircular side bites align directly with the horizontal tear perforation.
              </p>
            </TicketCard>

            <TicketCard variant="arch" tone="black" interactive>
              <p className="text-xs font-extrabold uppercase tracking-[0.08em] text-[var(--color-cinema-yellow)]">
                Arch Top
              </p>
              <h3 className="mt-2 text-2xl font-extrabold tracking-[-0.025em] text-white">
                Inverted spotlight card
              </h3>
              <p className="mt-2 font-serif text-sm text-white/80">
                High-contrast ink surface for screening passes, 404 stubs, and midnight showtimes.
              </p>
            </TicketCard>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            <PerforatedCard orientation="vertical" tone="beige">
              <p className="text-xs font-extrabold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                PerforatedCard · Vertical Stamp Teeth
              </p>
              <p className="mt-2 text-xl font-extrabold">Paper Beige Serrated Stub</p>
              <p className="mt-1.5 font-serif text-sm text-[var(--text-secondary)]">
                Scalloped top and bottom edges inspired by analog cinema voucher books.
              </p>
            </PerforatedCard>

            <PerforatedCard orientation="horizontal" tone="lavender">
              <p className="text-xs font-extrabold uppercase tracking-[0.08em] text-[var(--color-ink-black)]/70">
                PerforatedCard · Horizontal Seam
              </p>
              <p className="mt-2 text-xl font-extrabold">Lavender Tear-Strip Card</p>
              <p className="mt-1.5 font-serif text-sm text-[var(--color-ink-black)]/85">
                Left and right perforated edges for editorial callouts and split-view dividers.
              </p>
            </PerforatedCard>
          </div>
        </section>

        {/* 5. Stickers */}
        <section aria-labelledby="ds-stickers">
          <SectionHeading
            id="ds-stickers"
            title="5. Playful Stickers & Stamps"
            description="Subtly rotated editorial stickers with restrained shadows and hover responsiveness."
          />

          <div className="mt-8 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--color-paper-beige)]/55 p-8 sm:p-10 flex flex-wrap items-center justify-around gap-8">
            <Sticker tone="lavender" shape="stamp" rotation={-4}>
              <p className="text-sm font-extrabold">
                No booking<br />surprises
              </p>
            </Sticker>

            <Sticker tone="lime" shape="seal" rotation={7}>
              <div className="flex flex-col items-center">
                <Sparkles className="h-5 w-5 mb-1" aria-hidden="true" />
                <span className="text-xs font-extrabold uppercase">70mm</span>
                <span className="text-[0.6875rem] font-bold">Reel</span>
              </div>
            </Sticker>

            <Sticker tone="yellow" shape="ticket" rotation={-2}>
              <p className="font-serif text-xs">Starts at</p>
              <p className="text-2xl font-extrabold leading-none my-0.5">$12</p>
              <p className="font-serif text-xs">Every Tuesday</p>
            </Sticker>

            <Sticker tone="black" shape="stamp" rotation={3}>
              <p className="text-xs uppercase tracking-[0.06em] text-[var(--color-cinema-yellow)]">
                Sold Out
              </p>
              <p className="text-sm font-bold text-white mt-0.5">Balcony Row A</p>
            </Sticker>

            <Sticker tone="white" shape="ticket" rotation={-3}>
              <p className="text-sm font-extrabold">Door QR Ready</p>
            </Sticker>
          </div>
        </section>

        {/* 6. Brand Assets */}
        <section aria-labelledby="ds-brand">
          <SectionHeading
            id="ds-brand"
            title="6. Original Brand Assets"
            description="Custom SVG ticket-play emblem, wordmark variants in light and dark themes, favicon, and tactile paper washes."
          />

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-[14px] border border-[var(--border-subtle)] bg-white p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Dark Ink on Light Paper
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-8">
                  <BrandLogo variant="full" theme="dark" size="lg" showTagline />
                  <BrandLogo variant="icon" theme="dark" size="lg" />
                  <BrandLogo variant="wordmark" theme="dark" size="lg" />
                </div>
              </div>
              <div className="pt-4 border-t border-dashed border-[var(--border-strong)] flex items-center gap-3 text-xs text-[var(--text-muted)]">
                <BrandIcon theme="dark" className="w-6 h-6" />
                <span>Original horizontal stub + perforation dots + cinema play triangle (also served as /favicon.svg)</span>
              </div>
            </div>

            <div className="rounded-[14px] bg-[var(--color-ink-black)] p-6 sm:p-8 text-white flex flex-col justify-between gap-6">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.08em] text-white/65">
                  Light + Cinema Yellow on Ink Black
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-8">
                  <BrandLogo variant="full" theme="light" size="lg" showTagline />
                  <BrandLogo variant="icon" theme="light" size="lg" />
                  <BrandLogo variant="wordmark" theme="light" size="lg" />
                </div>
              </div>
              <div className="pt-4 border-t border-dashed border-white/20 flex items-center gap-3 text-xs text-white/75">
                <Film className="w-4 h-4 text-[var(--color-cinema-yellow)]" aria-hidden="true" />
                <span>High-contrast dark-surface variant for dark hero bands &amp; spotlight tickets</span>
              </div>
            </div>
          </div>
        </section>

        {/* 7. Form Elements & Modal Foundation */}
        <section aria-labelledby="ds-forms">
          <SectionHeading
            id="ds-forms"
            title="7. Form Controls & Accessible Modal"
            description="Clean editorial inputs with visible labels, high-contrast focus outlines, and native <dialog> modal management."
          />

          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <form
              onSubmit={(e) => e.preventDefault()}
              className="lg:col-span-7 rounded-[14px] border border-[var(--border-subtle)] bg-white p-6 sm:p-8 shadow-[var(--shadow-paper-sm)] space-y-5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label
                    htmlFor="ds-email"
                    className="block text-sm font-bold text-[var(--color-ink-black)]"
                  >
                    Email address
                  </label>
                  <input
                    id="ds-email"
                    type="email"
                    placeholder="cinema@flickseat.com"
                    className="mt-1.5 w-full rounded-[8px] border border-[var(--border-strong)] bg-white px-3.5 py-2.5 text-sm text-[var(--color-ink-black)] placeholder:text-[var(--text-muted)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="ds-cinema"
                    className="block text-sm font-bold text-[var(--color-ink-black)]"
                  >
                    Preferred cinema
                  </label>
                  <select
                    id="ds-cinema"
                    defaultValue="grand-rex"
                    className="mt-1.5 w-full rounded-[8px] border border-[var(--border-strong)] bg-white px-3.5 py-2.5 text-sm text-[var(--color-ink-black)]"
                  >
                    <option value="grand-rex">Grand Lumiere — Hall 1</option>
                    <option value="metro-70">Metro 70mm — Downtown</option>
                    <option value="arcade">Arcade Indie House</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="ds-error-input"
                  className="block text-sm font-bold text-[var(--color-ink-black)]"
                >
                  Promo stub code (Validation state example)
                </label>
                <input
                  id="ds-error-input"
                  type="text"
                  defaultValue="EXPIRED-99"
                  aria-invalid="true"
                  aria-describedby="ds-error-msg"
                  className="mt-1.5 w-full rounded-[8px] border-2 border-[#B91C1C] bg-[#FEF2F2] px-3.5 py-2.5 text-sm text-[var(--color-ink-black)]"
                />
                <p id="ds-error-msg" className="mt-1.5 text-xs font-semibold text-[#991B1B]">
                  Ticket code has expired. Check the date printed on your stub.
                </p>
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={sampleChecked}
                  onClick={() => setSampleChecked((v) => !v)}
                  className={`inline-flex h-5 w-5 items-center justify-center rounded border transition-colors cursor-pointer ${
                    sampleChecked
                      ? 'border-[var(--color-ink-black)] bg-[var(--color-ink-black)] text-[var(--color-cinema-yellow)]'
                      : 'border-[var(--border-strong)] bg-white'
                  }`}
                >
                  {sampleChecked && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                </button>
                <span className="font-serif text-sm text-[var(--text-secondary)]">
                  Notify me when 70mm archive screenings open
                </span>
              </div>
            </form>

            {/* Accessible Modal Preview */}
            <div className="lg:col-span-5">
              <TicketCard variant="corners" tone="beige" className="h-full">
                <div className="flex flex-col justify-between h-full gap-6">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      Native &lt;dialog&gt; Primitive
                    </p>
                    <h3 className="mt-2 text-2xl font-extrabold tracking-[-0.025em]">
                      Accessible Modal Foundation
                    </h3>
                    <p className="mt-2 font-serif text-sm text-[var(--text-secondary)]">
                      Top-layer native modal with Esc dismissal, backdrop light-dismiss,
                      overscroll containment, and automatic focus restoration.
                    </p>
                  </div>

                  <Button
                    variant="primary"
                    size="lg"
                    leftIcon={<Eye className="h-4 w-4" />}
                    onClick={() => setModalOpen(true)}
                  >
                    Open Modal Preview
                  </Button>
                </div>
              </TicketCard>
            </div>
          </div>
        </section>

        {/* 8. Responsive Spacing Tokens */}
        <section aria-labelledby="ds-spacing">
          <SectionHeading
            id="ds-spacing"
            title="8. Responsive Layout & Spacing Rhythm"
            description="Fluid section gaps and container margins scale cleanly across 390px mobile, 768px tablet, 1024px laptop, and 1440px desktop."
          />

          <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: 'Mobile', width: '390px', pad: '16px gutter' },
              { label: 'Tablet', width: '768px', pad: '24px gutter' },
              { label: 'Landscape', width: '1024px', pad: '32px gutter' },
              { label: 'Desktop', width: '1440px', pad: '1280px max-w' },
            ].map((bp) => (
              <div
                key={bp.label}
                className="rounded-[12px] border border-[var(--border-subtle)] bg-white p-4"
              >
                <p className="text-xs font-bold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  {bp.label}
                </p>
                <p className="mt-1 text-xl font-extrabold">{bp.width}</p>
                <p className="mt-1 font-serif text-xs text-[var(--text-secondary)]">{bp.pad}</p>
              </div>
            ))}
          </div>
        </section>
      </Container>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Screen 01 · Ticket Preview"
        description="Accessible native dialog rendered inside a concave-cutout paper card."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Close
            </Button>
            <Button variant="yellow" size="sm" onClick={() => setModalOpen(false)}>
              Got it
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
          Press <kbd className="rounded border border-[var(--border-strong)] bg-[var(--color-warm-cream)] px-1.5 py-0.5 text-xs font-bold">Esc</kbd>,
          click the dimmed backdrop, or activate the close button. Focus automatically returns to
          the button that opened this dialog.
        </p>
      </Modal>
    </div>
  );
}
