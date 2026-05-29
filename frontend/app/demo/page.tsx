"use client";

/**
 * /demo — Cinematic 90-second guided tour through 7 agent capability chapters.
 *
 * Not a chatbot. Jury-grade showcase that auto-plays with real catalog data,
 * narration via SpeechSynthesisUtterance, and behind-the-scenes log.
 *
 * Layout:
 *   - Full-screen dark canvas
 *   - Top: brand strip + thin progress bar
 *   - Left 60%: stage (real visual component for each chapter)
 *   - Right 40%: narration + behind-the-scenes log
 *   - Bottom: playback controls + chapter dots
 */

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/cn";
import { DEMO_CHAPTERS } from "@/lib/demo-script";
import type { Chapter } from "@/lib/demo-script";
import ConciergeDrawer from "@/components/concierge/ConciergeDrawer";

// Stage components
import ModelRecommendationGrid from "@/components/visual/ModelRecommendationGrid";
import EmiPanel from "@/components/visual/EmiPanel";
import InsurancePanel from "@/components/visual/InsurancePanel";
import ExchangePanel from "@/components/visual/ExchangePanel";
import TripMap from "@/components/visual/TripMap";
import RsaDispatch from "@/components/visual/RsaDispatch";
import FirstDriveFeedback from "@/components/visual/FirstDriveFeedback";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type PlayState = "playing" | "paused";

// Per-chapter suggested prompts for the "Try it yourself" mode
const CHAPTER_SUGGESTIONS: Record<number, string> = {
  0: "Show me the Curvv EV — what makes it special?",
  1: "What would my EMI be on a Curvv EV?",
  2: "I'd like to book a test drive for the Curvv EV",
  3: "I want to reserve the Curvv EV — how do I put a deposit?",
  4: "What should I check on my first drive experience?",
  5: "Plan an EV road trip from Bangalore to Mysore",
  6: "I have a tyre burst on the highway — help!",
  7: "Tell me about Tata Concierge Plus tiers",
};

// ---------------------------------------------------------------------------
// Behind-the-scenes log line writer
// ---------------------------------------------------------------------------

function useLogWriter(
  lines: string[],
  active: boolean,
  intervalMs = 1200,
): string[] {
  const [visible, setVisible] = useState<string[]>([]);
  const idxRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setVisible([]);
    idxRef.current = 0;
    if (timerRef.current) clearTimeout(timerRef.current);

    if (!active || lines.length === 0) return;

    function write() {
      if (idxRef.current < lines.length) {
        const line = lines[idxRef.current++];
        setVisible((prev) => [...prev, line]);
        timerRef.current = setTimeout(write, intervalMs);
      }
    }
    timerRef.current = setTimeout(write, 400);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [lines, active, intervalMs]);

  return visible;
}

// ---------------------------------------------------------------------------
// Speech synthesis helper
// ---------------------------------------------------------------------------

function useSpeech(muted: boolean) {
  const speak = useCallback(
    (text: string) => {
      if (muted) return;
      if (typeof window === "undefined") return;
      const synth = window.speechSynthesis;
      if (!synth) return;
      synth.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      utt.rate = 0.95;
      utt.pitch = 1.0;
      // Prefer en-IN voice if available
      const voices = synth.getVoices();
      const inVoice = voices.find(
        (v) => v.lang === "en-IN" || v.lang === "en-GB",
      );
      if (inVoice) utt.voice = inVoice;
      synth.speak(utt);
    },
    [muted],
  );

  const cancel = useCallback(() => {
    if (typeof window === "undefined") return;
    window.speechSynthesis?.cancel();
  }, []);

  return { speak, cancel };
}

// ---------------------------------------------------------------------------
// Progress bar (single chapter progress, 0–100)
// ---------------------------------------------------------------------------

