/**
 * Shared domain types for the Tata Motors Sales Concierge frontend.
 * These mirror the backend Pydantic models (ARCHITECTURE.md §6, §2.1).
 */

export interface VisualPayload {
  type:
    | "model_card"
    | "model_comparison"
    | "emi_panel"
    | "insurance_panel"
    | "exchange_panel"
    | "subscription_quote"
    | "trip_map"
    | "service_status"
    | "document_gallery"
    | "rsa_dispatch"
    | "generated_image"
    | "none";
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
