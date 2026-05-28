"use client";

/**
 * /finance — Triple-column Finance screen.
 * Shows EmiPanel, InsurancePanel, ExchangePanel side-by-side.
 * Right rail: Concierge transcript for finance intents.
 */

import { useEffect, useRef, useCallback } from "react";
import TopBar from "@/components/design-system/TopBar";
import TranscriptBubble from "@/components/concierge/TranscriptBubble";
import TypingIndicator from "@/components/concierge/TypingIndicator";
import ChatInput from "@/components/concierge/ChatInput";
import GatedActionPrompt from "@/components/concierge/GatedActionPrompt";
import EmiPanel from "@/components/visual/EmiPanel";
import InsurancePanel from "@/components/visual/InsurancePanel";
import ExchangePanel from "@/components/visual/ExchangePanel";
import { createSession } from "@/lib/api";
import { useConversationStore } from "@/lib/store";
import { useTurnStream } from "@/lib/useTurnStream";

const GREETING =
  "I can help with EMI calculations via Tata Capital, insurance quotes via Tata AIG, and exchange valuations. What would you like to know?";

export default function FinancePage() {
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

  // Seed greeting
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

  // Session creation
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

  // Extract finance data from visual payload
  const financeData = visualPayload?.data ?? {};
  const emiData = (financeData.emi_quote as Record<string, unknown>) ?? null;
  const insuranceData = (financeData.insurance_quote as Record<string, unknown>) ?? null;
  const exchangeData = (financeData.exchange_valuation as Record<string, unknown>) ?? null;
  const modelName = (financeData.model_id as string) ?? "";

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <TopBar pageTitle="Finance and Insurance" />

      <main className="flex-1 flex flex-col lg:flex-row gap-0 max-w-screen-xl mx-auto w-full px-4 py-6">
        {/* Left: Triple finance panels */}
        <div className="flex-1 flex flex-col gap-4 lg:pr-6">
          <div>
            <h1 className="font-display text-2xl text-on-background font-semibold">
              {modelName ? `Finance for ${modelName}` : "Finance and Insurance"}
            </h1>
            <p className="text-sm text-on-surface-variant mt-1">
              Powered by Tata Capital and Tata AIG
            </p>
          </div>

          {/* Three panels */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              {emiData ? (
                <EmiPanel data={emiData} onSendTurn={handleSend} />
              ) : (
                <EmptyPanel label="EMI Calculator" hint={"Ask: EMI for 22 lakh, 7 years, 20% down"} />
              )}
            </div>
            <div>
              {insuranceData ? (
                <InsurancePanel data={insuranceData} onSendTurn={handleSend} />
              ) : (
                <EmptyPanel label="Insurance Quote" hint={"Ask: Insurance quote for Nexon EV in Bengaluru"} />
              )}
            </div>
            <div>
              {exchangeData ? (
                <ExchangePanel data={exchangeData} onSendTurn={handleSend} />
              ) : (
                <EmptyPanel label="Exchange Valuation" hint={"Ask: Trade-in value of my Honda City 2019"} />
              )}
            </div>
          </div>
        </div>

        {/* Right: Transcript */}
        <div className="w-full lg:w-96 flex flex-col border-t lg:border-t-0 lg:border-l border-outline-variant pt-4 lg:pt-0 lg:pl-6">
          <div className="flex-1 overflow-y-auto flex flex-col gap-3 min-h-[300px] max-h-[500px] pr-1">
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

          <div className="mt-3">
            <ChatInput
              onSubmit={handleSend}
              disabled={isStreaming || !!pendingGated}
              placeholder="Ask about EMI, insurance, or exchange..."
            />
          </div>
        </div>
      </main>
    </div>
  );
}

function EmptyPanel({ label, hint }: { label: string; hint: string }) {
  return (
    <div className="bg-surface-container-lowest border border-outline-variant border-dashed rounded-xl p-6 flex flex-col gap-2 min-h-[180px] items-center justify-center text-center">
      <p className="font-mono text-xs text-on-surface-variant uppercase tracking-wider">{label}</p>
      <p className="text-xs text-on-surface-variant leading-relaxed">{hint}</p>
    </div>
  );
}