function ChapterProgressBar({
  chapterIdx,
  chapterCount,
  elapsedPct,
}: {
  chapterIdx: number;
  chapterCount: number;
  elapsedPct: number;
}) {
  const segWidth = 100 / chapterCount;
  const globalPct = chapterIdx * segWidth + (elapsedPct / 100) * segWidth;

  return (
    <div
      className="h-[3px] w-full bg-surface-container-high rounded-full overflow-hidden"
      role="progressbar"
      aria-valuenow={Math.round(globalPct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label="Demo progress"
      data-testid="demo-progress-bar"
    >
      <div
        className="h-full bg-primary rounded-full transition-all"
        style={{ width: `${globalPct}%`, transitionDuration: "500ms" }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stage renderer — renders the actual UI component for each chapter
// ---------------------------------------------------------------------------

function StageRenderer({ chapter }: { chapter: Chapter }) {
  const props = chapter.stage_props;

  switch (chapter.stage_kind) {
    case "model_recommendation_grid":
      return (
        <ModelRecommendationGrid
          data={props}
        />
      );

    case "finance_triple": {
      const emi = props.emi as Record<string, unknown>;
      const insurance = props.insurance as Record<string, unknown>;
      const exchange = props.exchange as Record<string, unknown>;
      return (
        <div className="flex flex-col gap-unit-md">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-display font-bold text-headline-sm text-on-surface">
                {props.model_display_name as string}
              </p>
              <p className="font-mono text-label-mono text-primary uppercase tracking-widest">
                {props.color as string} · EX-SHOWROOM{" "}
                ₹{((props.ex_showroom_inr as number) / 100000).toFixed(2)}L
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-unit-sm">
            <EmiPanel data={emi} />
            <InsurancePanel data={insurance} />
            <ExchangePanel data={exchange} />
          </div>
        </div>
      );
    }

    case "test_drive": {
      const dealer = props.dealer as Record<string, unknown>;
      const slot = props.slot as Record<string, unknown>;
      const route = props.route as Record<string, unknown>;
      const highlights = route.highlights as string[];
      return (
        <div className="flex flex-col gap-unit-md">
          {/* Map placeholder */}
          <div
            className="relative w-full rounded-xl overflow-hidden"
            style={{
              height: "180px",
              background:
                "radial-gradient(ellipse at 55% 50%, #0E2030 0%, #0A0F12 80%)",
            }}
            aria-label="Test drive route map"
          >
            <svg
              className="absolute inset-0 w-full h-full"
              viewBox="0 0 600 180"
              preserveAspectRatio="xMidYMid slice"
              aria-hidden="true"
            >
              {/* Road grid */}
              <line x1="0" y1="90" x2="600" y2="90" stroke="#3A4A53" strokeWidth="2" />
              <line x1="300" y1="0" x2="300" y2="180" stroke="#3A4A53" strokeWidth="1" />
              {/* Animated route dots */}
              <path
                d="M 50 90 Q 200 50 350 90 Q 450 120 550 90"
                fill="none"
                stroke="#67E8F9"
                strokeWidth="2"
                strokeDasharray="8 4"
                opacity="0.8"
              />
              {/* Start dot */}
              <circle cx="50" cy="90" r="6" fill="#34D399" />
              {/* End dot */}
              <circle cx="550" cy="90" r="6" fill="#67E8F9" />
              {/* Pulsing dealer */}
              <circle cx="300" cy="90" r="10" fill="#67E8F9" opacity="0.9" />
              <circle cx="300" cy="90" r="20" fill="#67E8F9" opacity="0.25">
                <animate attributeName="r" values="10;24;10" dur="2s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.25;0;0.25" dur="2s" repeatCount="indefinite" />
              </circle>
            </svg>
            <div className="absolute bottom-unit-sm right-unit-sm flex items-center gap-unit-xs bg-surface-container/90 border border-outline-variant rounded px-unit-sm py-[4px]">
              <span className="w-1.5 h-1.5 rounded-full bg-status-success animate-pulse" aria-hidden="true" />
              <span className="font-mono text-[10px] text-on-surface uppercase tracking-widest">
                ROUTE ACTIVE
              </span>
            </div>
          </div>

          {/* Dealer + Slot */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-unit-sm">
            <div className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-md">
              <p className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest mb-unit-sm">
                Dealer
              </p>
              <p className="font-display font-bold text-body-md text-on-surface">
                {dealer.name as string}
              </p>
              <p className="text-body-sm text-on-surface-variant mt-unit-xs">
                {dealer.address as string}
              </p>
              <p className="font-mono text-[10px] text-primary mt-unit-xs">
                {dealer.distance_km as number} km away
              </p>
            </div>
            <div className="bg-surface-container-low border border-primary/30 rounded-xl p-unit-md">
              <p className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest mb-unit-sm">
                Booking Confirmed
              </p>
              <p className="font-display font-bold text-body-md text-primary">
                {slot.date as string}
              </p>
              <p className="text-body-sm text-on-surface-variant">
                {slot.time as string} · {slot.duration_min as number} min
              </p>
              <p className="font-mono text-[10px] text-on-surface-variant mt-unit-xs">
                {slot.booking_id as string}
              </p>
            </div>
          </div>

          {/* Route highlights */}
          <div className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-md">
            <p className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest mb-unit-sm">
              15 km recommended loop
            </p>
            <div className="flex flex-col gap-unit-xs">
              {highlights.map((h, i) => (
                <div key={i} className="flex items-center gap-unit-sm">
                  <div className="w-1.5 h-1.5 rounded-full bg-primary flex-shrink-0" />
                  <span className="text-body-sm text-on-surface">{h}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      );
    }

    case "reservation": {
      const confirmed = props.confirmed as boolean;
      return (
        <div className="flex flex-col gap-unit-md">
          <div className="bg-surface-container-low border border-primary/40 border-l-4 border-l-primary rounded-xl p-unit-md">
            <p className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest mb-unit-sm">
              Reserve Now
            </p>
            <p className="font-display font-bold text-headline-sm text-on-surface">
              {props.model_display_name as string}
            </p>
            <p className="text-body-sm text-on-surface-variant mt-unit-xs">
              {props.color as string} · Ex-showroom ₹
              {((props.ex_showroom_inr as number) / 100000).toFixed(2)}L
            </p>
          </div>

          <div className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-md">
            <div className="flex items-center justify-between">
              <span className="text-body-sm text-on-surface-variant">
                Refundable token deposit
              </span>
              <span className="font-display font-bold text-headline-sm text-primary">
                ₹{(props.deposit_inr as number).toLocaleString("en-IN")}
              </span>
            </div>
          </div>

          {confirmed ? (
            <div
              className="bg-status-success/10 border border-status-success/40 rounded-xl p-unit-md flex items-center gap-unit-md"
              data-testid="reservation-confirmed"
            >
              <div className="w-10 h-10 rounded-full bg-status-success/20 flex items-center justify-center flex-shrink-0">
                <span
                  className="material-symbols-outlined text-status-success text-[20px]"
                  aria-hidden="true"
                >
                  check_circle
                </span>
              </div>
              <div>
                <p className="font-display font-bold text-body-md text-status-success">
                  Reservation confirmed
                </p>
                <p className="font-mono text-[10px] text-on-surface-variant mt-[2px]">
                  ORDER {props.order_id as string}
                </p>
                <p className="text-body-sm text-on-surface-variant mt-unit-xs">
                  Lifecycle stage:{" "}
                  <span className="line-through text-on-surface-variant/50">
                    {props.lifecycle_stage_before as string}
                  </span>{" "}
                  <span className="text-primary">
                    {props.lifecycle_stage_after as string}
                  </span>
                </p>
              </div>
            </div>
          ) : (
            <button
              className="w-full py-unit-md bg-primary text-on-primary rounded-xl font-display font-bold text-body-md"
              data-testid="reservation-confirm-btn"
            >
              Confirm Reservation
            </button>
          )}
        </div>
      );
    }

    case "first_drive":
      return <FirstDriveFeedback data={props} />;

    case "ev_trip":
      return <TripMap data={props} />;

    case "rsa_dispatch":
      return <RsaDispatch data={props} />;

    case "concierge_plus_enrolment": {
      type TierInfo = { tier: string; display_name: string; price_label: string; tagline: string; pulsing?: boolean };
      const tiers = props.tiers as TierInfo[];
      const selectedTier = props.selected_tier as string;
      const proof = props.priority_proof as {
        scenario: string;
        baseline_eta_minutes: number;
        priority_eta_minutes: number;
        plus_badge: string;
        label: string;
        baseline_label: string;
      };

      const TIER_ACCENT: Record<string, string> = {
        silver: "#C0C0C0",
        gold: "#F0B100",
        platinum: "#00D9FF",
      };

      return (
        <div className="flex flex-col gap-unit-md">
          {/* Tier cards */}
          <div className="grid grid-cols-3 gap-3">
            {tiers.map((t) => {
              const accent = TIER_ACCENT[t.tier] ?? "#67E8F9";
              const isSelected = t.tier === selectedTier;
              return (
                <div
                  key={t.tier}
                  className="relative rounded-xl border p-4 flex flex-col gap-2"
                  style={{
                    borderColor: isSelected ? accent : "rgba(255,255,255,0.1)",
                    boxShadow: isSelected ? `0 0 20px 0 ${accent}33` : "none",
                    background: "rgba(255,255,255,0.04)",
                    animation: t.pulsing ? "pulse 2s infinite" : "none",
                  }}
                  data-testid={`demo-plus-tier-${t.tier}`}
                >
                  {isSelected && (
                    <span
                      className="absolute -top-2.5 left-1/2 -translate-x-1/2 font-mono text-[8px] uppercase tracking-widest px-2 py-0.5 rounded-full text-on-primary"
                      style={{ backgroundColor: accent, color: "#0A0F12" }}
                    >
                      SELECTED
                    </span>
                  )}
                  <p className="font-mono text-[9px] uppercase tracking-widest" style={{ color: accent }}>
                    Concierge Plus
                  </p>
                  <p className="font-display font-bold text-on-surface">{t.display_name}</p>
                  <p className="font-mono font-bold text-xl" style={{ color: accent }}>
                    &#8377;{t.price_label}
                  </p>
                  <p className="text-on-surface-variant text-[11px]">{t.tagline}</p>
                </div>
              );
            })}
          </div>

          {/* Priority proof card */}
          {proof && (
            <div
              className="rounded-xl border border-primary/40 bg-primary/5 p-unit-md"
              data-testid="demo-plus-priority-proof"
            >
              <p className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest mb-3">
                Cross-agent priority effect — {proof.scenario}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-surface-container rounded-lg p-3 flex flex-col gap-1">
                  <p className="font-mono text-[9px] text-on-surface-variant uppercase tracking-widest">Standard</p>
                  <p className="font-display font-bold text-headline-sm text-on-surface-variant">
                    {proof.baseline_label}
                  </p>
                </div>
                <div className="relative bg-primary/10 border border-primary/40 rounded-lg p-3 flex flex-col gap-1">
                  <span className="absolute -top-2 left-1/2 -translate-x-1/2 font-mono text-[8px] uppercase tracking-widest bg-primary text-on-primary px-2 py-0.5 rounded-full">
                    {proof.plus_badge}
                  </span>
                  <p className="font-mono text-[9px] text-primary uppercase tracking-widest">Plus Gold</p>
                  <p className="font-display font-bold text-headline-sm text-primary">
                    {proof.label}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      );
    }

    default:
      return (
        <div className="bg-surface-container-low rounded-xl p-unit-lg flex items-center justify-center h-48">
          <p className="text-on-surface-variant font-mono text-body-sm">
            Stage loading...
          </p>
        </div>
      );
  }
}

// ---------------------------------------------------------------------------
// Chapter dot navigation
// ---------------------------------------------------------------------------

function ChapterDots({
  total,
  current,
  onJump,
}: {
  total: number;
  current: number;
  onJump: (idx: number) => void;
}) {
  return (
    <div className="flex items-center gap-[6px]" data-testid="demo-chapter-dots">
      {Array.from({ length: total }, (_, i) => (
        <button
          key={i}
          onClick={() => onJump(i)}
          aria-label={`Go to chapter ${i + 1}`}
          aria-current={i === current ? "true" : undefined}
          data-testid={`chapter-dot-${i}`}
          className={cn(
            "rounded-full transition-all duration-200",
            i === current
              ? "w-4 h-2.5 bg-primary"
              : "w-2.5 h-2.5 bg-surface-container-high hover:bg-outline-variant",
          )}
        />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Demo Page
// ---------------------------------------------------------------------------

export default function DemoPage() {
  const [chapterIdx, setChapterIdx] = useState(0);
  const [playState, setPlayState] = useState<PlayState>("playing");
  const [muted, setMuted] = useState(false);
  const [elapsedPct, setElapsedPct] = useState(0);
  // Phase H.5 — "Try it yourself" mode
  const [tryItMode, setTryItMode] = useState(false);
  const drawerRef = useRef<{ open: () => void; triggerVoice: () => void } | null>(null);

  const chapter = DEMO_CHAPTERS[chapterIdx];
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAtRef = useRef<number>(Date.now());

  const { speak, cancel } = useSpeech(muted);

  // Behind-the-scenes log lines (active = playing)
  const logLines = useLogWriter(
    chapter.behind_scenes,
    playState === "playing",
    1200,
  );

  // ── Chapter timer ──────────────────────────────────────────────────────
  const advance = useCallback(() => {
    setChapterIdx((prev) => {
      if (prev < DEMO_CHAPTERS.length - 1) return prev + 1;
      return prev; // stay on last chapter
    });
    setElapsedPct(0);
  }, []);

  const scheduleAdvance = useCallback(
    (duration: number) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (intervalRef.current) clearInterval(intervalRef.current);

      startedAtRef.current = Date.now();

      timerRef.current = setTimeout(advance, duration);

      // Update elapsed percentage every 200ms
      intervalRef.current = setInterval(() => {
        const elapsed = Date.now() - startedAtRef.current;
        setElapsedPct(Math.min(100, (elapsed / duration) * 100));
      }, 200);
    },
    [advance],
  );

  const clearTimers = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (intervalRef.current) clearInterval(intervalRef.current);
    timerRef.current = null;
    intervalRef.current = null;
  }, []);

  // ── Effect: chapter change ─────────────────────────────────────────────
  useEffect(() => {
    setElapsedPct(0);
    if (playState === "playing") {
      speak(chapter.narration);
      scheduleAdvance(chapter.duration_ms);
    }
    return () => clearTimers();
  }, [chapterIdx]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Effect: play/pause change ──────────────────────────────────────────
  useEffect(() => {
    if (playState === "playing") {
      speak(chapter.narration);
      scheduleAdvance(chapter.duration_ms);
    } else {
      cancel();
      clearTimers();
    }
  }, [playState]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Controls ───────────────────────────────────────────────────────────
  const handlePlayPause = useCallback(() => {
    setPlayState((s) => (s === "playing" ? "paused" : "playing"));
  }, []);

  const handleNext = useCallback(() => {
    clearTimers();
    cancel();
    setChapterIdx((prev) =>
      prev < DEMO_CHAPTERS.length - 1 ? prev + 1 : prev,
    );
    setPlayState("playing");
  }, [clearTimers, cancel]);

  const handlePrev = useCallback(() => {
    clearTimers();
    cancel();
    setChapterIdx((prev) => (prev > 0 ? prev - 1 : 0));
    setPlayState("playing");
  }, [clearTimers, cancel]);

  const handleRestart = useCallback(() => {
    clearTimers();
    cancel();
    setChapterIdx(0);
    setElapsedPct(0);
    setPlayState("playing");
  }, [clearTimers, cancel]);

  const handleJump = useCallback(
    (idx: number) => {
      clearTimers();
      cancel();
      setChapterIdx(idx);
      setElapsedPct(0);
      setPlayState("playing");
    },
    [clearTimers, cancel],
  );

  const handleMute = useCallback(() => {
    setMuted((m) => {
      if (!m) cancel(); // muting — stop current speech
      return !m;
    });
  }, [cancel]);

  const handleTryItToggle = useCallback(() => {
    setTryItMode((prev) => {
      const next = !prev;
      if (next) {
        // Entering try-it mode — pause auto-play
        setPlayState("paused");
        cancel();
        clearTimers();
      } else {
        // Leaving try-it mode — resume auto-play
        setPlayState("playing");
      }
      return next;
    });
  }, [cancel, clearTimers]);

  // ── Render ─────────────────────────────────────────────────────────────
  return (
    <div
      className="min-h-screen bg-background flex flex-col"
      data-testid="demo-page"
    >
      {/* Phase H.5 — ConciergeDrawer overlay in try-it mode */}
      {tryItMode && (
        <ConciergeDrawer
          currentTab="explore"
          defaultOpen={true}
          onRef={(api) => { drawerRef.current = api; }}
        />
      )}
      {/* ── Brand strip ──────────────────────────────────────────────────── */}
      <div
        className="flex-shrink-0 flex items-center justify-between px-unit-lg border-b border-outline-variant"
        style={{ height: "52px" }}
      >
        <div className="flex items-center gap-unit-md">
          <span
            className="font-display font-extrabold text-on-surface tracking-widest"
            style={{ fontSize: "14px" }}
          >
            TATA MOTORS
          </span>
          <span
            className="w-[2px] h-4 bg-outline-variant"
            aria-hidden="true"
          />
          <span className="font-mono text-label-mono text-primary uppercase tracking-widest">
            LIVE DEMO
          </span>
          <span
            className="flex items-center gap-unit-xs px-unit-sm py-[3px] rounded bg-status-success/10 border border-status-success/30"
          >
            <span
              className="w-1.5 h-1.5 rounded-full bg-status-success animate-pulse"
              aria-hidden="true"
            />
            <span className="font-mono text-[10px] text-status-success uppercase tracking-widest">
              CHAPTER {chapterIdx + 1}/{DEMO_CHAPTERS.length}
            </span>
          </span>
        </div>
        <div className="flex items-center gap-unit-sm">
          {/* Try it yourself toggle */}
          <button
            onClick={handleTryItToggle}
            aria-pressed={tryItMode}
            aria-label={tryItMode ? "Stop interactive mode" : "Try it yourself"}
            data-testid="demo-try-it-btn"
            className={cn(
              "flex items-center gap-unit-xs px-unit-md py-[5px] rounded-full font-mono text-[10px] uppercase tracking-widest border transition-all duration-200",
              tryItMode
                ? "bg-primary text-on-primary border-primary"
                : "border-primary text-primary hover:bg-primary/10",
            )}
          >
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              {tryItMode ? "stop_circle" : "touch_app"}
            </span>
            {tryItMode ? "Exit" : "Try it"}
          </button>

          <button
            onClick={handleMute}
            aria-label={muted ? "Unmute narration" : "Mute narration"}
            data-testid="demo-mute-btn"
            className={cn(
              "w-8 h-8 flex items-center justify-center rounded-full transition-colors",
              muted
                ? "bg-surface-container text-on-surface-variant"
                : "bg-primary/10 text-primary",
            )}
          >
            <span
              className="material-symbols-outlined text-[18px]"
              aria-hidden="true"
            >
              {muted ? "volume_off" : "volume_up"}
            </span>
          </button>
        </div>
      </div>

      {/* ── Progress bar ─────────────────────────────────────────────────── */}
      <div className="flex-shrink-0 px-unit-lg py-[6px]">
        <ChapterProgressBar
          chapterIdx={chapterIdx}
          chapterCount={DEMO_CHAPTERS.length}
          elapsedPct={elapsedPct}
        />
      </div>

      {/* ── Main content area ─────────────────────────────────────────────── */}
      <div className="flex-1 flex gap-0 overflow-hidden">
        {/* Stage — left 60% */}
        <div
          className="flex-shrink-0 overflow-y-auto p-unit-lg"
          style={{ width: "60%" }}
          data-testid="demo-stage"
        >
          {/* Chapter heading */}
          <div className="mb-unit-md">
            <h2
              className="font-display font-extrabold text-on-surface"
              style={{ fontSize: "clamp(18px, 2vw, 24px)" }}
            >
              {chapter.title}
            </h2>
            <p className="font-mono text-label-mono text-primary uppercase tracking-widest mt-[2px]">
              {chapter.subtitle}
            </p>
          </div>

          {/* Stage component */}
          <div
            className="rounded-xl overflow-hidden"
            data-testid={`demo-stage-chapter-${chapterIdx + 1}`}
          >
            <StageRenderer chapter={chapter} />
          </div>
        </div>

        {/* Narration panel — right 40% */}
        <div
          className="flex-shrink-0 flex flex-col border-l border-outline-variant overflow-hidden"
          style={{ width: "40%" }}
          data-testid="demo-narration-panel"
        >
          {/* Narration */}
          <div className="flex-shrink-0 p-unit-lg border-b border-outline-variant">
            <p className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest mb-unit-sm">
              Narration
            </p>
            <p
              className="text-body-sm text-on-surface leading-relaxed"
              data-testid="demo-narration-text"
            >
              {chapter.narration}
            </p>
          </div>

          {/* Behind the scenes log */}
          <div className="flex-1 flex flex-col p-unit-lg overflow-hidden">
            <div className="flex items-center gap-unit-sm mb-unit-sm">
              <span
                className="w-2 h-2 rounded-full bg-primary animate-pulse"
                aria-hidden="true"
              />
              <p className="font-mono text-[10px] text-primary uppercase tracking-widest">
                Behind the scenes
              </p>
            </div>

            <div
              className="flex-1 overflow-y-auto space-y-[6px] scrollbar-none"
              data-testid="demo-behind-scenes-log"
              role="log"
              aria-label="Behind the scenes log"
              aria-live="polite"
            >
              {logLines.map((line, i) => (
                <div
                  key={i}
                  className="flex items-start gap-unit-xs"
                  style={{
                    animation: "bubbleIn 200ms ease-out both",
                  }}
                >
                  <span
                    className="flex-shrink-0 w-1 h-1 mt-[6px] rounded-full bg-primary/50"
                    aria-hidden="true"
                  />
                  <span className="font-mono text-[11px] text-on-surface-variant leading-relaxed">
                    {line}
                  </span>
                </div>
              ))}

              {logLines.length === 0 && playState === "playing" && (
                <div className="flex items-center gap-unit-xs">
                  <span className="font-mono text-[11px] text-on-surface-variant italic">
                    Orchestrator initialising...
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Chapter context */}
          <div className="flex-shrink-0 border-t border-outline-variant p-unit-md">
            <div className="flex flex-wrap gap-[6px]">
              {DEMO_CHAPTERS.map((ch, i) => (
                <button
                  key={ch.id}
                  onClick={() => handleJump(i)}
                  data-testid={`demo-chapter-btn-${i}`}
                  className={cn(
                    "px-unit-sm py-[3px] rounded font-mono text-[10px] uppercase tracking-widest transition-colors",
                    i === chapterIdx
                      ? "bg-primary/20 text-primary border border-primary/40"
                      : "bg-surface-container text-on-surface-variant border border-transparent hover:border-outline-variant",
                  )}
                >
                  {ch.title}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Try it yourself — context banner ─────────────────────────────── */}
      {tryItMode && (
        <div
          className="flex-shrink-0 px-unit-lg py-unit-xs border-t border-primary/30 bg-primary/5 flex items-center gap-unit-sm"
          data-testid="try-it-context-bar"
        >
          <span className="material-symbols-outlined text-[14px] text-primary" aria-hidden="true">
            tips_and_updates
          </span>
          <span className="font-mono text-[10px] text-primary uppercase tracking-widest">
            Chapter {chapterIdx + 1} — Try:
          </span>
          <span className="font-body text-body-sm text-on-surface-variant">
            {CHAPTER_SUGGESTIONS[chapterIdx] ?? "Ask me anything about Tata vehicles"}
          </span>
        </div>
      )}

      {/* ── Playback controls ─────────────────────────────────────────────── */}
      <div
        className="flex-shrink-0 flex items-center justify-center gap-unit-md px-unit-lg py-unit-md border-t border-outline-variant"
        style={{ height: "64px" }}
        data-testid="demo-controls"
      >
        {/* Restart */}
        <button
          onClick={handleRestart}
          aria-label="Restart demo"
          data-testid="demo-restart-btn"
          className="w-9 h-9 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors"
        >
          <span
            className="material-symbols-outlined text-[20px]"
            aria-hidden="true"
          >
            replay
          </span>
        </button>

        {/* Previous */}
        <button
          onClick={handlePrev}
          aria-label="Previous chapter"
          data-testid="demo-prev-btn"
          disabled={chapterIdx === 0}
          className="w-9 h-9 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <span
            className="material-symbols-outlined text-[20px]"
            aria-hidden="true"
          >
            skip_previous
          </span>
        </button>

        {/* Play / Pause */}
        <button
          onClick={handlePlayPause}
          aria-label={playState === "playing" ? "Pause demo" : "Play demo"}
          data-testid="demo-play-pause-btn"
          className="w-12 h-12 flex items-center justify-center rounded-full bg-primary text-on-primary hover:shadow-glow transition-all"
        >
          <span
            className="material-symbols-outlined text-[22px]"
            aria-hidden="true"
          >
            {playState === "playing" ? "pause" : "play_arrow"}
          </span>
        </button>

        {/* Next */}
        <button
          onClick={handleNext}
          aria-label="Next chapter"
          data-testid="demo-next-btn"
          disabled={chapterIdx === DEMO_CHAPTERS.length - 1}
          className="w-9 h-9 flex items-center justify-center rounded-full text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <span
            className="material-symbols-outlined text-[20px]"
            aria-hidden="true"
          >
            skip_next
          </span>
        </button>

        {/* Chapter dots */}
        <div className="ml-unit-lg">
          <ChapterDots
            total={DEMO_CHAPTERS.length}
            current={chapterIdx}
            onJump={handleJump}
          />
        </div>
      </div>
    </div>
  );
}
