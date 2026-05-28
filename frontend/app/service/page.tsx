"use client";

/**
 * /service — Service center status screen.
 * Left: ServiceStatus with stage stepper, Right: transcript.
 */

import { useEffect, useRef, useCallback } from "react";
import TopBar from "@/components/design-system/TopBar";
import TranscriptBubble from "@/components/concierge/TranscriptBubble";
import TypingIndicator from "@/components/concierge/TypingIndicator";
import ChatInput from "@/components/concierge/ChatInput";
import GatedActionPrompt from "@/components/concierge/GatedActionPrompt";
import ServiceStatus from "@/components/visual/ServiceStatus";
import EstimatedBillCard from "@/components/visual/EstimatedBillCard";
import { createSession } from "@/lib/api";
import { useConversationStore } from "@/lib/store";
import { useTurnStream } from "@/lib/useTurnStream";

const GREETING =
  "I can check your vehicle service status, help book a slot, or explain any invoice line. What would you like to do?";

export default function ServicePage() {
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
  const hasStatus = Boolean(payloadData.service_status || payloadData.stage);
  const hasInvoice = Boolean(payloadData.invoice_explanation || payloadData.invoice_id);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <TopBar pageTitle="Service Center" />

      <main className="flex-1 flex flex-col lg:flex-row gap-0 max-w-screen-xl mx-auto w-full px-4 py-6">
        {/* Left: Service status */}
        <div className="flex-1 flex flex-col gap-4 lg:pr-6">
          <div>
            <h1 className="font-display text-2xl text-on-background font-semibold">
              Service Center
            </h1>
            <p className="text-sm text-on-surface-variant mt-1">
              Tata authorised service centers
            </p>
          </div>

          {hasStatus ? (
            <ServiceStatus data={payloadData} onSendTurn={handleSend} />
          ) : hasInvoice ? (
            <EstimatedBillCard data={payloadData} onSendTurn={handleSend} />
          ) : (
            <div className="bg-surface-container-lowest border border-outline-variant border-dashed rounded-xl flex flex-col items-center justify-center min-h-[280px] p-8 text-center">
              <p className="text-4xl mb-3">tools</p>
              <p className="font-mono text-xs text-on-surface-variant uppercase tracking-wider">
                Service status appears here
              </p>
              <div className="flex flex-col gap-2 mt-4">
                <QuickAction label="Check my vehicle status" onSubmit={handleSend} />
                <QuickAction label="Book a service slot in Bengaluru" onSubmit={handleSend} />
                <QuickAction label="Explain my invoice" onSubmit={handleSend} />
              </div>
            </div>
          )}
        </div>

        {/* Right: Transcript */}
        <div className="w-full lg:w-96 flex flex-col border-t lg:border-t-0 lg:border-l border-outline-variant pt-4 lg:pt-0 lg:pl-6">
          <div className="flex-1 overflow-y-auto flex flex-col gap-3 min-h-[300px] max-h-[500px]">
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
              placeholder="Check status, book slot, explain invoice..."
            />
          </div>
        </div>
      </main>
    </div>
  );
}

function QuickAction({ label, onSubmit }: { label: string; onSubmit: (t: string) => void }) {
  return (
    <button
      onClick={() => onSubmit(label)}
      className="text-sm text-primary border border-primary/30 rounded-lg px-3 py-2 hover:bg-primary/5 transition-colors"
    >
      {label}
    </button>
  );
}
