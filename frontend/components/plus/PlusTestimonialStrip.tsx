"use client";

interface Testimonial {
  name: string;
  city: string;
  vehicle: string;
  tier: "silver" | "gold" | "platinum";
  quote: string;
}

const TESTIMONIALS: Testimonial[] = [
  {
    name: "Deepika Sharma",
    city: "Bengaluru",
    vehicle: "Curvv.ev Empowered X 55",
    tier: "gold",
    quote:
      "The free RSA alone paid for my Gold membership in the first month. My car broke down on Hosur Road at 11 PM — van arrived in 9 minutes. Remarkable service.",
  },
  {
    name: "Arjun Mehta",
    city: "Mumbai",
    vehicle: "Harrier.ev Adventure",
    tier: "platinum",
    quote:
      "As a Platinum member, the dedicated concierge contact is a game-changer. One call sorts everything — service booking, loaner arrangement, insurance renewal. 25% off service saves me over ₹8,000 a year.",
  },
  {
    name: "Prithviraj Nair",
    city: "Hyderabad",
    vehicle: "Nexon.ev Creative Plus",
    tier: "silver",
    quote:
      "Silver is excellent value. Priority service booking means I never wait more than a day for a slot. The 5% discount adds up over the year, especially for the annual service.",
  },
];

const TIER_COLORS: Record<string, string> = {
  silver: "text-[#C0C0C0] border-[#C0C0C0]/40",
  gold: "text-[#F0B100] border-[#F0B100]/40",
  platinum: "text-primary border-primary/40",
};

export default function PlusTestimonialStrip() {
  return (
    <section
      className="px-6 py-12 max-w-[1200px] mx-auto"
      aria-labelledby="testimonials-heading"
      data-testid="plus-testimonials"
    >
      <h2
        id="testimonials-heading"
        className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest mb-8 text-center"
      >
        What members say
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {TESTIMONIALS.map((t) => (
          <blockquote
            key={t.name}
            className="bg-surface-container rounded-2xl p-6 border border-outline-variant flex flex-col gap-4"
            data-testid={`testimonial-${t.name.split(" ")[0].toLowerCase()}`}
          >
            <p className="text-on-surface text-body-md leading-relaxed italic">
              &ldquo;{t.quote}&rdquo;
            </p>
            <footer className="mt-auto">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-on-surface font-medium text-body-sm">{t.name}</p>
                  <p className="font-mono text-[10px] text-on-surface-variant">
                    {t.vehicle} &middot; {t.city}
                  </p>
                </div>
                <span
                  className={`font-mono text-[9px] uppercase tracking-widest px-2 py-1 rounded-full border ${TIER_COLORS[t.tier]}`}
                >
                  Plus {t.tier}
                </span>
              </div>
            </footer>
          </blockquote>
        ))}
      </div>
    </section>
  );
}
