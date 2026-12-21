import { ColdStartNotice } from './ColdStartNotice';

export function MovieGridSkeleton({
  count = 4,
  showColdStartNotice = true,
}: {
  count?: number;
  showColdStartNotice?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading movie programme"
      className="space-y-6"
    >
      {showColdStartNotice ? <ColdStartNotice active /> : null}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-6 items-stretch">
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-[14px] border border-[var(--border-subtle)] bg-white p-2.5 sm:p-3.5 shadow-[var(--shadow-paper-sm)] space-y-3"
          >
            <div className="aspect-[5/7] w-full rounded-[10px] bg-[var(--color-paper-beige)] animate-pulse motion-reduce:animate-none" />
            <div className="space-y-2 px-0.5">
              <div className="h-4 w-1/2 rounded bg-[var(--color-paper-beige)]" />
              <div className="h-5 w-4/5 rounded bg-[var(--color-paper-beige)]" />
              <div className="h-3.5 w-2/3 rounded bg-[var(--color-warm-cream)]" />
            </div>
            <div className="pt-3 border-t border-dashed border-[var(--border-subtle)] space-y-2">
              <div className="h-11 w-full rounded-[8px] bg-[var(--color-paper-beige)]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CinemaGridSkeleton({
  count = 3,
  showColdStartNotice = true,
}: {
  count?: number;
  showColdStartNotice?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading cinema venues"
      className="space-y-6"
    >
      {showColdStartNotice ? <ColdStartNotice active /> : null}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6 items-stretch">
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            className="rounded-[16px] border border-[var(--border-subtle)] bg-white p-3.5 sm:p-4 shadow-[var(--shadow-paper-sm)] space-y-4"
          >
            <div className="aspect-[16/10] w-full rounded-[12px] bg-[var(--color-paper-beige)] animate-pulse motion-reduce:animate-none" />
            <div className="space-y-2.5">
              <div className="h-5 w-1/2 rounded bg-[var(--color-paper-beige)]" />
              <div className="h-6 w-3/4 rounded bg-[var(--color-paper-beige)]" />
              <div className="h-10 w-full rounded bg-[var(--color-warm-cream)]" />
            </div>
            <div className="pt-4 border-t border-dashed border-[var(--border-subtle)] grid grid-cols-2 gap-2.5">
              <div className="h-11 rounded-[8px] bg-[var(--color-paper-beige)]" />
              <div className="h-11 rounded-[8px] bg-[var(--color-warm-cream)]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DetailPageSkeleton({
  label = 'Loading programme details',
  showColdStartNotice = true,
}: {
  label?: string;
  showColdStartNotice?: boolean;
}) {
  return (
    <div role="status" aria-live="polite" aria-label={label} className="space-y-8 py-4">
      {showColdStartNotice ? <ColdStartNotice active /> : null}
      <div className="h-5 w-44 rounded bg-[var(--color-paper-beige)]" />
      <div className="grid grid-cols-1 md:grid-cols-12 gap-7 md:gap-8 lg:gap-12 items-start">
        <div className="md:col-span-4 aspect-[5/7] max-w-[320px] rounded-[16px] bg-[var(--color-paper-beige)] animate-pulse motion-reduce:animate-none" />
        <div className="md:col-span-8 space-y-5">
          <div className="h-6 w-48 rounded bg-[var(--color-paper-beige)]" />
          <div className="h-12 w-3/4 rounded bg-[var(--color-paper-beige)]" />
          <div className="h-24 w-full rounded-[12px] bg-white border border-[var(--border-subtle)]" />
          <div className="h-28 w-full rounded-[12px] bg-[var(--color-warm-cream)] border border-dashed border-[var(--border-strong)]" />
        </div>
      </div>
    </div>
  );
}

export function ShowtimesSkeleton({ showColdStartNotice = false }: { showColdStartNotice?: boolean } = {}) {
  return (
    <div role="status" aria-live="polite" aria-label="Loading showtimes" className="space-y-4">
      {showColdStartNotice ? <ColdStartNotice active /> : null}
      {[0, 1].map((idx) => (
        <div
          key={idx}
          className="rounded-[14px] border border-[var(--border-subtle)] bg-white p-5 sm:p-6 shadow-[var(--shadow-paper-sm)] space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-dashed border-[var(--border-strong)]">
            <div className="space-y-2">
              <div className="h-6 w-48 rounded bg-[var(--color-paper-beige)]" />
              <div className="h-4 w-64 rounded bg-[var(--color-warm-cream)]" />
            </div>
            <div className="h-7 w-32 rounded bg-[var(--color-paper-beige)]" />
          </div>
          <div className="flex flex-wrap gap-3">
            <div className="h-12 w-32 rounded-[10px] bg-[var(--color-warm-cream)]" />
            <div className="h-12 w-32 rounded-[10px] bg-[var(--color-warm-cream)]" />
            <div className="h-12 w-32 rounded-[10px] bg-[var(--color-warm-cream)]" />
          </div>
        </div>
      ))}
    </div>
  );
}
