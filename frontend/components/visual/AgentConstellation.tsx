"use client";

/**
 * AgentConstellation — radial graph of the multi-agent system, animated in
 * sync with a turn's behind-the-scenes events.
 *
 * Center node = Intent Router. 8 specialist agents around it at fixed
 * angles. As `events` (strings or structured events) stream in, we parse
 * which agent and tool each line references, light up the corresponding
 * node + edge, and surface a tool-call timeline beneath the graph.
 *
 * Jury context: a chatbot is a black box. This is the moment we open the
 * box — viewers see exactly which specialists fire, in what order, for
 * each user intent. Replaces the static "behind the scenes" log on /demo.
 */

import { useMemo } from "react";
import { cn } from "@/lib/cn";

// ---------------------------------------------------------------------------
// Agent catalog — 8 specialists around the Intent Router
// ---------------------------------------------------------------------------

interface AgentNode {
  id: string;
  label: string;
  /** Search aliases used when parsing behind-scenes strings. */
  aliases: string[];
  /** Tools the agent typically calls. Used for hint chips. */
  exampleTools: string[];
  icon: string;
}

const AGENTS: AgentNode[] = [
  { id: "lifestyle_match",   label: "Lifestyle Match",    aliases: ["lifestyle match", "lifestyle"],                                         exampleTools: ["score_lifestyle_match"], icon: "person_search" },
  { id: "sales",             label: "Sales",              aliases: ["sales agent", "sales"],                                                  exampleTools: ["get_on_road_price", "compare_models"], icon: "directions_car" },
  { id: "finance",           label: "Finance",            aliases: ["finance agent", "finance", "tata capital"],                              exampleTools: ["get_emi_quote", "apply_for_loan"], icon: "request_quote" },
  { id: "exchange_valuator", label: "Exchange",           aliases: ["exchange valuator", "exchange", "tata motors assured"],                  exampleTools: ["get_exchange_valuation"], icon: "swap_horiz" },
  { id: "test_drive_coach",  label: "Test Drive Coach",   aliases: ["test drive coach", "test drive"],                                        exampleTools: ["find_nearest_dealer", "book_test_drive"], icon: "tour" },
  { id: "ev_advisor",        label: "EV Advisor",         aliases: ["ev advisor", "ev trip", "ev planner", "charging"],                       exampleTools: ["plan_ev_trip", "get_charging_stations"], icon: "ev_station" },
  { id: "roadside",          label: "Roadside",           aliases: ["roadside", "rsa", "first responder"],                                     exampleTools: ["dispatch_rsa"], icon: "emergency" },
  { id: "concierge_plus",    label: "Concierge+",         aliases: ["concierge plus", "plus tier", "subscription", "loyalty"],                exampleTools: ["enrol_plus_tier"], icon: "diamond" },
];

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------

const VIEW_W = 520;
const VIEW_H = 360;
const CENTER_X = VIEW_W / 2;
const CENTER_Y = VIEW_H / 2;
const RADIUS = 130;

function nodePosition(idx: number): { x: number; y: number } {
  // Start at top (270°), distribute clockwise.
  const angle = (-Math.PI / 2) + (idx * (2 * Math.PI)) / AGENTS.length;
  return {
    x: CENTER_X + RADIUS * Math.cos(angle),
    y: CENTER_Y + RADIUS * Math.sin(angle),
  };
}

// ---------------------------------------------------------------------------
// Event parsing
// ---------------------------------------------------------------------------

interface ParsedEvent {
  /** Original log line. */
  raw: string;
  /** Agent ids referenced (one line can reference multiple). */
  agents: string[];
  /** Tool name extracted from "<name> tool" patterns. */
  tool?: string;
  /** Latency in ms if the line ends with "in NNNms" / "NNNms". */
  latencyMs?: number;
}

