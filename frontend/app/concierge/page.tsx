"use client";

/**
 * /concierge — Active conversation surface.
 * UI.md §4.2, Stitch S2 batch 1.
 *
 * Layout:
 *   TopBar
 *   <main> two-column lg: [visual left] [transcript+input right]
 *   VoiceButton (fixed bottom-right)
 *
 * Behavior:
 *   - Mount: createSession() → store sessionId → greeting bubble.
 *   - User types/speaks: append user bubble → stream turn → update store.
 *   - visual.payload: cross-fade left panel to matching component.
 *   - turn.complete: finalize bubble, speak final_message.
 *   - gated.surfaced: show GatedActionPrompt, block input.
 */

import { useEffect, useRef, useCallback, useState } from "react";
import TopBar from "@/components/design-system/TopBar";
import EntityBadge from "@/components/design-system/EntityBadge";
import TranscriptBubble from "@/components/concierge/TranscriptBubble";
import TypingIndicator from "@/components/concierge/TypingIndicator";
import ChatInput from "@/components/concierge/ChatInput";
import VoiceButton from "@/components/concierge/VoiceButton";
import GatedActionPrompt from "@/components/concierge/GatedActionPrompt";
import VisualPayloadRenderer from "@/components/visual/VisualPayloadRenderer";
import { createSession } from "@/lib/api";
import { useConversationStore } from "@/lib/store";
import { useTurnStream } from "@/lib/useTurnStream";
import { useTheme } from "@/lib/useTheme";
import {
  createSpeechRecognition,
  type VoiceState,
} from "@/lib/voice";

const GREETING =
  "Hi! I'm your Tata Motors concierge. Try asking me to show you the Nexon EV or compare two models.";

