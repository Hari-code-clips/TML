"use client";

/**
 * /service — Service centre split view.
 * Left: vehicle status stepper + bill. Right: System Diagnostic AI chat.
 * Matches screenshot 11.19.32.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import TopBar from "@/components/design-system/TopBar";
import BottomUtilityBar from "@/components/design-system/BottomUtilityBar";
import { useConversationStore } from "@/lib/store";
import { createSession } from "@/lib/api";
import { useTurnStream } from "@/lib/useTurnStream";
import { cn } from "@/lib/cn";

// ---------------------------------------------------------------------------
// Service stepper
// ---------------------------------------------------------------------------

type StepKey = "received" | "in-service" | "quality-check" | "ready";

const STEPS: { key: StepKey; label: string; icon: string }[] = [
  { key: "received",      label: "Received",      icon: "check_circle" },
  { key: "in-service",    label: "In Service",     icon: "engineering" },
  { key: "quality-check", label: "Quality Check",  icon: "settings" },
  { key: "ready",         label: "Ready",          icon: "vpn_key" },
];

function ServiceStepper({ current }: { current: StepKey }) {
  const currentIndex = STEPS.findIndex((s) => s.key === current);
  return (
    <div className="flex items-center" aria-label="Service progress">
      {STEPS.map((step, i) => {
        const isDone    = i < currentIndex;
        const isCurrent = i === currentIndex;
        const isNext    = i > currentIndex;
        return (
          <div key={step.key} className="flex items-center flex-1">
            <div className="flex flex-col items-center gap-1">
              <div
                className={cn(
                  "w-9 h-9 rounded-full flex items-center justify-center border-2 transition-colors",
                  isDone    ? "bg-primary border-primary" :
                  isCurrent ? "bg-primary border-primary" :
                               "bg-surface-container border-outline-variant",
                )}
              >
                <span
                  className={cn(
                    "material-symbols-outlined text-[18px]",
                    (isDone || isCurrent) ? "text-on-primary" : "text-on-surface-variant",
                  )}
                  aria-hidden="true"
                >
                  {isDone ? "check" : step.icon}
                </span>
              </div>
              <span
                className={cn(
                  "font-mono text-[10px] uppercase tracking-wider whitespace-nowrap",
                  isCurrent ? "text-primary" : "text-on-surface-variant",
                )}
              >
                {step.label}
              </span>
            </div>
            {/* Connector line */}
            {i < STEPS.length - 1 && (
              <div
                className={cn(
                  "flex-1 h-[2px] mx-1 -mt-5",
                  i < currentIndex ? "bg-primary" : "bg-outline-variant",
                )}
                aria-hidden="true"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Estimated bill
// ---------------------------------------------------------------------------

const BILL_ITEMS = [
  { label: "Periodic Maintenance",     amount: 4500 },
  { label: "Brake Pad Replacement",    amount: 2850 },
  { label: "Wheel Alignment & Balancing", amount: 1200 },
];

function EstimatedBill() {
  const [approved, setApproved] = useState(false);
  const total = BILL_ITEMS.reduce((sum, i) => sum + i.amount, 0);

  return (
    <div className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-md flex flex-col gap-unit-md">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-mono text-label-mono text-tertiary uppercase tracking-widest font-bold">
            ESTIMATED BILL
          </h3>
          <p className="font-mono text-[11px] text-on-surface-variant mt-[2px]">Subject to final inspection</p>
        </div>
        <span className="material-symbols-outlined text-tertiary text-[24px]" aria-hidden="true">receipt_long</span>
      </div>

      <div className="flex flex-col gap-unit-sm">
        {BILL_ITEMS.map((item) => (
          <div key={item.label} className="flex items-center justify-between">
            <span className="text-body-sm text-on-surface">{item.label}</span>
            <span className="font-mono text-body-sm text-on-surface">
              &#8377; {item.amount.toLocaleString("en-IN")}.00
            </span>
          </div>
        ))}
        <div className="border-t border-outline-variant pt-unit-sm flex items-center justify-between">
          <span className="font-display font-bold text-body-md text-on-surface">Total Est.</span>
          <span className="font-mono font-bold text-body-lg text-on-surface">
            &#8377; {total.toLocaleString("en-IN")}.00
          </span>
        </div>
      </div>

      <button
        onClick={() => setApproved(true)}
        disabled={approved}
        className={cn(
          "w-full py-unit-sm rounded font-mono text-label-mono tracking-widest transition-all",
          approved
            ? "bg-status-success/20 text-status-success border border-status-success/40 cursor-default"
            : "bg-primary text-on-primary hover:shadow-glow",
        )}
      >
        {approved ? "APPROVED" : "APPROVE ESTIMATE"}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Left panel — vehicle status
// ---------------------------------------------------------------------------

function VehicleStatusPanel() {
  return (
    <div className="flex flex-col gap-unit-md">
      {/* Vehicle card */}
      <div className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-md">
        <div className="flex items-center justify-between mb-unit-md">
          <div>
            <h2 className="font-display font-bold text-headline-sm text-on-surface">Nexon EV Max</h2>
            <p className="font-mono text-label-mono text-on-surface-variant mt-[2px]">VIN: MAT123456N7890XX</p>
          </div>
          <span className="material-symbols-outlined text-[36px] text-on-surface-variant" aria-hidden="true">directions_car</span>
        </div>
        <ServiceStepper current="in-service" />
      </div>

      {/* Technician + bay */}
      <div className="grid grid-cols-2 gap-unit-md">
        <div className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-md">
          <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider">TECHNICIAN</p>
          <div className="flex items-center gap-unit-sm mt-unit-sm">
            <div className="w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center">
              <span className="material-symbols-outlined text-[16px] text-on-surface-variant" aria-hidden="true">person</span>
            </div>
            <span className="font-display font-bold text-body-md text-on-surface">Rajesh Kumar</span>
          </div>
        </div>
        <div className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-md">
          <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-wider">BAY NUMBER</p>
          <p className="font-mono font-bold text-body-lg text-primary mt-unit-sm">BAY-09 (Active)</p>
        </div>
      </div>

      {/* Estimated bill */}
      <EstimatedBill />

      {/* Link tiles */}
      <div className="grid grid-cols-2 gap-unit-md">
        {[
          { icon: "videocam",  label: "Live Bay Feed" },
          { icon: "history",   label: "Service History" },
        ].map((tile) => (
          <button
            key={tile.label}
            className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-md flex items-center gap-unit-sm text-body-sm text-on-surface hover:border-primary/50 hover:text-primary transition-colors"
          >
            <span className="material-symbols-outlined text-[20px] text-on-surface-variant" aria-hidden="true">{tile.icon}</span>
            {tile.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Right panel — System Diagnostic AI chat
// ---------------------------------------------------------------------------

const DEMO_MESSAGES = [
  {
    role: "concierge" as const,
    text: "Analyzing vehicle diagnostic data for Nexon EV Max (VIN: ...7890XX).",
    time: "14:05 PM",
    isAlert: false,
  },
  {
    role: "user" as const,
    text: "What is the current status of the battery health check?",
    time: "14:06 PM",
    isAlert: false,
  },
  {
    role: "concierge" as const,
    text: "Battery SOH (State of Health) is at 94.2%. Temperature sensors are within optimal operating range. Technician Rajesh is currently performing the final high-voltage terminal inspection.",
    time: "14:07 PM",
    isAlert: false,
  },
  {
    role: "concierge" as const,
    text: "[ALERT] Brake pad wear detected on front-left assembly. Replacement added to estimate.",
    time: "14:08 PM",
    isAlert: true,
  },
];

function DiagnosticChat() {
  const [input, setInput] = useState("");
  const [sessionSecs, setSessionSecs] = useState(862);
  const {
    sessionId, setSessionId, transcript,
    appendConciergeBubble, appendTokenDelta, finalizeConciergeBubble,
    isStreaming,
  } = useConversationStore();
  const { send } = useTurnStream(sessionId);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (sessionId) return;
    createSession().then((s) => setSessionId(s.id)).catch(() => {});
  }, [sessionId, setSessionId]);

  useEffect(() => {
    const t = setInterval(() => setSessionSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcript, isStreaming]);

  const formatSession = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}m ${String(sec).padStart(2, "0")}s`;
  };

  const handleSend = useCallback(() => {
    const t = input.trim();
    if (!t || !sessionId || isStreaming) return;
    setInput("");
    send(t);
  }, [input, sessionId, isStreaming, send]);

  // Use demo messages if transcript is empty
  const messages = transcript.length > 0 ? transcript : DEMO_MESSAGES;

  return (
    <div className="flex flex-col h-full bg-surface-container-low border border-outline-variant rounded-xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-unit-md py-unit-sm border-b border-outline-variant flex-shrink-0">
        <div className="flex items-center gap-unit-sm">
          <span className="w-2 h-2 rounded-full bg-status-success inline-block" aria-hidden="true" />
          <span className="font-mono text-label-mono text-primary uppercase tracking-widest">SYSTEM DIAGNOSTIC AI</span>
        </div>
        <span className="font-mono text-[11px] text-on-surface-variant">
          Session Active: {formatSession(sessionSecs)}
        </span>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto flex flex-col gap-unit-sm p-unit-md" role="log" aria-live="polite">
        {messages.map((msg, i) => {
          const isUser = msg.role === "user";
          const isAlert = "isAlert" in msg ? msg.isAlert : false;
          const time = "time" in msg ? msg.time : "";
          const text = "text" in msg ? msg.text : ("text" in msg ? (msg as { text: string }).text : "");

          if (isAlert) {
            return (
              <div key={i} className="border border-alert/60 bg-alert/10 rounded-lg p-unit-md">
                <p className="text-body-sm text-on-surface">
                  <span className="text-alert font-bold">[ALERT]</span>{" "}
                  {text.replace("[ALERT] ", "")}
                </p>
                <p className="font-mono text-[10px] text-on-surface-variant mt-unit-xs">{time}</p>
              </div>
            );
          }
          return (
            <div key={i} className={cn("flex flex-col gap-[3px]", isUser ? "items-end" : "items-start")}>
              <div
                className={cn(
                  "max-w-[85%] px-unit-md py-[10px] text-body-sm rounded-[10px]",
                  isUser
                    ? "bg-primary text-on-primary rounded-br-[2px]"
                    : "bg-surface-container text-on-surface rounded-bl-[2px]",
                )}
              >
                {text}
              </div>
              {time && <span className="font-mono text-[10px] text-on-surface-variant px-1">{time}</span>}
            </div>
          );
        })}
        <div ref={endRef} aria-hidden="true" />
      </div>

      {/* Input */}
      <div className="flex-shrink-0 px-unit-md pb-unit-md pt-unit-sm border-t border-outline-variant flex flex-col gap-unit-sm">
        <div className="flex items-center gap-unit-sm">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSend()}
            disabled={isStreaming}
            placeholder="Inquire about service details..."
            className="flex-1 bg-surface-container border border-outline-variant rounded-full px-unit-md py-[10px] text-body-sm text-on-surface placeholder:text-on-surface-variant outline-none focus:border-primary/50 transition-colors"
            aria-label="Diagnostic inquiry"
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || isStreaming}
            aria-label="Send"
            className={cn(
              "w-10 h-10 rounded-full flex items-center justify-center transition-all",
              input.trim() && !isStreaming
                ? "bg-primary text-on-primary hover:shadow-glow"
                : "bg-surface-container text-on-surface-variant opacity-50 cursor-not-allowed",
            )}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">send</span>
          </button>
        </div>

        {/* Voice active pill */}
        <div className="flex justify-center">
          <div className="flex items-center gap-unit-sm px-unit-md py-[6px] rounded-full bg-surface-container border border-outline-variant">
            <span className="w-2 h-2 rounded-full bg-primary animate-pulse" aria-hidden="true" />
            <span className="font-mono text-label-mono text-on-surface uppercase tracking-widest">
              VOICE COMMAND ACTIVE
            </span>
            <span className="material-symbols-outlined text-primary text-[16px]" aria-hidden="true">mic</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default function ServicePage() {
  return (
    <div className="min-h-screen bg-background flex flex-col" style={{ paddingBottom: "56px" }}>
      <TopBar />

      <main className="flex-1 flex flex-col lg:flex-row gap-unit-md p-unit-lg max-w-screen-xl mx-auto w-full overflow-hidden">
        {/* Left: vehicle status */}
        <div className="flex-1 overflow-y-auto">
          <VehicleStatusPanel />
        </div>

        {/* Right: diagnostic AI */}
        <div className="w-full lg:w-[480px] flex-shrink-0" style={{ minHeight: "600px" }}>
          <DiagnosticChat />
        </div>
      </main>

      <BottomUtilityBar />
    </div>
  );
}
