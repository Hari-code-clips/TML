"use client";

/**
 * /ev-trip — EV trip planning screen.
 * Map-dominant layout: left 2/3 TripMap, right 1/3 trip plan + transcript.
 */

import { useEffect, useRef, useCallback } from "react";
import TopBar from "@/components/design-system/TopBar";
import TranscriptBubble from "@/components/concierge/TranscriptBubble";
import TypingIndicator from "@/components/concierge/TypingIndicator";
import ChatInput from "@/components/concierge/ChatInput";
import GatedActionPrompt from "@/components/concierge/GatedActionPrompt";
import TripMap from "@/components/visual/TripMap";
import { createSession } from "@/lib/api";
import { useConversationStore } from "@/lib/store";
import { useTurnStream } from "@/lib/useTurnStream";

const GREETING =
  "I can plan your EV trip with charging stops, find nearby chargers, and compare total cost of ownership. Which Tata EV are you planning with?";

export default function EvTripPage() {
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

  const tripData = visualPayload?.data ?? {};
  const hasTrip = Boolean(tripData.trip_plan || tripData.origin || tripData.distance_km);

  return (
    <div className="min-h-screen bg-background flex flex-col" data-theme="ev">
      <TopBar pageTitle="EV Trip Planner" />

      <main className="flex-1 flex flex-col lg:flex-row gap-0 max-w-screen-xl mx-auto w-full px-4 py-6">
        {/* Left: Map (2/3) */}
        <div className="flex-1 lg:pr-6">
          <div className="mb-4">
            <h1 className="font-display text-2xl text-on-background font-semibold">
              EV Trip Planner
            </h1>
            <div className="flex gap-3 mt-2">
              <span className="text-xs bg-primary/10 text-primary rounded-full px-3 py-1">
                Lifetime HV Battery Warranty
              </span>
              <span className="text-xs bg-primary/10 text-primary rounded-full px-3 py-1">
                26,000+ charging stations
              </span>
            </div>
          </div>

          {hasTrip ? (
            <TripMap data={tripData} onSendTurn={handleSend} />
          ) : (
            <div className="bg-surface-container-lowest border border-outline-variant border-dashed rounded-xl flex items-center justify-center min-h-[360px]">
              <div className="text-center p-8">
                <p className="text-4xl mb-3">route</p>
                <p className="font-mono text-xs text-on-surface-variant uppercase tracking-wider">
                  Your route will appear here
                </p>
                <p className="text-sm text-on-surface-variant mt-2">
                  Try: Plan a Bangalore to Mysore trip in my Nexon EV
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Right: transcript (1/3) */}
        <div className="w-full lg:w-80 flex flex-col border-t lg:border-t-0 lg:border-l border-outline-variant pt-4 lg:pt-0 lg:pl-6">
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
              placeholder="Plan a trip or find chargers..."
            />
          </div>
        </div>
      </main>
    </div>
  );
}
