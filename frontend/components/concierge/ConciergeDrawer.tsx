"use client";

/**
 * ConciergeDrawer — Floating right-side panel (420px wide, full height).
 *
 * - Collapsed by default. Opens via floating chat bubble button OR mic key
 *   in BottomUtilityBar, OR programmatically via openDrawer().
 * - On /concierge route the drawer is auto-open.
 * - On mobile (<768px): full-width bottom sheet variant.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import TranscriptBubble from "./TranscriptBubble";
import TypingIndicator from "./TypingIndicator";
import NextActionChips from "./NextActionChips";
import GatedActionPrompt from "./GatedActionPrompt";
import VoiceButton from "./VoiceButton";
import DispatchTheater from "./DispatchTheater";
import ThinkingTrace from "./ThinkingTrace";
import InlineMediaPanel from "./InlineMediaPanel";
import { cn } from "@/lib/cn";
import { createSession } from "@/lib/api";
import { useConversationStore } from "@/lib/store";
import { useTurnStreamWithContext } from "@/lib/useTurnStreamWithContext";
import { createSpeechRecognition, type VoiceState } from "@/lib/voice";
import type { TabKey } from "@/components/design-system/TabNav";
import { usePlus } from "@/lib/usePlus";

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface ConciergeDrawerProps {
  currentTab: TabKey;
  /** When true, the drawer starts open (e.g. /concierge model-detail route). */
  defaultOpen?: boolean;
  /** Ref callback so ConciergeLayout can open the drawer programmatically. */
  onRef?: (api: { open: () => void; triggerVoice: () => void; openWithMessage: (msg: string) => void }) => void;
}

// ---------------------------------------------------------------------------
// Tab greetings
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

