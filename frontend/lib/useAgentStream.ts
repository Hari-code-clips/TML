"use client";

/**
 * useAgentStream — Direct single-agent SSE stream hook (Phase H.3).
 *
 * Variant of useTurnStreamWithContext that hits /api/agents/{name}/turns
 * instead of the regular sessions endpoint. Bypasses intent router.
 *
 * Uses the same ConversationStore so the ConciergeDrawer renders identically.
 */

import { useCallback } from "react";
import { streamAgentTurn } from "./stream-client";
import { useConversationStore } from "./store";
import { speak } from "./voice";
import type { VisualPayload } from "./types";

export function useAgentStream(agentName: string) {
  const {
    appendUserTurn,
    appendConciergeBubble,
    appendTokenDelta,
    finalizeConciergeBubble,
    setVisualPayload,
    setCurrentBubbleMedia,
    setPendingGated,
    setActiveSubAgents,
    setIsStreaming,
    setSuggestedNextActions,
    clearSuggestedNextActions,
    isStreaming,
    theaterAgentStarted,
    theaterAgentComplete,
    theaterClear,
    appendTurnThinkingBullet,
    clearTurnThinking,
  } = useConversationStore();

  const send = useCallback(
    async (text: string) => {
      if (isStreaming) return;

      appendUserTurn(text);
      appendConciergeBubble();
      clearSuggestedNextActions();
      theaterClear();
      clearTurnThinking();
      setCurrentBubbleMedia(null);

      try {
        const stream = streamAgentTurn(agentName, text);

        for await (const event of stream) {
          switch (event.type) {
            case "turn.start":
              break;

            case "intent.extracted":
              setActiveSubAgents(event.data.active_sub_agents);
              break;

            case "subagent.started":
              theaterAgentStarted(event.data.name);
              break;

            case "subagent.complete":
              theaterAgentComplete(event.data.name);
              break;

            case "agent.thinking":
              appendTurnThinkingBullet(event.data.name, event.data.bullet);
              break;

            case "token.delta":
              appendTokenDelta(event.data.text);
              break;

            case "visual.payload": {
              const payload = event.data as VisualPayload;
              setVisualPayload(payload);
              setCurrentBubbleMedia(payload);
              break;
            }

            case "gated.surfaced":
              setPendingGated(event.data);
              break;

            case "turn.complete":
              finalizeConciergeBubble();
              setActiveSubAgents([]);
              theaterClear();
              if (event.data.final_message) {
                speak(event.data.final_message);
              }
              if (event.data.visual_payload) {
                setVisualPayload(event.data.visual_payload as VisualPayload);
              }
              if (event.data.suggested_next_actions?.length) {
                setSuggestedNextActions(event.data.suggested_next_actions);
              }
              break;

            case "error":
              finalizeConciergeBubble();
              setActiveSubAgents([]);
              theaterClear();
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
      agentName,
      isStreaming,
      appendUserTurn,
      appendConciergeBubble,
      appendTokenDelta,
      finalizeConciergeBubble,
      setVisualPayload,
      setCurrentBubbleMedia,
      setPendingGated,
      setActiveSubAgents,
      setIsStreaming,
      setSuggestedNextActions,
      clearSuggestedNextActions,
      theaterAgentStarted,
      theaterAgentComplete,
      theaterClear,
      appendTurnThinkingBullet,
      clearTurnThinking,
    ],
  );

  return { send, isStreaming };
}
