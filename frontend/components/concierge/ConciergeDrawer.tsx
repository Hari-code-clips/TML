"use client";

/**
 * ConciergeDrawer — Persistent right-rail conversation surface.
 *
 * Design spec §E.3:
 *   - Default (collapsed): 56px wide column, vertical voice icon + chat icon.
 *   - Expanded: slides to 420px. Main content compresses via CSS grid.
 *   - Sends context-aware turns: includes current tab in payload.
 *   - State preserved across tab switches via global Zustand store.
 *   - On mobile (<768px): becomes a bottom sheet.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import TranscriptBubble from "./TranscriptBubble";
import TypingIndicator from "./TypingIndicator";
import ChatInput from "./ChatInput";
import GatedActionPrompt from "./GatedActionPrompt";
import VoiceButton from "./VoiceButton";
import NextActionChips from "./NextActionChips";
import { cn } from "@/lib/cn";
import { createSession } from "@/lib/api";
import { useConversationStore } from "@/lib/store";
import { useTurnStreamWithContext } from "@/lib/useTurnStreamWithContext";
import { createSpeechRecognition, type VoiceState } from "@/lib/voice";
import type { TabKey } from "@/components/design-system/TabNav";

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface ConciergeDrawerProps {
  /** The tab currently active — sent as context to the backend router. */
  currentTab: TabKey;
}

// ---------------------------------------------------------------------------
// Greeting per tab
// ---------------------------------------------------------------------------

