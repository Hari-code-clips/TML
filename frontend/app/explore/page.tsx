"use client";

/**
 * /explore — Lifecycle tab 1: Awareness & Research.
 *
 * Agents: Lifestyle Match, Sales, Visualizer, EV Advisor (overview), Comparison.
 *
 * Layout:
 *   - Hero greeting
 *   - LifestyleQuiz (if profile empty) | ModelRecommendationGrid (after quiz)
 *   - Full catalog model grid
 *   - Concierge drawer via ConciergeLayout
 */

import ConciergeLayout from "@/components/concierge/ConciergeLayout";
import VisualPayloadRenderer from "@/components/visual/VisualPayloadRenderer";
import { useConversationStore } from "@/lib/store";

// ---------------------------------------------------------------------------
// Page content (inside layout)
// ---------------------------------------------------------------------------

function ExploreContent() {
  const { visualPayload } = useConversationStore();

  return (
    <div className="px-unit-lg py-unit-lg space-y-unit-lg max-w-container mx-auto">
      {/* Hero greeting */}
      <section aria-labelledby="explore-heading">
        <h1
          id="explore-heading"
          className="font-display font-extrabold text-display-md text-on-background"
          data-testid="explore-hero-heading"
        >
          What are you looking for?
        </h1>
        <p className="text-body-lg text-on-surface-variant mt-unit-sm max-w-2xl">
          Let us match your lifestyle to the perfect Tata. Answer 5 quick questions
          or explore our full lineup below.
        </p>
      </section>

      {/* Visual payload area: shows LifestyleQuiz, ModelRecommendationGrid, ModelCard, etc. */}
      {visualPayload ? (
        <section aria-label="Recommendation area" data-testid="explore-visual-area">
          <VisualPayloadRenderer payload={visualPayload} onSendTurn={() => {}} />
        </section>
      ) : (
        <section
          className="bg-surface-container-lowest border border-outline-variant border-dashed rounded-xl p-unit-xl flex flex-col items-center text-center gap-unit-md min-h-[320px] justify-center"
          aria-label="Start exploring"
          data-testid="explore-empty-state"
        >
          <div className="flex flex-col gap-unit-sm items-center">
            <span
              className="material-symbols-outlined text-primary text-[48px]"
              aria-hidden="true"
            >
              directions_car
            </span>
            <h2 className="font-display text-headline-sm text-on-background">
              Start your journey
            </h2>
            <p className="text-body-sm text-on-surface-variant max-w-sm">
              Ask me about models, compare two vehicles, or let me match your lifestyle
              to the ideal Tata.
            </p>
          </div>

          <QuickPromptGrid />
        </section>
      )}

      {/* Sustainability badges on EV explore */}
      <SustainabilityBadges />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Quick start prompts
// ---------------------------------------------------------------------------

const QUICK_PROMPTS = [
  "Match my lifestyle to a Tata",
  "Show me all Tata EVs",
  "Compare Nexon EV vs Punch EV",
  "What is the price of Harrier?",
  "Best SUV for family of 5",
];

function QuickPromptGrid() {
  const { sessionId } = useConversationStore();

  // We show static prompt chips — clicking opens the drawer (user types in it)
  return (
    <div className="flex flex-wrap gap-unit-sm justify-center">
      {QUICK_PROMPTS.map((prompt) => (
        <span
          key={prompt}
          className="text-body-sm border border-primary/30 text-primary rounded-full px-unit-md py-[6px] bg-primary/5 cursor-default select-none"
          data-testid="quick-prompt"
        >
          {prompt}
        </span>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sustainability badges (spec §E.4)
// ---------------------------------------------------------------------------

function SustainabilityBadges() {
  return (
    <div className="flex flex-wrap gap-unit-sm" aria-label="EV sustainability badges">
      <span
        className="flex items-center gap-unit-xs text-label-mono text-on-surface border border-outline-variant rounded-full px-unit-md py-[6px] bg-surface-container-lowest"
        data-testid="sustainability-badge-warranty"
      >
        <span className="material-symbols-outlined text-[14px] text-primary" aria-hidden="true">
          verified_user
        </span>
        Lifetime HV Battery Warranty
      </span>
      <span
        className="flex items-center gap-unit-xs text-label-mono text-on-surface border border-outline-variant rounded-full px-unit-md py-[6px] bg-surface-container-lowest"
        data-testid="sustainability-badge-charging"
      >
        <span className="material-symbols-outlined text-[14px] text-primary" aria-hidden="true">
          ev_station
        </span>
        26,000+ charging stations
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page export
// ---------------------------------------------------------------------------

export default function ExplorePage() {
  return (
    <ConciergeLayout currentTab="explore" currentStage="prospect">
      <ExploreContent />
    </ConciergeLayout>
  );
}
