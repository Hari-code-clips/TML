"use client";

/**
 * useTurnStream — React hook that sends a user message and dispatches
 * each SSE event into the Zustand conversation store.
 *
 * UI.md §5 streaming behavior contract.
 */

import { useCallback } from "react";
import { streamTurn } from "./stream-client";
import { useConversationStore } from "./store";
import { speak } from "./voice";
import type { VisualPayload } from "./types";

export function useTurnStream(sessionId: string | null) {
  const {
    appendUserTurn,
    appendConciergeBubble,
    appendTokenDelta,
    finalizeConciergeBubble,
    setVisualPayload,
    setPendingGated,
    setActiveSubAgents,
    setIsStreaming,
    setSuggestedNextActions,
    clearSuggestedNextActions,
    isStreaming,
    locale,
  } = useConversationStore();

  const send = useCallback(
    async (text: string, gated_confirmation_token?: string) => {
      if (!sessionId || isStreaming) return;

      // 1. Immediately show the user's message
      appendUserTurn(text);

      // 2. Open a streaming concierge bubble
      appendConciergeBubble();
      // 3. Clear stale chip suggestions; new ones arrive on turn.complete
      clearSuggestedNextActions();

      try {
        const stream = streamTurn(sessionId, text, {
          gated_confirmation_token,
          locale,
        });

        for await (const event of stream) {
          switch (event.type) {
            case "turn.start":
              // Already handled above — bubble is open
              break;

            case "intent.extracted":
              setActiveSubAgents(event.data.active_sub_agents);
              break;

            case "subagent.started":
              // Could surface typing indicator per sub-agent (store has activeSubAgents)
              break;

            case "subagent.partial":
              // Partial result — no UI change needed for M4
              break;

            case "subagent.complete":
              // Sub-agent done — no individual UI update needed for M4
              break;

            case "token.delta":
              appendTokenDelta(event.data.text);
              break;

            case "visual.payload": {
              const payload = event.data as VisualPayload;
              setVisualPayload(payload);
              break;
            }

            case "gated.surfaced":
              setPendingGated(event.data);
              break;

            case "turn.complete":
              // Finalize the streaming bubble
              finalizeConciergeBubble();
              setActiveSubAgents([]);
              // Read the final message via TTS
              if (event.data.final_message) {
                speak(event.data.final_message, { lang: locale });
              }
              // Persist visual payload from turn.complete if visual.payload event missed
              if (event.data.visual_payload) {
                setVisualPayload(event.data.visual_payload as VisualPayload);
              }
              // Surface cross-sell chip suggestions
              if (event.data.suggested_next_actions?.length) {
                setSuggestedNextActions(event.data.suggested_next_actions);
              }
              break;

            case "error":
              // Finalize with error
              finalizeConciergeBubble();
              setActiveSubAgents([]);
              break;
          }
        }
      } catch {
        finalizeConciergeBubble();
        setIsStreaming(false);
        setActiveSubAgents([]);
      }
    },
    [
      sessionId,
      isStreaming,
      appendUserTurn,
      appendConciergeBubble,
      appendTokenDelta,
      finalizeConciergeBubble,
      setVisualPayload,
      setPendingGated,
      setActiveSubAgents,
      setIsStreaming,
    ],
  );

  return { send, isStreaming };
}
