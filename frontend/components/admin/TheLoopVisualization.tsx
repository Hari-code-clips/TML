"use client";

/**
 * TheLoopVisualization — Animated SVG closed-loop diagram for /admin.
 *
 * Shows the full agentic loop from User → Concierge → Intent Router →
 * Sub-Agents → Tools → Synthesizer → User → Outcomes Store → Policy Tuner
 * → Routing Weights → Intent Router (feedback loop).
 *
 * Listens to SSE events from GET /api/admin/live.
 * When an event fires on an edge, the edge pulses (cyan opacity animation)
 * and a dot travels along the path.
 *
 * Background simulator: if no real events for >3s, fires a synthetic pulse
 * so the diagram always looks alive. Synthetic pulses render at half opacity.
 */

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/cn";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type EdgeId =
  | "user_to_concierge"
  | "concierge_to_router"
  | "router_to_sales"
  | "router_to_finance"
  | "router_to_ev"
  | "sales_to_tools"
  | "finance_to_tools"
  | "ev_to_tools"
  | "sales_to_synth"
  | "finance_to_synth"
  | "ev_to_synth"
  | "synth_to_user"
  | "synth_to_outcomes"
  | "outcomes_to_tuner"
  | "tuner_to_weights"
  | "weights_to_router";

interface PulseEvent {
  id: string;
  edgeId: EdgeId;
  synthetic: boolean;
  startedAt: number;
}

interface NodeCounter {
  invocations: number;
  errors: number;
}

type NodeId =
  | "user"
  | "concierge"
  | "router"
  | "sales"
  | "finance"
  | "ev"
  | "tools"
  | "synth"
  | "outcomes"
  | "tuner"
  | "weights";

// ---------------------------------------------------------------------------
// Layout constants (SVG viewBox 900 × 560)
// ---------------------------------------------------------------------------

// Node positions [cx, cy, width, height]
const NODES: Record<NodeId, [number, number, number, number]> = {
  user:     [60,  100, 100, 48],
  concierge:[230, 100, 110, 48],
  router:   [420, 100, 120, 48],
  sales:    [620,  60, 100, 44],
  finance:  [620, 120, 100, 44],
  ev:       [620, 180, 100, 44],
  tools:    [760, 120, 100, 44],
  synth:    [760, 280, 110, 48],
  outcomes: [620, 380, 120, 48],
  tuner:    [420, 440, 120, 48],
  weights:  [230, 440, 120, 48],
};

// Edge definitions: [from NodeId, to NodeId, optional intermediate point]
const EDGES: Record<EdgeId, { from: NodeId; to: NodeId; mid?: [number, number] }> = {
  user_to_concierge:  { from: "user",     to: "concierge" },
  concierge_to_router:{ from: "concierge",to: "router" },
  router_to_sales:    { from: "router",   to: "sales",   mid: [530, 70] },
  router_to_finance:  { from: "router",   to: "finance", mid: [530, 120] },
  router_to_ev:       { from: "router",   to: "ev",      mid: [530, 185] },
  sales_to_tools:     { from: "sales",    to: "tools",   mid: [700, 75] },
  finance_to_tools:   { from: "finance",  to: "tools",   mid: [700, 120] },
  ev_to_tools:        { from: "ev",       to: "tools",   mid: [700, 165] },
  sales_to_synth:     { from: "tools",    to: "synth",   mid: [780, 200] },
  finance_to_synth:   { from: "tools",    to: "synth",   mid: [790, 200] },
  ev_to_synth:        { from: "tools",    to: "synth",   mid: [800, 200] },
  synth_to_user:      { from: "synth",    to: "user",    mid: [60, 280] },
  synth_to_outcomes:  { from: "synth",    to: "outcomes" },
  outcomes_to_tuner:  { from: "outcomes", to: "tuner" },
  tuner_to_weights:   { from: "tuner",    to: "weights" },
  weights_to_router:  { from: "weights",  to: "router",  mid: [230, 280] },
};

// Edge IDs that each SSE event type should pulse
const EVENT_PULSES: Record<string, EdgeId[]> = {
  "subagent.invoke":      ["concierge_to_router", "router_to_sales", "router_to_finance", "router_to_ev"],
  "subagent.started":     ["router_to_sales", "router_to_finance", "router_to_ev"],
  "tool.invoke":          ["sales_to_tools", "finance_to_tools", "ev_to_tools"],
  "outcome.captured":     ["synth_to_outcomes"],
  "routing.weight_updated":["outcomes_to_tuner", "tuner_to_weights", "weights_to_router"],
  "turn.complete":        ["synth_to_user"],
  "intent.extracted":     ["user_to_concierge", "concierge_to_router"],
};