export default function ConciergeDrawer({
  currentTab,
  defaultOpen = false,
  onRef,
}: ConciergeDrawerProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const [liveTranscript, setLiveTranscript] = useState("");
  const [inputValue, setInputValue] = useState("");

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
    dispatchTheater,
    currentTurnThinking,
    currentBubbleMedia,
  } = useConversationStore();

  const { send } = useTurnStreamWithContext(sessionId, currentTab);
  const { tier: plusTier, isPlus } = usePlus();
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<ReturnType<typeof createSpeechRecognition> | null>(null);
  const greeted = useRef<string>("");
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // ---------------------------------------------------------------------------
  // Expose imperative API to parent
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (!onRef) return;
    onRef({
      open: () => setIsOpen(true),
      triggerVoice: () => {
        setIsOpen(true);
        // small delay so drawer renders before voice starts
        setTimeout(toggleVoice, 300);
      },
      openWithMessage: (msg: string) => {
        setIsOpen(true);
        // Set the message in the input after a brief delay for drawer to render
        setTimeout(() => {
          setInputValue(msg);
        }, 100);
      },
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------------------
  // Session
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (sessionId) return;
    createSession()
      .then((s) => setSessionId(s.id))
      .catch(() => {});
  }, [sessionId, setSessionId]);

  // ---------------------------------------------------------------------------
  // Greeting
  // ---------------------------------------------------------------------------
  useEffect(() => {
    if (!isOpen) return;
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
  }, [isOpen, currentTab]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------------------
  // Auto-scroll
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
      setInputValue("");
      send(text);
    },
    [sessionId, isStreaming, send],
  );

  const handleInputKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        const trimmed = inputValue.trim();
        if (trimmed) handleSend(trimmed);
      }
    },
    [inputValue, handleSend],
  );

  const handleGatedConfirmed = useCallback(
    (token: string) => {
      const lastUser = [...transcript].reverse().find((e) => e.role === "user");
      if (lastUser && sessionId) send(lastUser.text, token);
    },
    [transcript, sessionId, send],
  );

  const toggleVoice = useCallback(() => {
    if (voiceState === "idle") {
      recognitionRef.current = createSpeechRecognition({
        onTranscriptUpdate: (text) => setLiveTranscript(text),
        onSubmit: (text) => {
          setVoiceState("processing");
          setLiveTranscript("");
          if (text.trim().length > 0) handleSend(text);
          setVoiceState("idle");
        },
        onError: () => {
          setLiveTranscript("");
          setVoiceState("idle");
        },
        silenceMs: 2500,
      });
      if (!recognitionRef.current.supported) return;
      recognitionRef.current.start();
      setVoiceState("listening");
    } else if (voiceState === "listening") {
      recognitionRef.current?.stop();
    }
  }, [voiceState, handleSend]);

  // Stop recognizer when drawer closes
  useEffect(() => {
    if (!isOpen && voiceState === "listening") {
      recognitionRef.current?.cancel();
      setVoiceState("idle");
      setLiveTranscript("");
    }
  }, [isOpen, voiceState]);

  // ---------------------------------------------------------------------------
  // Floating chat button (visible when closed)
  // ---------------------------------------------------------------------------
  const floatingButton = (
    <button
      onClick={() => setIsOpen(true)}
      aria-label="Open Tata AI concierge"
      data-testid="concierge-floating-btn"
      className={cn(
        "fixed bottom-20 right-4 z-40",
        "w-14 h-14 rounded-full",
        "bg-primary-container border-2 border-primary text-primary",
        "flex items-center justify-center",
        "shadow-glow hover:shadow-float transition-all duration-200",
        "hover:scale-105",
      )}
    >
      <span className="material-symbols-outlined text-[26px]" aria-hidden="true">
        chat_bubble
      </span>
    </button>
  );

  // ---------------------------------------------------------------------------
  // Collapsed — only floating button visible
  // ---------------------------------------------------------------------------
  if (!isOpen) {
    return floatingButton;
  }

  // ---------------------------------------------------------------------------
  // Expanded drawer
  // ---------------------------------------------------------------------------
  const canSend = inputValue.trim().length > 0 && !isStreaming && !pendingGated;

  return (
    <>
      {/* Backdrop on mobile */}
      <div
        className="fixed inset-0 z-40 bg-black/60 lg:hidden"
        onClick={() => setIsOpen(false)}
        aria-hidden="true"
      />

      {/* Drawer panel */}
      <aside
        className={cn(
          "fixed top-0 right-0 z-50",
          "w-full sm:w-[420px] h-full",
          "flex flex-col",
          "bg-surface-container-lowest border-l border-outline-variant",
          "animate-[slideInRight_200ms_ease-out]",
        )}
        role="complementary"
        aria-label="Tata AI Concierge"
        data-testid="concierge-drawer-expanded"
      >
        {/* Header */}
        <div className="flex-shrink-0 flex items-center justify-between px-unit-md py-unit-sm border-b border-outline-variant h-14">
          <div className="flex items-center gap-unit-sm">
            <div className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center border border-outline-variant">
              <span className="material-symbols-outlined text-[16px] text-primary" aria-hidden="true">
                support_agent
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display font-bold text-body-md text-on-surface leading-none">
                  Tata AI
                </span>
                {/* Concierge Plus tier pill */}
                {isPlus && plusTier && (
                  <span
                    className={`font-mono text-[8px] uppercase tracking-widest px-1.5 py-0.5 rounded-full border ${
                      plusTier === "platinum"
                        ? "text-primary border-primary/50"
                        : plusTier === "gold"
                          ? "text-[#F0B100] border-[#F0B100]/50"
                          : "text-[#C0C0C0] border-[#C0C0C0]/50"
                    }`}
                    data-testid="drawer-plus-badge"
                  >
                    {plusTier.toUpperCase()}
                  </span>
                )}
              </div>
              {/* Active Agent pill */}
              <div className="flex items-center gap-1 mt-[2px]">
                <span className="w-1.5 h-1.5 rounded-full bg-status-success inline-block" aria-hidden="true" />
                <span className="font-mono text-[10px] text-status-success uppercase tracking-widest">
                  ACTIVE AGENT
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-unit-xs">
            {/* Sub-agent badges */}
            {activeSubAgents.slice(0, 2).map((name) => (
              <span
                key={name}
                className="px-2 py-[2px] rounded-full bg-primary-container text-on-primary-container font-mono text-[10px] uppercase tracking-wider"
              >
                {name}
              </span>
            ))}
            {/* Close */}
            <button
              onClick={() => setIsOpen(false)}
              aria-label="Close concierge"
              className="w-8 h-8 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
              data-testid="concierge-drawer-close"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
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
          {transcript.map((entry, idx) => {
            const isLastBubble = idx === transcript.length - 1;
            const hasInlineMedia =
              entry.role === "concierge" &&
              isLastBubble &&
              currentBubbleMedia != null;

            return (
              <div key={entry.id} className="flex flex-col gap-[4px]">
                <TranscriptBubble
                  role={entry.role}
                  streaming={entry.streaming}
                  media={
                    hasInlineMedia ? (
                      <InlineMediaPanel visualPayload={currentBubbleMedia!} />
                    ) : undefined
                  }
                >
                  {entry.text || (entry.streaming ? "" : "...")}
                </TranscriptBubble>
                {/* Typing hint below last streaming concierge bubble */}
                {entry.streaming && entry.role === "concierge" && !entry.text && (
                  <span className="self-start font-mono text-[11px] italic text-on-surface-variant pl-1">
                    Concierge is typing...
                  </span>
                )}
                {/* Phase H.2 — Thinking trace under last concierge bubble */}
                {entry.role === "concierge" &&
                  isLastBubble &&
                  Object.keys(currentTurnThinking).length > 0 && (
                    <ThinkingTrace
                      agents={currentTurnThinking}
                      isStreaming={isStreaming}
                    />
                  )}
              </div>
            );
          })}

          {isStreaming && !transcript.some((e) => e.streaming) && (
            <TypingIndicator />
          )}

          <div ref={transcriptEndRef} aria-hidden="true" />
        </div>

        {/* Dispatch theater — only when >= 2 sub-agents active */}
        {dispatchTheater?.active &&
          Object.keys(dispatchTheater.agents).length >= 2 && (
            <div className="flex-shrink-0 px-unit-md pb-unit-sm">
              <DispatchTheater agents={dispatchTheater.agents} />
            </div>
          )}

        {/* Gated action prompt */}
        {pendingGated && sessionId && (
          <div className="flex-shrink-0 px-unit-md pb-unit-sm">
            <GatedActionPrompt
              action={pendingGated}
              sessionId={sessionId}
              onConfirmed={handleGatedConfirmed}
            />
          </div>
        )}

        {/* Quick chips above input */}
        {suggestedNextActions.length > 0 && !pendingGated && (
          <div className="flex-shrink-0 px-unit-md pb-unit-xs">
            <NextActionChips
              actions={suggestedNextActions}
              onPick={handleSend}
              disabled={isStreaming}
            />
          </div>
        )}

        {/* Live voice transcript hint */}
        {voiceState === "listening" && liveTranscript && (
          <div className="flex-shrink-0 mx-unit-md mb-unit-xs px-unit-md py-unit-sm rounded-lg bg-primary-container border border-primary">
            <span className="font-mono text-[10px] uppercase tracking-wider text-on-primary-container/70 mr-2">
              Listening...
            </span>
            <span className="text-body-sm text-on-primary-container">{liveTranscript}</span>
          </div>
        )}

        {/* Footer: input row */}
        <div className="flex-shrink-0 px-unit-md pb-unit-md pt-unit-sm border-t border-outline-variant">
          <div className="flex items-end gap-unit-sm">
            {/* Text input */}
            <div
              className={cn(
                "flex-1 flex items-end rounded-full px-unit-md py-[10px]",
                "bg-surface-container border border-outline-variant",
                "transition-colors focus-within:border-primary/50",
              )}
            >
              <textarea
                ref={inputRef}
                value={inputValue}
                onChange={(e) => {
                  setInputValue(e.target.value);
                  const el = e.target;
                  el.style.height = "auto";
                  el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
                }}
                onKeyDown={handleInputKeyDown}
                disabled={isStreaming || !!pendingGated}
                placeholder="Type your question..."
                rows={1}
                aria-label="Type your message"
                className={cn(
                  "flex-1 resize-none bg-transparent outline-none",
                  "font-body text-body-sm text-on-surface",
                  "placeholder:text-on-surface-variant",
                  "leading-[1.5] max-h-[120px] overflow-y-auto",
                  (isStreaming || !!pendingGated) && "opacity-60",
                )}
              />
            </div>

            {/* Mic button */}
            <VoiceButton state={voiceState} onToggle={toggleVoice} inline />

            {/* Send button */}
            <button
              type="button"
              onClick={() => { const t = inputValue.trim(); if (t) handleSend(t); }}
              disabled={!canSend}
              aria-label="Send message"
              className={cn(
                "w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0",
                "transition-all duration-200",
                canSend
                  ? "bg-primary text-on-primary hover:shadow-glow"
                  : "bg-surface-container text-on-surface-variant cursor-not-allowed opacity-50",
              )}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">send</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
