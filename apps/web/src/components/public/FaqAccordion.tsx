import React from 'react';
import type { PublicFaq } from '@/lib/types';

export function FaqAccordion({ faqs }: { faqs: PublicFaq[] }) {
  return (
    <div className="flex flex-col gap-md">
      {faqs.map((faq, idx) => (
        <details
          key={faq.id}
          name="faq-group"
          open={idx === 0}
          className="group rounded-md border border-border bg-background overflow-hidden"
        >
          <summary className="flex items-center justify-between gap-md min-h-[56px] px-lg py-md cursor-pointer list-none font-title text-title-md text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/35">
            <span>{faq.question}</span>
            <span
              className="material-symbols-outlined text-[24px] text-primary transition-transform duration-default ease-default group-open:rotate-180 shrink-0"
              aria-hidden="true"
            >
              expand_more
            </span>
          </summary>
          <div className="px-lg pb-lg pt-xs border-t border-border bg-background">
            <p className="font-body text-body-md text-muted">{faq.answer}</p>
          </div>
        </details>
      ))}
    </div>
  );
}
