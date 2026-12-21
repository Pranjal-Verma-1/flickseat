import { ChevronDown } from 'lucide-react';
import { Container } from '../ui/Container';
import { SectionHeading } from '../ui/SectionHeading';
import { FAQ_ITEMS } from '../../data/movies';

export function FAQSection() {
  return (
    <section aria-labelledby="faq-heading" className="py-12 sm:py-16 lg:py-24">
      <Container size="narrow">
        <SectionHeading
          id="faq-heading"
          align="center"
          title="Questions before the trailers start."
          description="Clear answers covering what works interactively in this Phase 2 showcase and what connects in upcoming backend phases."
        />

        <div className="mt-10 space-y-3.5">
          {FAQ_ITEMS.map((item) => (
            <details
              key={item.id}
              className="faq-details group rounded-[12px] border border-[var(--border-subtle)] bg-white shadow-[var(--shadow-paper-sm)] transition-colors open:border-[var(--color-ink-black)]/35"
            >
              <summary className="flex w-full items-center justify-between gap-4 px-5 py-4 sm:px-6 sm:py-5 text-left font-bold text-base sm:text-lg tracking-[-0.015em] text-[var(--color-ink-black)] cursor-pointer select-none min-h-12 hover:bg-[var(--color-warm-cream)]/55 rounded-[12px]">
                <span>{item.question}</span>
                <ChevronDown
                  aria-hidden="true"
                  className="h-5 w-5 shrink-0 text-[var(--color-ink-black)] transition-transform duration-200 group-open:rotate-180"
                />
              </summary>

              <div className="px-5 pb-5 sm:px-6 sm:pb-6 pt-1 border-t border-dashed border-[var(--border-subtle)]">
                <p className="font-serif text-[0.985rem] leading-[1.62] text-[var(--text-secondary)]">
                  {item.answer}
                </p>
              </div>
            </details>
          ))}
        </div>
      </Container>
    </section>
  );
}
