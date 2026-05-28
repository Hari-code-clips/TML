"use client";

/**
 * /agents/[name] — Standalone agent chat page.
 *
 * Top: agent profile header (icon, display name, charter, tools).
 * Below: always-open Concierge drawer UX tied to /api/agents/{name}/turns.
 * Uses useAgentStream (Phase H.3) so only this agent responds.
 */

import { useEffect, useRef, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { useAgentStream } from "@/lib/useAgentStream";
import { useConversationStore } from "@/lib/store";
import { createSpeechRecognition, type VoiceState } from "@/lib/voice";
import VoiceButton from "@/components/concierge/VoiceButton";
import TranscriptBubble from "@/components/concierge/TranscriptBubble";
import TypingIndicator from "@/components/concierge/TypingIndicator";
import NextActionChips from "@/components/concierge/NextActionChips";
import ThinkingTrace from "@/components/concierge/ThinkingTrace";
import InlineMediaPanel from "@/components/concierge/InlineMediaPanel";
import GatedActionPrompt from "@/components/concierge/GatedActionPrompt";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

const LIFECYCLE_COLORS: Record<string, string> = {
  research: "bg-primary/15 text-primary",
  purchase: "bg-secondary-container/30 text-on-secondary-container",
  buyer: "bg-status-warning/10 text-status-warning",
  owner: "bg-status-success/10 text-status-success",
  loyalist: "bg-[#F9A825]/10 text-[#F9A825]",
};

interface AgentMeta {
  name: string;
  display_name: string;
  charter: string;
  lifecycle_stage: string;
  icon: string;
  tools: string[];
}

// Tool reversibility colour coding (approximate — safe = green, gated = yellow, irreversible = red)
const TOOL_COLOUR: Record<string, string> = {
  get_models: "text-status-success",
  get_variant: "text-status-success",
  get_on_road_price: "text-status-success",
  compare_models: "text-status-success",
  book_test_drive: "text-status-warning",
  reserve_vehicle: "text-status-error",
  get_emi: "text-status-success",
  get_insurance: "text-status-success",
  exchange_valuator: "text-status-warning",
};

export default function AgentPage() {
  const params = useParams();
  const router = useRouter();
  const agentName = params.name as string;

  const [meta, setMeta] = useState<AgentMeta | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const [liveTranscript, setLiveTranscript] = useState("");

  const recognitionRef = useRef<ReturnType<typeof createSpeechRecognition> | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const greeted = useRef(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const {
    transcript,
    appendConciergeBubble,
    appendTokenDelta,
    finalizeConciergeBubble,
    pendingGated,
    isStreaming,
    suggestedNextActions,
    currentTurnThinking,
    currentBubbleMedia,
    reset,
  } = useConversationStore();

  // Reset store when navigating to this page
  useEffect(() => {
    reset();
  }, [agentName]); // eslint-disable-line react-hooks/exhaustive-deps

  const { send } = useAgentStream(agentName);

  // Fetch agent metadata
  useEffect(() => {
    fetch(`${BACKEND_URL}/api/agents`)
      .then((r) => r.json())
      .then((agents: AgentMeta[]) => {
        const found = agents.find((a) => a.name === agentName);
        if (found) {
          setMeta(found);
        } else {
          setLoadError(true);
        }
      })
      .catch(() => setLoadError(true));
  }, [agentName]);

  // Greeting
  useEffect(() => {
    if (!meta || greeted.current) return;
    greeted.current = true;
    const greeting = `Hi! I'm your ${meta.display_name} specialist. ${meta.charter} How can I help you today?`;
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
  }, [meta]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-scroll
  useEffect(() => {
    const el = transcriptEndRef.current;
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth" });
    }
  }, [transcript, isStreaming]);

  const handleSend = useCallback(
    (text: string) => {
      if (!text.trim() || isStreaming) return;
      setInputValue("");
      send(text.trim());
    },
    [isStreaming, send],
  );

  const handleInputKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSend(inputValue);
      }
    },
    [inputValue, handleSend],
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

  if (loadError) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center flex-col gap-unit-md">
        <span className="material-symbols-outlined text-[48px] text-on-surface-variant">
          error
        </span>
        <p className="font-mono text-on-surface-variant uppercase tracking-widest text-[11px]">
          Agent &quot;{agentName}&quot; not found.
        </p>
        <button
          onClick={() => router.push("/agents")}
          className="px-unit-md py-unit-sm rounded-full border border-primary text-primary font-mono text-[10px] uppercase tracking-widest hover:bg-primary hover:text-on-primary transition-colors"
        >
          Back to catalog
        </button>
      </div>
    );
  }

  const canSend = inputValue.trim().length > 0 && !isStreaming && !pendingGated;
  const pillClass =
    meta ? (LIFECYCLE_COLORS[meta.lifecycle_stage] ?? "bg-surface-container text-on-surface-variant") : "";

  return (
    <div className="min-h-screen bg-background flex flex-col" data-testid="agent-page">
      {/* Header */}
      <div className="flex-shrink-0 border-b border-outline-variant px-unit-lg py-unit-md flex items-center gap-unit-md">
        <button
          onClick={() => router.push("/agents")}
          aria-label="Back to agent catalog"
          className="w-9 h-9 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">arrow_back</span>
        </button>

        {meta && (
          <>
            <div className="w-12 h-12 rounded-xl bg-surface-container flex items-center justify-center border border-outline-variant flex-shrink-0">
              <span className="material-symbols-outlined text-[24px] text-primary" aria-hidden="true">
                {meta.icon}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-unit-sm flex-wrap">
                <h1 className="font-display font-extrabold text-on-surface text-headline-sm">
                  {meta.display_name}
                </h1>
                <span className={cn("px-2 py-[2px] rounded-full font-mono text-[9px] uppercase tracking-widest", pillClass)}>
                  {meta.lifecycle_stage}
                </span>
              </div>
              <p className="text-body-sm text-on-surface-variant mt-[2px] line-clamp-1">
                {meta.charter}
              </p>
            </div>
          </>
        )}

        {!meta && (
          <div className="flex-1">
            <div className="h-5 w-40 bg-surface-container rounded animate-pulse" />
          </div>
        )}
      </div>

      {/* Tool chips */}
      {meta && meta.tools.length > 0 && (
        <div className="flex-shrink-0 px-unit-lg py-unit-sm border-b border-outline-variant flex flex-wrap gap-unit-xs" data-testid="agent-tools">
          {meta.tools.map((tool) => (
            <span
              key={tool}
              className={cn(
                "px-unit-sm py-[2px] rounded font-mono text-[9px] uppercase tracking-widest",
                "border border-outline-variant bg-surface-container-low",
                TOOL_COLOUR[tool] ?? "text-on-surface-variant",
              )}
            >
              {tool.replace(/_/g, " ")}
            </span>
          ))}
        </div>
      )}

      {/* Transcript */}
      <div
        className="flex-1 overflow-y-auto flex flex-col gap-unit-sm p-unit-lg"
        role="log"
        aria-live="polite"
        aria-label="Agent conversation transcript"
        data-testid="agent-transcript"
      >
        {transcript.length === 0 && (
          <p className="text-body-sm text-on-surface-variant text-center py-unit-xl">
            How can I help you today?
          </p>
        )}
        {transcript.map((entry, idx) => {
          const isLastBubble = idx === transcript.length - 1;
          const hasInlineMedia =
            entry.role === "concierge" && isLastBubble && currentBubbleMedia != null;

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
              {entry.role === "concierge" && isLastBubble && Object.keys(currentTurnThinking).length > 0 && (
                <ThinkingTrace agents={currentTurnThinking} isStreaming={isStreaming} />
              )}
            </div>
          );
        })}

        {isStreaming && !transcript.some((e) => e.streaming) && (
          <TypingIndicator />
        )}

        <div ref={transcriptEndRef} aria-hidden="true" />
      </div>

      {/* Gated prompt */}
      {pendingGated && (
        <div className="flex-shrink-0 px-unit-lg pb-unit-sm">
          <GatedActionPrompt
            action={pendingGated}
            sessionId={`agent-${agentName}`}
            onConfirmed={(token) => {
              const lastUser = [...transcript].reverse().find((e) => e.role === "user");
              if (lastUser) send(lastUser.text);
            }}
          />
        </div>
      )}

      {/* Chips */}
      {suggestedNextActions.length > 0 && !pendingGated && (
        <div className="flex-shrink-0 px-unit-lg pb-unit-xs">
          <NextActionChips actions={suggestedNextActions} onPick={handleSend} disabled={isStreaming} />
        </div>
      )}

      {/* Live voice transcript */}
      {voiceState === "listening" && liveTranscript && (
        <div className="flex-shrink-0 mx-unit-lg mb-unit-xs px-unit-md py-unit-sm rounded-lg bg-primary-container border border-primary">
          <span className="font-mono text-[10px] uppercase tracking-wider text-on-primary-container/70 mr-2">
            Listening...
          </span>
          <span className="text-body-sm text-on-primary-container">{liveTranscript}</span>
        </div>
      )}

      {/* Input row */}
      <div className="flex-shrink-0 px-unit-lg pb-unit-lg pt-unit-sm border-t border-outline-variant">
        <div className="flex items-end gap-unit-sm">
          <div className={cn(
            "flex-1 flex items-end rounded-full px-unit-md py-[10px]",
            "bg-surface-container border border-outline-variant",
            "transition-colors focus-within:border-primary/50",
          )}>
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
              placeholder={meta ? `Ask ${meta.display_name}...` : "Type your question..."}
              rows={1}
              aria-label="Type your message"
              data-testid="agent-chat-input"
              className={cn(
                "flex-1 resize-none bg-transparent outline-none",
                "font-body text-body-sm text-on-surface",
                "placeholder:text-on-surface-variant",
                "leading-[1.5] max-h-[120px] overflow-y-auto",
                (isStreaming || !!pendingGated) && "opacity-60",
              )}
            />
          </div>
          <VoiceButton state={voiceState} onToggle={toggleVoice} inline />
          <button
            type="button"
            onClick={() => handleSend(inputValue)}
            disabled={!canSend}
            aria-label="Send message"
            data-testid="agent-send-btn"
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
    </div>
  );
}