function parseEvent(line: string): ParsedEvent {
  const lower = line.toLowerCase();
  const agents: string[] = [];
  for (const a of AGENTS) {
    if (a.aliases.some((alias) => lower.includes(alias))) {
      agents.push(a.id);
    }
  }
  // Tool extraction: matches "<word_with_underscore> tool" or
  // "tool dispatched: <name>".
  const toolMatch =
    lower.match(/([a-z_]+)\s+tool/) ??
    lower.match(/tool\s+dispatched.*?:?\s*([a-z_]+)/) ??
    lower.match(/^([a-z_]+)\s+→/);
  const tool = toolMatch ? toolMatch[1] : undefined;

  // Latency: "in 412ms" or "412ms" anywhere in the string.
  const latencyMatch = lower.match(/(\d{1,5})\s*ms/);
  const latencyMs = latencyMatch ? Number(latencyMatch[1]) : undefined;

  return { raw: line, agents, tool, latencyMs };
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface AgentConstellationProps {
  /** Lines emitted so far this chapter, in order. */
  events: string[];
  /** Whether the turn is still streaming (pulses the center). */
  active?: boolean;
  /** Optional provider name to display on the center node. */
  provider?: string;
  className?: string;
}

export default function AgentConstellation({
  events,
  active = true,
  provider = "Gemini 2.5 Pro",
  className,
}: AgentConstellationProps) {
  const parsed = useMemo(() => events.map(parseEvent), [events]);

  // Which agents are "active" now (any event mentions them) and their stats.
  const agentStats = useMemo(() => {
    const stats: Record<string, { invocations: number; tools: string[]; latencyMs: number[] }> = {};
    for (const ev of parsed) {
      for (const agentId of ev.agents) {
        stats[agentId] ??= { invocations: 0, tools: [], latencyMs: [] };
        stats[agentId].invocations += 1;
        if (ev.tool && !stats[agentId].tools.includes(ev.tool)) {
          stats[agentId].tools.push(ev.tool);
        }
        if (ev.latencyMs != null) {
          stats[agentId].latencyMs.push(ev.latencyMs);
        }
      }
    }
    return stats;
  }, [parsed]);

  const activeIds = new Set(Object.keys(agentStats));
  const totalLatency = parsed
    .map((p) => p.latencyMs ?? 0)
    .reduce((a, b) => a + b, 0);
  const toolCount = parsed.filter((p) => p.tool).length;

  // Intent extraction — pull the matched intent + confidence from the first
  // event that mentions "matched X at Y" or "intent_router matched".
  const intent = useMemo(() => {
    for (const ev of parsed) {
      const m = ev.raw.match(
        /matched\s+([a-z_+,\s]+?)\s+at\s+([0-9.]+)\s*confidence/i,
      );
      if (m) return { name: m[1].trim(), confidence: Number(m[2]) };
      const m2 = ev.raw.match(/matched:\s+([a-z_+,\s]+)/i);
      if (m2) return { name: m2[1].trim(), confidence: null };
    }
    return null;
  }, [parsed]);

  // Synthesis extraction — find a line that mentions the synthesizer.
  const synthesis = useMemo(() => {
    for (const ev of parsed) {
      if (/synthesi[sz]er/i.test(ev.raw)) {
        return { line: ev.raw, latencyMs: ev.latencyMs };
      }
    }
    return null;
  }, [parsed]);

  return (
    <div className={cn("flex flex-col gap-3", className)} data-testid="agent-constellation">
      {/* Header strip — what this turn invoked, in one glance */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "w-2 h-2 rounded-full",
              active ? "bg-primary animate-pulse" : "bg-on-surface-variant/50",
            )}
            aria-hidden="true"
          />
          <p className="font-mono text-[10px] text-primary uppercase tracking-widest">
            Agent constellation · {activeIds.size}/{AGENTS.length} specialists fired
          </p>
        </div>
        <p className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest">
          {toolCount} tools · {totalLatency}ms total · {provider}
        </p>
      </div>

      {/* Intent classification chip — what the Intent Router decided. */}
      {intent && (
        <div className="flex items-center gap-2 bg-primary/5 border border-primary/30 rounded-md px-2 py-1">
          <span className="font-mono text-[9px] text-primary uppercase tracking-widest">
            Intent
          </span>
          <code className="font-mono text-[11px] text-primary">{intent.name}</code>
          {intent.confidence != null && (
            <span className="ml-auto font-mono text-[10px] text-status-success">
              {(intent.confidence * 100).toFixed(0)}% confidence
            </span>
          )}
        </div>
      )}

      {/* SVG graph */}
      <div className="relative bg-surface-container-lowest border border-outline-variant rounded-xl overflow-hidden">
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          className="w-full h-auto"
          role="img"
          aria-label="Agent constellation — active agents and edges from intent router"
        >
          {/* Soft radial backdrop */}
          <defs>
            <radialGradient id="acdrop" cx="50%" cy="50%" r="60%">
              <stop offset="0%" stopColor="rgba(103,232,249,0.10)" />
              <stop offset="100%" stopColor="rgba(14,20,25,0)" />
            </radialGradient>
            <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="3" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <rect width="100%" height="100%" fill="url(#acdrop)" />

          {/* Orbit ring */}
          <circle
            cx={CENTER_X}
            cy={CENTER_Y}
            r={RADIUS}
            fill="none"
            stroke="rgba(103,232,249,0.10)"
            strokeWidth={1}
            strokeDasharray="2 4"
          />

          {/* Edges — drawn only for active agents */}
          {AGENTS.map((a, i) => {
            const { x, y } = nodePosition(i);
            const isActive = activeIds.has(a.id);
            return (
              <line
                key={`edge-${a.id}`}
                x1={CENTER_X}
                y1={CENTER_Y}
                x2={x}
                y2={y}
                stroke={isActive ? "rgba(103,232,249,0.85)" : "rgba(103,232,249,0.10)"}
                strokeWidth={isActive ? 1.5 : 1}
                filter={isActive ? "url(#glow)" : undefined}
                style={{
                  transition: "all 600ms ease-out",
                }}
              />
            );
          })}

          {/* Specialist nodes */}
          {AGENTS.map((a, i) => {
            const { x, y } = nodePosition(i);
            const isActive = activeIds.has(a.id);
            const stats = agentStats[a.id];
            // Label position — push outward from the node.
            const labelAngle = (-Math.PI / 2) + (i * (2 * Math.PI)) / AGENTS.length;
            const labelDX = Math.cos(labelAngle) * 38;
            const labelDY = Math.sin(labelAngle) * 38;
            const labelAnchor =
              Math.cos(labelAngle) > 0.3 ? "start" :
              Math.cos(labelAngle) < -0.3 ? "end" : "middle";
            return (
              <g key={a.id} data-testid={`constellation-node-${a.id}`}>
                <circle
                  cx={x}
                  cy={y}
                  r={isActive ? 18 : 12}
                  fill={isActive ? "rgba(103,232,249,0.18)" : "rgba(28,38,46,0.85)"}
                  stroke={isActive ? "rgba(103,232,249,1)" : "rgba(120,140,150,0.45)"}
                  strokeWidth={isActive ? 2 : 1}
                  filter={isActive ? "url(#glow)" : undefined}
                  style={{ transition: "all 400ms ease-out" }}
                />
                {isActive && (
                  <circle
                    cx={x}
                    cy={y}
                    r={22}
                    fill="none"
                    stroke="rgba(103,232,249,0.4)"
                    strokeWidth={1}
                  >
                    <animate attributeName="r" values="14;30;14" dur="1.8s" repeatCount="indefinite" />
                    <animate attributeName="opacity" values="0.6;0;0.6" dur="1.8s" repeatCount="indefinite" />
                  </circle>
                )}
                <text
                  x={x + labelDX}
                  y={y + labelDY}
                  textAnchor={labelAnchor}
                  dominantBaseline="middle"
                  className="font-mono"
                  style={{
                    fontSize: "10px",
                    letterSpacing: "0.05em",
                    textTransform: "uppercase",
                    fill: isActive ? "rgb(103,232,249)" : "rgba(180,195,205,0.55)",
                    transition: "fill 400ms ease-out",
                  }}
                >
                  {a.label}
                </text>
                {isActive && stats && stats.latencyMs.length > 0 && (
                  <text
                    x={x + labelDX}
                    y={y + labelDY + 12}
                    textAnchor={labelAnchor}
                    dominantBaseline="middle"
                    className="font-mono"
                    style={{ fontSize: "9px", fill: "rgba(103,232,249,0.7)" }}
                  >
                    {stats.latencyMs[stats.latencyMs.length - 1]}ms
                  </text>
                )}
              </g>
            );
          })}

          {/* Center: Intent Router */}
          <g>
            <circle
              cx={CENTER_X}
              cy={CENTER_Y}
              r={28}
              fill="rgba(10,15,18,0.85)"
              stroke={active ? "rgba(103,232,249,1)" : "rgba(103,232,249,0.5)"}
              strokeWidth={2}
              filter={active ? "url(#glow)" : undefined}
            />
            <text
              x={CENTER_X}
              y={CENTER_Y - 3}
              textAnchor="middle"
              dominantBaseline="middle"
              className="font-mono"
              style={{
                fontSize: "9px",
                fill: "rgb(103,232,249)",
                letterSpacing: "0.1em",
                textTransform: "uppercase",
              }}
            >
              Intent
            </text>
            <text
              x={CENTER_X}
              y={CENTER_Y + 8}
              textAnchor="middle"
              dominantBaseline="middle"
              className="font-mono"
              style={{
                fontSize: "9px",
                fill: "rgb(103,232,249)",
                letterSpacing: "0.1em",
                textTransform: "uppercase",
              }}
            >
              Router
            </text>
            {active && (
              <circle cx={CENTER_X} cy={CENTER_Y} r={32} fill="none" stroke="rgba(103,232,249,0.4)" strokeWidth={1}>
                <animate attributeName="r" values="28;46;28" dur="2.4s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="0.6;0;0.6" dur="2.4s" repeatCount="indefinite" />
              </circle>
            )}
          </g>
        </svg>
      </div>

      {/* Synthesizer chip — when the synth has merged outputs */}
      {synthesis && (
        <div className="flex items-center gap-2 bg-status-success/5 border border-status-success/30 rounded-md px-2 py-1">
          <span className="font-mono text-[9px] text-status-success uppercase tracking-widest">
            Synthesizer
          </span>
          <span className="font-mono text-[10px] text-on-surface truncate flex-1">
            {synthesis.line.replace(/^Synthesizer\s+/i, "")}
          </span>
          {synthesis.latencyMs != null && (
            <span className="font-mono text-[10px] text-status-success">{synthesis.latencyMs}ms</span>
          )}
        </div>
      )}

      {/* Tool-call timeline — last 4 lines with parsed metadata */}
      <div className="flex flex-col gap-1">
        <p className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest">
          Tool timeline
        </p>
        <div className="flex flex-col gap-1 max-h-[140px] overflow-y-auto scrollbar-none">
          {parsed.length === 0 && (
            <p className="font-mono text-[11px] text-on-surface-variant italic">
              Awaiting first event…
            </p>
          )}
          {parsed.slice().reverse().map((ev, i) => (
            <div
              key={`${i}-${ev.raw}`}
              className="flex items-center gap-2 border-l-2 pl-2 py-0.5"
              style={{
                borderColor: ev.agents.length > 0 ? "rgba(103,232,249,0.6)" : "rgba(120,140,150,0.3)",
                animation: "bubbleIn 200ms ease-out both",
              }}
            >
              {ev.agents.length > 0 && (
                <span className="font-mono text-[9px] text-primary uppercase tracking-widest">
                  {ev.agents
                    .map((id) => AGENTS.find((a) => a.id === id)?.label ?? id)
                    .join(" + ")}
                </span>
              )}
              {ev.tool && (
                <span className="font-mono text-[9px] text-on-surface bg-surface-container px-1 rounded">
                  {ev.tool}
                </span>
              )}
              {ev.latencyMs != null && (
                <span className="font-mono text-[9px] text-status-success">
                  {ev.latencyMs}ms
                </span>
              )}
              <span className="font-mono text-[10px] text-on-surface-variant truncate flex-1">
                {ev.raw}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
