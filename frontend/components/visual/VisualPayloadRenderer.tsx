"use client";

/**
 * VisualPayloadRenderer — registry-based dispatcher for visual payloads.
 * ARCHITECTURE.md §6, UI.md §3.3.
 *
 * Maps payload type → React component. Unknown types render a Placeholder card.
 */

import type { VisualPayload } from "@/lib/types";
import ModelCard from "./ModelCard";
import EmiPanelMini from "./EmiPanelMini";
import VisualPayloadPlaceholder from "./VisualPayloadPlaceholder";

type VisualComponent = React.FC<{ data: Record<string, unknown>; onSendTurn?: (text: string) => void }>;

const REGISTRY: Partial<Record<VisualPayload["type"], VisualComponent>> = {
  model_card: ModelCard,
  emi_panel: EmiPanelMini,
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
