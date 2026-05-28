import TopBar from "@/components/design-system/TopBar";
import EntityBadge from "@/components/design-system/EntityBadge";
import MaterialIcon from "@/components/design-system/MaterialIcon";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Top navigation bar */}
      <TopBar
        pageTitle="Sales Concierge"
        rightSlot={<EntityBadge entity="PROSPECT" />}
      />

      {/* Hero section */}
      <main className="flex-1 flex flex-col items-center justify-center px-unit-lg py-unit-xl gap-unit-xl">
        {/* Headline */}
        <div className="text-center space-y-unit-sm">
          <h1
            className={[
              "font-display text-on-surface",
              // Mobile: display-lg-m (<640px), desktop: display-lg
              "text-display-lg-m sm:text-display-lg",
            ].join(" ")}
          >
            Engineered to evolve.
          </h1>
          <p className="text-body-lg text-on-surface-variant font-body">
            Tata Motors · Sales Concierge — Spine Ready
          </p>
        </div>

        {/* Concierge welcome bubble */}
        <div
          className={[
            "bg-surface-container-low border border-outline-variant",
            "rounded-lg p-unit-lg",
            "max-w-[480px] w-full mx-auto",
            "font-body text-body-md text-on-surface",
          ].join(" ")}
        >
          How can we help you find your Tata today?
        </div>

        {/* CTA to /concierge */}
        <a
          href="/concierge"
          className={[
            "inline-block px-unit-lg py-unit-sm rounded",
            "bg-primary text-on-primary font-body text-body-md font-medium",
            "transition-opacity duration-200 hover:opacity-90",
            "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 outline-none",
          ].join(" ")}
        >
          Start a conversation
        </a>
      </main>

      {/* Bottom utility rail — 64px fixed, placeholder (M4 wires up behavior) */}
      <nav
        aria-label="Utility navigation"
        className={[
          "fixed bottom-0 left-0 right-0 h-16",
          "bg-surface border-t border-outline-variant",
          "flex items-center justify-center gap-unit-xl",
        ].join(" ")}
      >
        <MaterialIcon
          name="mic"
          className="text-on-surface-variant text-[24px]"
        />
        <MaterialIcon
          name="info"
          className="text-on-surface-variant text-[24px]"
        />
        <MaterialIcon
          name="library_books"
          className="text-on-surface-variant text-[24px]"
        />
        <MaterialIcon
          name="history"
          className="text-on-surface-variant text-[24px]"
        />
      </nav>

      {/* Spacer so fixed nav doesn't cover content */}
      <div className="h-16" aria-hidden="true" />
    </div>
  );
}
