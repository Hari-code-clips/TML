"use client";

/**
 * /subscription — Orix subscription quote screen.
 * Left: vehicle image + city info + Orix pill.
 * Right: SubscriptionQuote with tenure tabs + transcript.
 */

import { useEffect, useRef, useCallback } from "react";
import TopBar from "@/components/design-system/TopBar";
import TranscriptBubble from "@/components/concierge/TranscriptBubble";
import TypingIndicator from "@/components/concierge/TypingIndicator";
import ChatInput from "@/components/concierge/ChatInput";
import GatedActionPrompt from "@/components/concierge/GatedActionPrompt";
import SubscriptionQuote from "@/components/visual/SubscriptionQuote";
import { createSession } from "@/lib/api";
import { useConversationStore } from "@/lib/store";
import { useTurnStream } from "@/lib/useTurnStream";

const GREETING =
  "I can quote you an Orix all-inclusive subscription: vehicle, insurance, maintenance, road tax, and 24x7 roadside in one monthly payment. Which Tata model are you interested in?";

const CITIES = ["Bengaluru", "Mumbai", "Delhi-NCR", "Hyderabad", "Pune"];

export default function SubscriptionPage() {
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
  } = useConversationStore();

  const { send } = useTurnStream(sessionId);
  const greeted = useRef(false);

  useEffect(() => {
    if (greeted.current) return;
    greeted.current = true;
    appendConciergeBubble();
    const words = GREETING.split(" ");
    let i = 0;
    function tick() {
      if (i < words.length) {
        appendTokenDelta((i === 0 ? "" : " ") + words[i++]);
        setTimeout(tick, 16);
      } else {
        finalizeConciergeBubble();
      }
    }
    tick();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (sessionId) return;
    createSession().then((s) => setSessionId(s.id));
  }, [sessionId, setSessionId]);

  const handleSend = useCallback(
    async (text: string) => {
      if (!sessionId || isStreaming) return;
      await send(text);
    },
    [sessionId, isStreaming, send],
  );

  const payloadData = visualPayload?.data ?? {};
  const hasQuote = Boolean(
    payloadData.quote || payloadData.monthly_inr || payloadData.compare_tenures,
  );
  const quoteData = (payloadData.quote as Record<string, unknown>) ?? payloadData;
  const modelId = (quoteData.model_id as string) ?? "";

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <TopBar pageTitle="Tata Subscription" />

      <main className="flex-1 flex flex-col lg:flex-row gap-0 max-w-screen-xl mx-auto w-full px-4 py-6">
        {/* Left: Vehicle info */}
        <div className="flex-1 flex flex-col gap-4 lg:pr-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="font-display text-2xl text-on-background font-semibold">
                {modelId
                  ? modelId.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
                  : "Tata Subscription"}
              </h1>
              <p className="text-sm text-on-surface-variant mt-1">
                All-inclusive monthly subscription
              </p>
            </div>
            <div className="text-xs border border-outline-variant rounded-full px-3 py-1.5 text-on-surface-variant">
              Powered by Orix
            </div>
          </div>

          {/* Vehicle placeholder area */}
          <div className="bg-surface-container-lowest border border-outline-variant rounded-xl aspect-video flex items-center justify-center overflow-hidden">
            <p className="text-on-surface-variant text-sm">Vehicle image</p>
          </div>

          {/* Supported cities */}
          <div>
            <p className="font-mono text-xs text-on-surface-variant uppercase tracking-wider mb-2">
              Available in 5 cities
            </p>
            <div className="flex flex-wrap gap-2">
              {CITIES.map((city) => (
                <span
                  key={city}
                  className="text-xs border border-outline-variant rounded-full px-3 py-1 text-on-surface"
                >
                  {city}
                </span>
              ))}
            </div>
          </div>

          {/* Quick start prompts */}
          {!hasQuote && (
            <div className="flex flex-col gap-2">
              <p className="text-xs text-on-surface-variant">Try asking:</p>
              {[
                "Nexon EV subscription in Bengaluru for 24 months",
                "Compare subscription tenures for Harrier in Mumbai",
                "Curvv ICE subscription, Delhi-NCR, 36 months",
              ].map((q) => (
                <button
                  key={q}
                  onClick={() => handleSend(q)}
                  className="text-sm text-primary border border-primary/20 rounded-lg px-3 py-2 hover:bg-primary/5 transition-colors text-left"
                >
                  {q}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Quote + transcript */}
        <div className="w-full lg:w-96 flex flex-col border-t lg:border-t-0 lg:border-l border-outline-variant pt-4 lg:pt-0 lg:pl-6 gap-4">
          {hasQuote && (
            <SubscriptionQuote data={payloadData} onSendTurn={handleSend} />
          )}

          <div className="flex-1 overflow-y-auto flex flex-col gap-3 min-h-[200px] max-h-[360px]">
            {transcript.map((bubble) => (
              <TranscriptBubble key={bubble.id} role={bubble.role} streaming={bubble.streaming}>{bubble.text || (bubble.streaming ? "" : "...")}</TranscriptBubble>
            ))}
            {isStreaming && <TypingIndicator />}
          </div>

          {pendingGated && (
            <GatedActionPrompt
              action={pendingGated}
              sessionId={sessionId ?? ""}
              onConfirmed={(token) => {
                const lastUser = [...transcript].reverse().find((e) => e.role === "user");
                if (lastUser && sessionId) send(lastUser.text, token);
              }}
            />
          )}

          <ChatInput
            onSubmit={handleSend}
            disabled={isStreaming || !!pendingGated}
            placeholder="Ask about subscription pricing..."
          />
        </div>
      </main>
    </div>
  );
}