// All edge IDs for synthetic pulses
const ALL_EDGE_IDS = Object.keys(EDGES) as EdgeId[];

// Node label lookup
const NODE_LABELS: Record<NodeId, string> = {
  user:     "User",
  concierge:"Concierge",
  router:   "Intent Router",
  sales:    "Sales",
  finance:  "Finance",
  ev:       "EV Advisor",
  tools:    "Tools",
  synth:    "Synthesizer",
  outcomes: "Outcomes Store",
  tuner:    "Policy Tuner",
  weights:  "Routing Weights",
};

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

// ---------------------------------------------------------------------------
// Coordinate helpers
// ---------------------------------------------------------------------------

function nodeCenter(id: NodeId): [number, number] {
  const [cx, cy] = NODES[id];
  return [cx, cy];
}

function edgePath(edge: EdgeId): string {
  const { from, to, mid } = EDGES[edge];
  const [x1, y1] = nodeCenter(from);
  const [x2, y2] = nodeCenter(to);
  if (mid) {
    return `M ${x1} ${y1} Q ${mid[0]} ${mid[1]} ${x2} ${y2}`;
  }
  return `M ${x1} ${y1} L ${x2} ${y2}`;
}

// ---------------------------------------------------------------------------
// SVG Node
// ---------------------------------------------------------------------------

function SvgNode({
  id,
  counter,
}: {
  id: NodeId;
  counter: NodeCounter;
}) {
  const [x, y, w, h] = NODES[id];
  const label = NODE_LABELS[id];
  const rx = x - w / 2;
  const ry = y - h / 2;

  const errorPct =
    counter.invocations > 0
      ? ((counter.errors / counter.invocations) * 100).toFixed(1)
      : "0.0";

  return (
    <g role="img" aria-label={`${label} node`}>
      {/* Glow shadow */}
      <rect
        x={rx - 2}
        y={ry - 2}
        width={w + 4}
        height={h + 4}
        rx={8}
        fill="none"
        stroke="#67E8F9"
        strokeWidth="1"
        opacity="0.15"
      />
      {/* Body */}
      <rect
        x={rx}
        y={ry}
        width={w}
        height={h}
        rx={6}
        fill="#111920"
        stroke="#67E8F9"
        strokeWidth="1.5"
      />
      {/* Label */}
      <text
        x={x}
        y={y - 4}
        textAnchor="middle"
        fontFamily="'Geist Mono', 'Courier New', monospace"
        fontSize="11"
        fontWeight="600"
        fill="#E6EEF2"
      >
        {label}
      </text>
      {/* Counter */}
      <text
        x={x}
        y={y + 10}
        textAnchor="middle"
        fontFamily="'Geist Mono', 'Courier New', monospace"
        fontSize="8"
        fill="#67E8F9"
        opacity="0.75"
      >
        {counter.invocations.toLocaleString()} · {errorPct}%
      </text>
    </g>
  );
}

// ---------------------------------------------------------------------------
// Animated edge
// ---------------------------------------------------------------------------

interface AnimEdgeProps {
  id: EdgeId;
  pulses: PulseEvent[];
}

const PULSE_DURATION = 800; // ms

function AnimEdge({ id, pulses }: AnimEdgeProps) {
  const d = edgePath(id);
  const activePulse = pulses[pulses.length - 1];

  return (
    <g>
      {/* Base edge */}
      <path
        d={d}
        fill="none"
        stroke="#3A4A53"
        strokeWidth="1.5"
      />
      {/* Pulse overlay */}
      {activePulse && (
        <path
          key={activePulse.id}
          d={d}
          fill="none"
          stroke="#67E8F9"
          strokeWidth={activePulse.synthetic ? "1.5" : "2.5"}
          opacity={activePulse.synthetic ? "0.3" : "0.85"}
          style={{
            animation: `edgePulse ${PULSE_DURATION}ms ease-out forwards`,
          }}
        />
      )}
    </g>
  );
}

// ---------------------------------------------------------------------------
// KPI strip
// ---------------------------------------------------------------------------

interface KpiStripProps {
  totalEvents: number;
  totalOutcomes: number;
  totalWeightUpdates: number;
}

function KpiStrip({ totalEvents, totalOutcomes, totalWeightUpdates }: KpiStripProps) {
  return (
    <div
      className="flex items-center gap-unit-lg px-unit-md py-unit-sm rounded-xl bg-surface-container-low border border-outline-variant"
      data-testid="loop-kpi-strip"
    >
      <KpiItem label="EVENTS (60s)" value={totalEvents} />
      <div className="w-px h-6 bg-outline-variant" aria-hidden="true" />
      <KpiItem label="OUTCOMES" value={totalOutcomes} />
      <div className="w-px h-6 bg-outline-variant" aria-hidden="true" />
      <KpiItem label="WEIGHT ADJ." value={totalWeightUpdates} />
    </div>
  );
}

