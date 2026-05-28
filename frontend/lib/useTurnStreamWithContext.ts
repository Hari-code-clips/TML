"use client";

/**
 * useTurnStreamWithContext — Like useTurnStream but includes a `context.tab`
 * field in every turn request so the intent router can weight routing toward
 * agents that serve the current tab (spec §E.3).
 */

import { useCallback } from "react";
import { streamTurnWithContext } from "./stream-client";
import { useConversationStore } from "./store";
import { speak } from "./voice";
import type { VisualPayload } from "./types";
import type { TabKey } from "@/components/design-system/TabNav";

export function useTurnStreamWithContext(
  sessionId: string | null,
  currentTab: TabKey,
) {
  const {
    appendUserTurn,
    appendConciergeBubble,
    appendTokenDelta,
    finalizeConciergeBubble,
    setVisualPayload,
    setPendingGated,
    setActiveSubAgents,
    setIsStreaming,
    isStreaming,
  } = useConversationStore();

  const send = useCallback(
    async (text: string, gated_confirmation_token?: string) => {
      if (!sessionId || isStreaming) return;

      appendUserTurn(text);
      appendConciergeBubble();

      try {
        const stream = streamTurnWithContext(sessionId, text, currentTab, {
          gated_confirmation_token,
        });

        for await (const event of stream) {
          switch (event.type) {
            case "turn.start":
              break;

            case "intent.extracted":
              setActiveSubAgents(event.data.active_sub_agents);
              break;

            case "subagent.started":
            case "subagent.partial":
            case "subagent.complete":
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
              finalizeConciergeBubble();
              setActiveSubAgents([]);
              if (event.data.final_message) {
                speak(event.data.final_message);
              }
              if (event.data.visual_payload) {
                setVisualPayload(event.data.visual_payload as VisualPayload);
              }
              break;

            case "error":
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
      currentTab,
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