const TAB_GREETINGS: Record<TabKey, string> = {
  explore: "Hi! What kind of Tata vehicle are you looking for? I can match your lifestyle to the perfect model.",
  quote: "I can calculate your EMI via Tata Capital, get an insurance quote from Tata AIG, or value your current car for exchange. What would you like?",
  "test-drive": "Ready to book a test drive? I can find the nearest dealer and recommend a route that shows off the car's strengths.",
  "my-vehicle": "This is your vehicle hub. Ask me about documents, trip planning, loyalty rewards, or upcoming service.",
  service: "I can check your service status, report an emergency, or explain your invoice. What do you need?",
  admin: "",
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function ConciergeDrawer({ currentTab }: ConciergeDrawerProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  /** Live transcript that's still being spoken — rendered as a hint in the chat input. */
  const [liveTranscript, setLiveTranscript] = useState("");

  const {
    sessionId,
    setSessionId,
    transcript,
    appendConciergeBubble,
    appendTokenDelta,
    finalizeConciergeBubble,
    pendingGated,
    isStreaming,
    activeSubAgents,
    suggestedNextActions,
  } = useConversationStore();

  const { send } = useTurnStreamWithContext(sessionId, currentTab);

  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<ReturnType<typeof createSpeechRecognition> | null>(null);
  const greeted = useRef<string>("");

  // ---------------------------------------------------------------------------
  // Session creation
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (sessionId) return;
    createSession()
      .then((s) => setSessionId(s.id))
      .catch(() => {/* silent — user can try again */});
  }, [sessionId, setSessionId]);

  // ---------------------------------------------------------------------------
  // Greeting: seed on first open (once per tab change while open)
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (!isExpanded) return;
    const greeting = TAB_GREETINGS[currentTab];
    if (!greeting) return;
    if (greeted.current === currentTab) return;
    greeted.current = currentTab;

    appendConciergeBubble();
    const words = greeting.split(" ");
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
  }, [isExpanded, currentTab]); // eslint-disable-line react-hooks/exhaustive-deps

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
  // Handlers
  // ---------------------------------------------------------------------------
  const handleSend = useCallback(
    (text: string) => {
      if (!sessionId || isStreaming) return;
      send(text);
    },
    [sessionId, isStreaming, send],
  );

  const handleGatedConfirmed = useCallback(
    (token: string) => {
      const lastUser = [...transcript].reverse().find((e) => e.role === "user");
      if (lastUser && sessionId) {
        send(lastUser.text, token);
      }
    },
    [transcript, sessionId, send],
  );

  const toggleVoice = useCallback(() => {
    if (voiceState === "idle") {
      // Fresh recognizer each time so the closure captures the latest handleSend
      recognitionRef.current = createSpeechRecognition({
        onTranscriptUpdate: (text) => {
          // Live preview — show the user what we're hearing in the input
          setLiveTranscript(text);
        },
        onSubmit: (text) => {
          // User stopped OR auto-submit fired after 2.5s of silence
          setVoiceState("processing");
          setLiveTranscript("");
          if (text.trim().length > 0) {
            handleSend(text);
          }
          setVoiceState("idle");
        },
        onError: () => {
          setLiveTranscript("");
          setVoiceState("idle");
        },
        silenceMs: 2500,
      });
      if (!recognitionRef.current.supported) {
        return;
      }
      recognitionRef.current.start();
      setVoiceState("listening");
    } else if (voiceState === "listening") {
      // User clicked stop — submit whatever's in the buffer
      recognitionRef.current?.stop();
    }
  }, [voiceState, handleSend]);

  // Stop the recognizer if the drawer closes while listening
  useEffect(() => {
    if (!isExpanded && voiceState === "listening") {
      recognitionRef.current?.cancel();
      setVoiceState("idle");
      setLiveTranscript("");
    }
  }, [isExpanded, voiceState]);

  // ---------------------------------------------------------------------------
  // Collapsed state (56px column)
  // ---------------------------------------------------------------------------
  if (!isExpanded) {
    return (
      <aside
        className={cn(
          "hidden lg:flex flex-col items-center justify-center gap-unit-md",
          "w-14 border-l border-outline-variant bg-surface",
          "cursor-pointer hover:bg-surface-container-low transition-colors",
        )}
        role="complementary"
        aria-label="Concierge drawer (collapsed)"
        onClick={() => setIsExpanded(true)}
        data-testid="concierge-drawer-collapsed"
      >
        <span
          className="material-symbols-outlined text-on-surface-variant text-[22px]"
          aria-hidden="true"
        >
          chat_bubble_outline
        </span>
        <span
          className="material-symbols-outlined text-on-surface-variant text-[22px]"
          aria-hidden="true"
        >
          mic
        </span>
        <span className="text-[10px] font-mono text-on-surface-variant uppercase tracking-widest rotate-90 mt-2 select-none">
          Concierge
        </span>
      </aside>
    );
  }

  // ---------------------------------------------------------------------------
  // Expanded state (420px)
  // ---------------------------------------------------------------------------
  return (
    <aside
      className={cn(
        "flex flex-col border-l border-outline-variant bg-surface",
        "w-full lg:w-[420px] h-full",
      )}
      role="complementary"
      aria-label="Concierge drawer"
      data-testid="concierge-drawer-expanded"
    >
      {/* Drawer header */}
      <div className="flex items-center justify-between px-unit-md py-unit-sm border-b border-outline-variant">
        <div className="flex items-center gap-unit-sm">
          <span
            className="material-symbols-outlined text-primary text-[20px]"
            aria-hidden="true"
          >
            support_agent
          </span>
          <span className="font-display font-bold text-body-md text-on-background">
            Concierge
          </span>
        </div>
        <div className="flex items-center gap-unit-xs">
          {/* Active sub-agent badges */}
          {activeSubAgents.length > 0 &&
            activeSubAgents.slice(0, 2).map((name) => (
              <span
                key={name}
                className="px-unit-xs py-[2px] rounded-full bg-primary-fixed text-on-primary-fixed font-mono text-label-mono uppercase text-[10px]"
              >
                {name}
              </span>
            ))}
          <button
            onClick={() => setIsExpanded(false)}
            aria-label="Collapse concierge"
            className="text-on-surface-variant hover:text-on-surface transition-colors"
            data-testid="concierge-drawer-close"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              chevron_right
            </span>
          </button>
        </div>
      </div>

      {/* Transcript */}
      <div
        className="flex-1 overflow-y-auto flex flex-col gap-unit-sm p-unit-md"
        role="log"
        aria-live="polite"
        aria-label="Conversation transcript"
        data-testid="transcript-region"
      >
        {transcript.length === 0 && (
          <p className="text-body-sm text-on-surface-variant text-center py-unit-xl">
            How can I help you today?
          </p>
        )}
        {transcript.map((entry) => (
          <TranscriptBubble
            key={entry.id}
            role={entry.role}
            streaming={entry.streaming}
          >
            {entry.text || (entry.streaming ? "" : "...")}
          </TranscriptBubble>
        ))}

        {isStreaming && !transcript.some((e) => e.streaming && e.text) && (
          <TypingIndicator />
        )}

        <div ref={transcriptEndRef} aria-hidden="true" />
      </div>

      {/* Gated action prompt */}
      {pendingGated && sessionId && (
        <div className="px-unit-md pb-unit-sm">
          <GatedActionPrompt
            action={pendingGated}
            sessionId={sessionId}
            onConfirmed={handleGatedConfirmed}
          />
        </div>
      )}

      {/* Next-action chip row (cross-sell suggestions) */}
      {suggestedNextActions.length > 0 && !pendingGated && (
        <div className="px-unit-md pb-unit-xs">
          <NextActionChips
            actions={suggestedNextActions}
            onPick={handleSend}
            disabled={isStreaming}
          />
        </div>
      )}

      {/* Input row */}
      <div className="px-unit-md pb-unit-md pt-unit-sm border-t border-outline-variant flex items-end gap-unit-sm">
        <div className="flex-1">
          <ChatInput
            onSubmit={handleSend}
            disabled={isStreaming || pendingGated !== null}
            placeholder="Ask the concierge..."
            liveTranscript={voiceState === "listening" ? liveTranscript : undefined}
          />
        </div>
        <VoiceButton state={voiceState} onToggle={toggleVoice} inline />
      </div>
    </aside>
  );
}