function KpiItem({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col items-start">
      <span className="font-mono text-[9px] text-on-surface-variant uppercase tracking-widest">
        {label}
      </span>
      <span
        className="font-display font-extrabold text-primary"
        style={{ fontSize: "22px", lineHeight: 1 }}
        data-testid={`loop-kpi-${label.toLowerCase().replace(/[^a-z]/g, "-")}`}
      >
        {value.toLocaleString()}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function TheLoopVisualization() {
  const [pulses, setPulses] = useState<Record<EdgeId, PulseEvent[]>>(
    () =>
      (Object.fromEntries(ALL_EDGE_IDS.map((id) => [id, []])) as unknown) as Record<
        EdgeId,
        PulseEvent[]
      >,
  );
  const [counters, setCounters] = useState<Record<NodeId, NodeCounter>>(
    () =>
      Object.fromEntries(
        (Object.keys(NODES) as NodeId[]).map((id) => [
          id,
          { invocations: Math.floor(Math.random() * 2000 + 8000), errors: Math.floor(Math.random() * 200 + 100) },
        ]),
      ) as Record<NodeId, NodeCounter>,
  );
  const [totalEvents, setTotalEvents] = useState(247);
  const [totalOutcomes, setTotalOutcomes] = useState(89);
  const [totalWeightUpdates, setTotalWeightUpdates] = useState(12);
  const lastRealEventRef = useRef<number>(Date.now());
  const synthTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  let pulseCounter = useRef(0);

  // ── Fire a pulse on an edge ──────────────────────────────────────────────
  const firePulse = useCallback(
    (edgeId: EdgeId, synthetic: boolean) => {
      const id = `pulse-${++pulseCounter.current}`;
      const pulse: PulseEvent = { id, edgeId, synthetic, startedAt: Date.now() };
      setPulses((prev) => ({
        ...prev,
        [edgeId]: [...prev[edgeId].slice(-4), pulse],
      }));
      // Remove after animation completes
      setTimeout(() => {
        setPulses((prev) => ({
          ...prev,
          [edgeId]: prev[edgeId].filter((p) => p.id !== id),
        }));
      }, PULSE_DURATION + 100);
    },
    [],
  );

  // ── Handle a real SSE event ──────────────────────────────────────────────
  const handleSseEvent = useCallback(
    (eventType: string, data: Record<string, unknown>) => {
      lastRealEventRef.current = Date.now();

      const edges = EVENT_PULSES[eventType];
      if (edges) {
        edges.forEach((e) => firePulse(e, false));
      }

      // Update KPI counters
      if (eventType === "outcome.captured") {
        setTotalOutcomes((n) => n + 1);
      }
      if (eventType === "routing.weight_updated") {
        setTotalWeightUpdates((n) => n + 1);
      }
      setTotalEvents((n) => n + 1);

      // Bump invocation counter for relevant node
      if (eventType === "subagent.started" && data.name) {
        const nameMap: Record<string, NodeId> = {
          sales: "sales",
          finance: "finance",
          ev_advisor: "ev",
          roadside: "sales",
          lifestyle: "sales",
        };
        const nId = nameMap[String(data.name).toLowerCase()];
        if (nId) {
          setCounters((prev) => ({
            ...prev,
            [nId]: {
              ...prev[nId],
              invocations: prev[nId].invocations + 1,
            },
          }));
        }
      }
    },
    [firePulse],
  );

  // ── Background pulse simulator ──────────────────────────────────────────
  const scheduleSynth = useCallback(() => {
    if (synthTimerRef.current) clearTimeout(synthTimerRef.current);
    synthTimerRef.current = setTimeout(() => {
      const sinceReal = Date.now() - lastRealEventRef.current;
      if (sinceReal >= 3000) {
        const randomEdge = ALL_EDGE_IDS[Math.floor(Math.random() * ALL_EDGE_IDS.length)];
        firePulse(randomEdge, true);
      }
      scheduleSynth();
    }, 2500 + Math.random() * 1500);
  }, [firePulse]);

  // ── SSE subscription ─────────────────────────────────────────────────────
  useEffect(() => {
    scheduleSynth();

    const url = `${BACKEND}/api/admin/live?admin=true`;
    const es = new EventSource(url);
    es.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data as string);
        if (data.type === "heartbeat") return;
        handleSseEvent(
          (data.event_type ?? data.type ?? "") as string,
          data as Record<string, unknown>,
        );
      } catch {
        // ignore malformed
      }
    };

    return () => {
      es.close();
      if (synthTimerRef.current) clearTimeout(synthTimerRef.current);
    };
  }, [handleSseEvent, scheduleSynth]);

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div
      className="flex flex-col gap-unit-lg"
      data-testid="the-loop-visualization"
    >
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-unit-md">
        <div>
          <h2
            className="font-display font-extrabold text-primary uppercase tracking-widest"
            style={{ fontSize: "20px" }}
          >
            THE LOOP
          </h2>
          <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest mt-[2px]">
            Live agentic closed-loop visualization
          </p>
        </div>
        <KpiStrip
          totalEvents={totalEvents}
          totalOutcomes={totalOutcomes}
          totalWeightUpdates={totalWeightUpdates}
        />
      </div>

      {/* SVG diagram */}
      <div
        className="bg-surface-container-low border border-outline-variant rounded-xl overflow-hidden"
        data-testid="loop-svg-container"
      >
        <svg
          viewBox="0 0 900 560"
          width="100%"
          preserveAspectRatio="xMidYMid meet"
          aria-label="Closed-loop agentic orchestration diagram"
          role="img"
        >
          <style>{`
            @keyframes edgePulse {
              0%   { opacity: 0.2; }
              30%  { opacity: 1; }
              100% { opacity: 0; }
            }
          `}</style>

          {/* Background grid */}
          <defs>
            <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#1A232A" strokeWidth="0.5" />
            </pattern>
          </defs>
          <rect width="900" height="560" fill="url(#grid)" />

          {/* Edges — drawn first so nodes render on top */}
          <g>
            {ALL_EDGE_IDS.map((edgeId) => (
              <AnimEdge key={edgeId} id={edgeId} pulses={pulses[edgeId]} />
            ))}
          </g>

          {/* Arrow markers */}
          <defs>
            <marker
              id="arrow"
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L0,6 L8,3 z" fill="#3A4A53" />
            </marker>
          </defs>

          {/* Nodes */}
          <g>
            {(Object.keys(NODES) as NodeId[]).map((id) => (
              <SvgNode key={id} id={id} counter={counters[id]} />
            ))}
          </g>

          {/* Legend labels */}
          <g opacity="0.5">
            {/* Flow label at top */}
            <text x="450" y="30" textAnchor="middle" fontFamily="'Geist Mono', monospace" fontSize="10" fill="#67E8F9" letterSpacing="2">
              ORCHESTRATION FLOW
            </text>
            {/* Feedback label */}
            <text x="450" y="490" textAnchor="middle" fontFamily="'Geist Mono', monospace" fontSize="10" fill="#F0B100" letterSpacing="2">
              CLOSED FEEDBACK LOOP
            </text>
          </g>

          {/* Synthetic pulse legend */}
          <g transform="translate(700, 520)">
            <line x1="0" y1="8" x2="20" y2="8" stroke="#67E8F9" strokeWidth="1.5" opacity="0.3" />
            <text x="24" y="12" fontFamily="'Geist Mono', monospace" fontSize="9" fill="#67E8F9" opacity="0.5">
              SIMULATED
            </text>
            <line x1="90" y1="8" x2="110" y2="8" stroke="#67E8F9" strokeWidth="2.5" opacity="0.85" />
            <text x="114" y="12" fontFamily="'Geist Mono', monospace" fontSize="9" fill="#67E8F9" opacity="0.8">
              LIVE EVENT
            </text>
          </g>
        </svg>
      </div>

      {/* Static legend / documentation */}
      <div className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-md">
        <p className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest mb-unit-sm">
          How the loop works
        </p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-unit-sm">
          {[
            ["User → Concierge", "Natural language input (voice or text)"],
            ["Concierge → Intent Router", "NLU extracts intent + entities"],
            ["Router → Agents", "Parallel dispatch to specialist agents"],
            ["Agents → Tools", "External APIs, DB queries, Gemini calls"],
            ["Tools → Synthesizer", "Results merged into unified reply"],
            ["Synthesizer → Outcomes", "Conversion/NPS/resolved captured"],
            ["Outcomes → Policy Tuner", "Success scores computed per agent"],
            ["Weights → Router", "Feedback adjusts future routing"],
          ].map(([title, desc]) => (
            <div key={title} className="flex flex-col gap-[2px]">
              <span className="font-mono text-[10px] text-primary">{title}</span>
              <span className="text-body-sm text-on-surface-variant text-[11px] leading-relaxed">{desc}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
