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

// Previously-orphaned payload renderers — without these the demo apologises
// "this visual is coming in a future milestone" any time an agent answers a
// comparison / TCO / charger / service-slots / generated-image question.
import ModelComparison from "./ModelComparison";
import ChargerList from "./ChargerList";
import TcoComparison from "./TcoComparison";
import ServiceSlots from "./ServiceSlots";

// Phase J — Warm dealer handoff with lead-score gauge.
import DealerHandoff from "./DealerHandoff";

// Phase D visual components
import VisualizerResult from "./VisualizerResult";
import TestDriveRoute from "./TestDriveRoute";
import ExchangePhotoFlow from "./ExchangePhotoFlow";
import DocumentOnboarding from "./DocumentOnboarding";
import DeliveryTimeline from "./DeliveryTimeline";
import FirstDriveFeedback from "./FirstDriveFeedback";
import AppPairingSteps from "./AppPairingSteps";
import HomeChargerInstall from "./HomeChargerInstall";
import RecallNotice from "./RecallNotice";
import LoanerCard from "./LoanerCard";
import AccidentFnol from "./AccidentFnol";
import WarrantyStatus from "./WarrantyStatus";
import UpgradeOffer from "./UpgradeOffer";
import LoyaltyCard from "./LoyaltyCard";
import ReferralLink from "./ReferralLink";
import LifecycleMilestone from "./LifecycleMilestone";
import CarbonCoach from "./CarbonCoach";
import ConciergePlusTiers from "./ConciergePlusTiers";

type VisualComponent = React.FC<{ data: Record<string, unknown>; onSendTurn?: (text: string) => void }>;

const REGISTRY: Partial<Record<VisualPayload["type"], VisualComponent>> = {
  // Sales
  model_card: ModelCard,
  model_comparison: ModelComparison,
  generated_image: VisualizerResult, // shares VisualizerResult's image-grid shape
  // Finance
  emi_panel: EmiPanel,
  insurance_panel: InsurancePanel,
  exchange_panel: ExchangePhotoFlow,  // Phase D: enhanced exchange panel
  finance_triple: EmiPanel,
  // EV
  trip_map: TripMap,
  trip_plan: TripPlanCard,
  charger_list: ChargerList,
  tco_comparison: TcoComparison,
  // Subscription
  subscription_quote: SubscriptionQuote,
  // Service
  service_slots: ServiceSlots,
  // Service
  service_status: ServiceStatus,
  invoice_breakdown: EstimatedBillCard,
  // Documents
  document_gallery: DocumentGallery,
  // Roadside
  rsa_dispatch: RsaDispatch,
  // Lifestyle
  lifestyle_quiz: LifestyleQuiz,
  model_recommendations: ModelRecommendationGrid,
  // Phase D
  visualizer_result: VisualizerResult,
  test_drive_route: TestDriveRoute,
  document_onboarding: DocumentOnboarding,
  delivery_timeline: DeliveryTimeline,
  first_drive_feedback: FirstDriveFeedback,
  app_pairing_steps: AppPairingSteps,
  home_charger_install: HomeChargerInstall,
  recall_notice: RecallNotice,
  loaner_card: LoanerCard,
  accident_fnol: AccidentFnol,
  warranty_status: WarrantyStatus,
  upgrade_offer: UpgradeOffer,
  loyalty_card: LoyaltyCard,
  referral_link: ReferralLink,
  lifecycle_milestone: LifecycleMilestone,
  carbon_coach: CarbonCoach,
  // Phase I — Concierge Plus
  concierge_plus_tiers: ConciergePlusTiers,
  concierge_plus_status: ConciergePlusTiers,
  // Phase J — Revenue acceleration: warm dealer handoff
  dealer_handoff: DealerHandoff,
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
