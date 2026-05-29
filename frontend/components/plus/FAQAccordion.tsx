"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";

interface FAQItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FAQItem[] = [
  {
    id: "pause",
    question: "Can I pause my Concierge Plus membership?",
    answer:
      "Yes. You can pause your membership for up to 90 days per year. Your expiry date extends by the number of days paused, so you never lose out. Pausing and resuming can be done anytime through the concierge or your profile page.",
  },
  {
    id: "upgrade",
    question: "Can I upgrade from Silver to Gold or Platinum mid-year?",
    answer:
      "Absolutely. You can upgrade at any time. You pay the pro-rated difference for the remaining days in your membership year. Benefits upgrade immediately upon payment confirmation.",
  },
  {
    id: "loaner_carry",
    question: "Do unused loaner days carry forward to the next year?",
    answer:
      "Unused loaner days do not roll over — they reset at the start of each membership year. We encourage you to use your full entitlement. The concierge can help you plan upcoming service visits to make the most of your quota.",
  },
  {
    id: "cooling_off",
    question: "Is there a cooling-off period?",
    answer:
      "Yes. All Concierge Plus subscriptions come with a 30-day cooling-off period from the subscription date. If you are not satisfied, you can cancel within 30 days for a full refund. After 30 days, auto-renewal applies unless you opt out.",
  },
  {
    id: "vehicles",
    question: "Does Concierge Plus cover all my Tata vehicles?",
    answer:
      "Concierge Plus membership covers the primary Tata vehicle linked to your account. You can add additional vehicles at a 25% discount on the annual membership fee for each extra vehicle.",
  },
  {
    id: "chauffeur",
    question: "How does the chauffeur service work for Platinum members?",
    answer:
      "Platinum members receive 4 complimentary chauffeur trips per membership year, within city limits (up to 60 km per trip). Trips are booked through the concierge with 24 hours notice. A professional Tata-vetted chauffeur arrives at your location in a Tata vehicle.",
  },
];

export default function FAQAccordion() {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <section
      className="px-6 py-12 max-w-[900px] mx-auto"
      aria-labelledby="faq-heading"
      data-testid="plus-faq"
    >
      <h2
        id="faq-heading"
        className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest mb-8 text-center"
      >
        Frequently asked questions
      </h2>

      <div className="flex flex-col divide-y divide-outline-variant">
        {FAQ_ITEMS.map((item) => {
          const isOpen = openId === item.id;
          return (
            <div key={item.id} data-testid={`faq-item-${item.id}`}>
              <button
                className="w-full flex items-center justify-between gap-4 py-5 text-left"
                onClick={() => setOpenId(isOpen ? null : item.id)}
                aria-expanded={isOpen}
                aria-controls={`faq-answer-${item.id}`}
              >
                <span className="text-on-surface font-medium text-body-md">
                  {item.question}
                </span>
                <span
                  className={cn(
                    "material-symbols-outlined text-[20px] text-on-surface-variant flex-shrink-0 transition-transform duration-200",
                    isOpen && "rotate-180",
                  )}
                  aria-hidden="true"
                >
                  expand_more
                </span>
              </button>

              {isOpen && (
                <div
                  id={`faq-answer-${item.id}`}
                  role="region"
                  aria-labelledby={`faq-btn-${item.id}`}
                  className="pb-5 text-on-surface-variant text-body-md leading-relaxed"
                >
                  {item.answer}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