export default function ConciergePage() {
  const {
    sessionId,
    setSessionId,
    transcript,
    appendConciergeBubble,
    appendTokenDelta,
    finalizeConciergeBubble,
    visualPayload,
    pendingGated,
    isStreaming,
    activeSubAgents,
  } = useConversationStore();

  const { theme, setTheme } = useTheme();
  const { send } = useTurnStream(sessionId);

  // ---------------------------------------------------------------------------
  // EV theme switching: sniff powertrain from visual payload
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (visualPayload?.type === "model_card") {
      const powertrain = (visualPayload.data as { powertrain?: string })
        ?.powertrain ?? "";
      const isEv =
        powertrain.toUpperCase() === "EV" ||
        powertrain.toLowerCase().includes("electric");
      setTheme(isEv ? "ev" : "default");
    }
  }, [visualPayload, setTheme]);

  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");

  // ---------------------------------------------------------------------------
  // Greeting: seed a concierge bubble on mount (not via stream)
  // ---------------------------------------------------------------------------
  const greeted = useRef(false);
  useEffect(() => {
    if (greeted.current) return;
    greeted.current = true;

    // Seed the greeting directly into the store without a network call
    appendConciergeBubble();
    // Simulate token delivery for the greeting
    const words = GREETING.split(" ");
    let i = 0;
    function tick() {
      if (i < words.length) {
        appendTokenDelta((i === 0 ? "" : " ") + words[i++]);
        setTimeout(tick, 18);
      } else {
        finalizeConciergeBubble();
      }
    }
    tick();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------------------
  // Session creation
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (sessionId) return;

    createSession()
      .then((s) => setSessionId(s.id))
      .catch(() => {
        // Session creation failure is silent — user can retry by refreshing
      });
  }, [sessionId, setSessionId]);

  // ---------------------------------------------------------------------------
  // Auto-scroll transcript
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const el = transcriptEndRef.current;
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth" });
    }
  }, [transcript, isStreaming]);

  // ---------------------------------------------------------------------------
  // Submit handler (text + voice)
  // ---------------------------------------------------------------------------
  const handleSend = useCallback(
    (text: string) => {
      if (!sessionId || isStreaming) return;
      send(text);
    },
    [sessionId, isStreaming, send],
  );

  // ---------------------------------------------------------------------------
  // Voice input
  // ---------------------------------------------------------------------------
  const recognitionRef = useRef<ReturnType<
    typeof createSpeechRecognition
  > | null>(null);

  const toggleVoice = useCallback(() => {
    if (voiceState === "idle") {
      if (!recognitionRef.current) {
        recognitionRef.current = createSpeechRecognition({
          onResult: (text, isFinal) => {
            if (isFinal) {
              setVoiceState("processing");
              recognitionRef.current?.stop();
              handleSend(text);
              setVoiceState("idle");
            }
          },
          onError: () => setVoiceState("idle"),
        });
      }
      if (!recognitionRef.current.supported) {
        alert(
          "Voice input requires Chrome or Edge. Please type your message instead.",
        );
        return;
      }
      recognitionRef.current.start();
      setVoiceState("listening");
    } else if (voiceState === "listening") {
      recognitionRef.current?.stop();
      setVoiceState("idle");
    }
  }, [voiceState, handleSend]);

  // ---------------------------------------------------------------------------
  // Gated confirmation handler
  // ---------------------------------------------------------------------------
  const handleGatedConfirmed = useCallback(
    (token: string) => {
      // Re-send the last user turn with the confirmation token
      const lastUser = [...transcript]
        .reverse()
        .find((e) => e.role === "user");
      if (lastUser && sessionId) {
        send(lastUser.text, token);
      }
    },
    [transcript, sessionId, send],
  );

  // ---------------------------------------------------------------------------
  // Visual send-turn callback (for variant/color changes from ModelCard)
  // ---------------------------------------------------------------------------
  const handleVisualSendTurn = useCallback(
    (text: string) => {
      if (!isStreaming) handleSend(text);
    },
    [isStreaming, handleSend],
  );

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Top navigation bar */}
      <TopBar
        pageTitle="Sales Concierge"
        rightSlot={<EntityBadge entity="PROSPECT" />}
        evTheme={theme === "ev"}
      />

      {/* Main content area */}
      <main className="flex-1 max-w-container mx-auto w-full px-unit-lg py-unit-lg grid grid-cols-1 lg:grid-cols-[1fr_minmax(0,420px)] gap-unit-lg">

        {/* LEFT: Visual payload panel */}
        <section
          className="order-2 lg:order-1 flex flex-col"
          aria-label="Vehicle information panel"
        >
          <VisualPayloadRenderer
            payload={visualPayload}
            onSendTurn={handleVisualSendTurn}
          />
        </section>

        {/* RIGHT: Transcript + input */}
        <aside className="order-1 lg:order-2 flex flex-col gap-unit-sm h-[calc(100vh-12rem)]">

          {/* Active sub-agent badge strip */}
          {activeSubAgents.length > 0 && (
            <div className="flex gap-unit-xs flex-wrap">
              {activeSubAgents.map((name) => (
                <span
                  key={name}
                  className="px-unit-sm py-[2px] rounded-full bg-primary-fixed text-on-primary-fixed font-mono text-label-mono uppercase"
                >
                  {name}
                </span>
              ))}
            </div>
          )}

          {/* Scrollable transcript */}
          <div
            className="flex-1 overflow-y-auto flex flex-col gap-unit-sm pr-1"
            role="log"
            aria-live="polite"
            aria-label="Conversation transcript"
          >
            {transcript.map((entry) => (
              <TranscriptBubble
                key={entry.id}
                role={entry.role}
                streaming={entry.streaming}
              >
                {entry.text || (entry.streaming ? "" : "…")}
              </TranscriptBubble>
            ))}

            {/* Typing indicator while sub-agents are working but no tokens yet */}
            {isStreaming && !transcript.some((e) => e.streaming && e.text) && (
              <TypingIndicator />
            )}

            <div ref={transcriptEndRef} aria-hidden="true" />
          </div>

          {/* Gated action prompt */}
          {pendingGated && sessionId && (
            <GatedActionPrompt
              action={pendingGated}
              sessionId={sessionId}
              onConfirmed={handleGatedConfirmed}
            />
          )}

          {/* Chat input */}
          <ChatInput
            onSubmit={handleSend}
            disabled={isStreaming || pendingGated !== null}
          />
        </aside>
      </main>

      {/* Voice button — fixed bottom-right */}
      <VoiceButton state={voiceState} onToggle={toggleVoice} />

      {/* Bottom spacer so content isn't hidden behind VoiceButton on mobile */}
      <div className="h-24 lg:h-0" aria-hidden="true" />
    </div>
  );
}
