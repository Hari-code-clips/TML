"use client";

/**
 * VisualPayloadRenderer — registry-based dispatcher for visual payloads.
 * ARCHITECTURE.md §6, UI.md §3.3.
 *
 * Maps payload type -> React component. Unknown types render a Placeholder card.
 */

import type { VisualPayload } from "@/lib/types";
import ModelCard from "./ModelCard";
import EmiPanelMini from "./EmiPanelMini";
import EmiPanel from "./EmiPanel";
import InsurancePanel from "./InsurancePanel";
import ExchangePanel from "./ExchangePanel";
import SubscriptionQuote from "./SubscriptionQuote";
import TripMap from "./TripMap";
import TripPlanCard from "./TripPlanCard";
import ServiceStatus from "./ServiceStatus";
import EstimatedBillCard from "./EstimatedBillCard";
import DocumentGallery from "./DocumentGallery";
import RsaDispatch from "./RsaDispatch";
import LifestyleQuiz from "./LifestyleQuiz";
import ModelRecommendationGrid from "./ModelRecommendationGrid";
import VisualPayloadPlaceholder from "./VisualPayloadPlaceholder";

type VisualComponent = React.FC<{ data: Record<string, unknown>; onSendTurn?: (text: string) => void }>;

const REGISTRY: Partial<Record<VisualPayload["type"], VisualComponent>> = {
  // Sales
  model_card: ModelCard,
  // Finance
  emi_panel: EmiPanel,
  insurance_panel: InsurancePanel,
  exchange_panel: ExchangePanel,
  finance_triple: EmiPanel,  // finance_triple renders EMI panel as primary; full layout handled at page level
  // EV
  trip_map: TripMap,
  trip_plan: TripPlanCard,
  // charger_list and tco_comparison fall through to the default placeholder below
  // Subscription
  subscription_quote: SubscriptionQuote,
  // Service
  service_status: ServiceStatus,
  // service_slots falls through to the default placeholder below
  invoice_breakdown: EstimatedBillCard,
  // Documents
  document_gallery: DocumentGallery,
  // Roadside
  rsa_dispatch: RsaDispatch,
  // Lifestyle
  lifestyle_quiz: LifestyleQuiz,
  model_recommendations: ModelRecommendationGrid,
};

interface VisualPayloadRendererProps {
  payload: VisualPayload | null;
  onSendTurn?: (text: string) => void;
}

export default function VisualPayloadRenderer({
  payload,
  onSendTurn,
}: VisualPayloadRendererProps) {
  if (!payload || payload.type === "none") {
    return (
      <div className="flex items-center justify-center h-full min-h-[200px]">
        <p className="font-body text-body-md text-on-surface-variant">
          Vehicle information will appear here as you chat.
        </p>
      </div>
    );
  }

  const Component = REGISTRY[payload.type];

  if (!Component) {
    return <VisualPayloadPlaceholder payload={payload} />;
  }

  return (
    // 200ms cross-fade on payload swap (UI.md §6)
    <div
      className="transition-opacity duration-200"
      key={payload.type + JSON.stringify(payload.data).slice(0, 32)}
    >
      <Component
        data={payload.data as Record<string, unknown>}
        onSendTurn={onSendTurn}
      />
    </div>
  );
}
