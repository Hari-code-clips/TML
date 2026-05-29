/**
 * Shared domain types for the Tata Motors Sales Concierge frontend.
 * These mirror the backend Pydantic models (ARCHITECTURE.md §6, §2.1).
 */

export interface VisualPayload {
  type:
    // Phase A-C
    | "model_card"
    | "model_comparison"
    | "emi_panel"
    | "insurance_panel"
    | "exchange_panel"
    | "finance_triple"
    | "subscription_quote"
    | "trip_map"
    | "trip_plan"
    | "charger_list"
    | "tco_comparison"
    | "service_status"
    | "service_slots"
    | "invoice_breakdown"
    | "document_gallery"
    | "rsa_dispatch"
    | "lifestyle_quiz"
    | "model_recommendations"
    | "generated_image"
    | "none"
    // Phase D
    | "visualizer_result"
    | "test_drive_route"
    | "document_onboarding"
    | "delivery_timeline"
    | "first_drive_feedback"
    | "app_pairing_steps"
    | "home_charger_install"
    | "recall_notice"
    | "loaner_card"
    | "accident_fnol"
    | "warranty_status"
    | "upgrade_offer"
    | "loyalty_card"
    | "referral_link"
    | "lifecycle_milestone"
    | "carbon_coach"
    // Phase I — Concierge Plus
    | "concierge_plus_tiers"
    | "concierge_plus_status"
    // Phase J — Revenue acceleration: warm dealer handoff
    | "dealer_handoff";
  data: Record<string, unknown>;
  layout_hint: "right_panel" | "above_chat" | "full_screen" | "overlay";
}

export interface SubAgentOutput {
  summary: string;
  structured: Record<string, unknown>;
  visual_hint?: string;
  pending_confirmations: GatedAction[];
  partial: boolean;
}

export interface GatedAction {
  token: string;
  tool: string;
  summary: string;
  expires_in_seconds: number;
}

export interface NextAction {
  label: string;
  hint_text: string;
  target_intent: string | null;
}

export interface Turn {
  id: string;
  role: "user" | "concierge";
  text: string;
  visual_payload: VisualPayload | null;
  provider_used: string | null;
  latency_ms: Record<string, number> | null;
  created_at: string;
}

export interface Session {
  id: string;
  customer_id: string | null;
  started_at: string;
  turns?: Turn[];
}
