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
    setCurrentBubbleMedia,
    setPendingGated,
    setActiveSubAgents,
    setIsStreaming,
    setSuggestedNextActions,
    clearSuggestedNextActions,
    isStreaming,
    locale,
    setLocale,
    theaterAgentStarted,
    theaterAgentPartial,
    theaterAgentComplete,
    theaterClear,
    appendTurnThinkingBullet,
    clearTurnThinking,
  } = useConversationStore();

  const send = useCallback(
    async (text: string, gated_confirmation_token?: string) => {
      if (!sessionId || isStreaming) return;

      appendUserTurn(text);
      appendConciergeBubble();
      // Clear chips, theater, and thinking trace at the start of each turn
      clearSuggestedNextActions();
      theaterClear();
      clearTurnThinking();
      setCurrentBubbleMedia(null);

      // Effective locale for THIS turn — starts as the picker value, can be
      // overridden by a `language.detected` SSE event. The TTS call at
      // turn.complete uses this local value so Sarvam speaks in the
      // detected language even if the picker hadn't updated yet.
      let turnLocale = locale;

      try {
        const stream = streamTurnWithContext(sessionId, text, currentTab, {
          gated_confirmation_token,
          locale,
        });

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

            case "subagent.partial":
              theaterAgentPartial(event.data.name);
              break;

            case "subagent.complete":
              theaterAgentComplete(event.data.name);
              break;

            case "token.delta":
              appendTokenDelta(event.data.text);
              break;

            case "agent.thinking":
              appendTurnThinkingBullet(event.data.name, event.data.bullet);
              break;

            case "visual.payload": {
              const payload = event.data as VisualPayload;
              setVisualPayload(payload);
              // Also attach to the bubble for inline display (H.4)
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
                speak(event.data.final_message, { lang: turnLocale });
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

            case "language.detected":
              if (event.data.auto_overridden) {
                // Track the override locally so the TTS call below uses
                // the right `lang`, and persist it to the store so the
                // LanguagePicker UI flips.
                turnLocale = event.data.detected_locale;
                setLocale(event.data.detected_locale);
                appendTokenDelta(
                  ` [auto-detected ${event.data.detected_locale} — replying in your language…]\n\n`,
                );
              }
              break;

            case "stream.reconnecting":
              // Surface a short hint via token-delta so it appears inline
              // in the streaming concierge bubble. Cleared by subsequent
              // real tokens or by `finalizeConciergeBubble`.
              appendTokenDelta(
                ` [reconnecting · attempt ${event.data.attempt}…]`,
              );
              break;

            case "stream.dropped":
              // Mid-stream failure — finalise the bubble gracefully and
              // surface the reason. The user can resend their last message.
              appendTokenDelta(
                ` [connection lost: ${event.data.reason}]`,
              );
              finalizeConciergeBubble();
              setActiveSubAgents([]);
              theaterClear();
              setIsStreaming(false);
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
      locale,
      setLocale,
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
      theaterAgentPartial,
      theaterAgentComplete,
      theaterClear,
      appendTurnThinkingBullet,
      clearTurnThinking,
    ],
  );

  return { send, isStreaming };
}
