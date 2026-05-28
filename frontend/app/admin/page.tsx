"use client";

/**
 * /admin — Supervisor dashboard.
 *
 * Auth: checks ?admin=true query param OR localStorage.admin === "true"
 * All data fetched from /api/admin/* endpoints.
 *
 * Layout:
 *   [4 KPI tiles row]
 *   [Live activity feed left] [Anomalies queue right]
 *   [Outcome rollup chart]
 *   [Proactive triggers queue]
 *   [Audit log table]
 */

import React, {
  useEffect,
  useState,
  useRef,
  useCallback,
  useMemo,
} from "react";
import TopBar from "@/components/design-system/TopBar";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface KPIData {
  active_conversations: number;
  routing_accuracy: number;
  tool_calls_60min: number;
  pending_confirmations: number;
  computed_at: string | null;
}

interface AnomalyRow {
  id: string;
  metric: string;
  severity: "HIGH" | "MEDIUM" | "LOW";
  value: number | null;
  threshold: number | null;
  affected_agent: string | null;
  affected_tool: string | null;
  description: string;
  status: string;
  detected_at: string | null;
}

interface AuditRow {
  id: number;
  session_id: string | null;
  event_type: string;
  agent: string | null;
  tool: string | null;
  latency_ms: number | null;
  created_at: string | null;
}

interface ProactiveTriggerRow {
  id: string;
  agent: string;
  customer_id: string | null;
  trigger_reason: string;
  proposed_action: Record<string, unknown>;
  status: string;
  channel: string | null;
  created_at: string | null;
}

interface OutcomeRollupData {
  days: number;
  rollup: Record<string, Record<string, { count: number; mean_value: number | null }>>;
}

interface RoutingWeight {
  intent: string;
  agent: string;
  weight: number;
  updated_by: string | null;
  updated_at: string | null;
}

// ---------------------------------------------------------------------------
// API helpers
// ---------------------------------------------------------------------------

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

function adminHeader(): Record<string, string> {
  return { "Content-Type": "application/json" };
}

async function apiFetch<T>(path: string): Promise<T> {
  const url = `${BACKEND}${path}${path.includes("?") ? "&" : "?"}admin=true`;
  const res = await fetch(url, { headers: adminHeader() });
  if (!res.ok) throw new Error(`API ${path} failed: ${res.status}`);
  return res.json();
}

async function apiPost<T>(path: string): Promise<T> {
  const url = `${BACKEND}${path}${path.includes("?") ? "&" : "?"}admin=true`;
  const res = await fetch(url, { method: "POST", headers: adminHeader() });
  if (!res.ok) throw new Error(`API POST ${path} failed: ${res.status}`);
  return res.json();
}

// ---------------------------------------------------------------------------
// Auth guard
// ---------------------------------------------------------------------------

function useAdminAuth(): boolean {
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (
      params.get("admin") === "true" ||
      localStorage.getItem("admin") === "true"
    ) {
      setIsAdmin(true);
      localStorage.setItem("admin", "true");
    }
  }, []);
  return isAdmin;
}

// ---------------------------------------------------------------------------
// KPI Tile
// ---------------------------------------------------------------------------

function KPITile({
  label,
  value,
  unit,
  color,
}: {
  label: string;
  value: number | string;
  unit?: string;
  color: "blue" | "green" | "amber" | "red";
}) {
  const colorMap: Record<string, string> = {
    blue: "text-primary border-primary/20 bg-primary/5",
    green: "text-emerald-600 border-emerald-600/20 bg-emerald-600/5",
    amber: "text-amber-600 border-amber-600/20 bg-amber-600/5",
    red: "text-red-600 border-red-600/20 bg-red-600/5",
  };
  return (
    <div
      className={`rounded-xl border p-5 flex flex-col gap-2 ${colorMap[color]}`}
    >
      <span className="text-xs font-mono uppercase tracking-widest opacity-70">
        {label}
      </span>
      <span className="text-3xl font-display font-bold">
        {value}
        {unit && <span className="text-sm ml-1 opacity-60">{unit}</span>}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Severity badge
// ---------------------------------------------------------------------------

function SeverityBadge({ severity }: { severity: string }) {
  const map: Record<string, string> = {
    HIGH: "bg-red-100 text-red-700 border-red-300",
    MEDIUM: "bg-amber-100 text-amber-700 border-amber-300",
    LOW: "bg-sky-100 text-sky-700 border-sky-300",
  };
  return (
    <span
      className={`text-xs font-mono px-2 py-0.5 rounded border ${map[severity] ?? "bg-surface-container-lowest border-outline-variant text-on-background"}`}
    >
      {severity}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Simple SVG outcome chart (line/area per agent, no charting lib)
// ---------------------------------------------------------------------------

function OutcomeChart({ rollup }: { rollup: OutcomeRollupData["rollup"] }) {
  const agents = Object.keys(rollup);
  if (agents.length === 0) {
    return (
      <div className="flex items-center justify-center h-32 text-on-surface-variant text-sm font-mono">
        No outcome data yet
      </div>
    );
  }

  const outcomeTypes = ["conversion", "resolved", "gated_confirmed"];
  const COLORS = ["#004f8e", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];

  // Build bar data: agent → total conversions + resolved
  const barData = agents.map((agent, i) => {
    const agentData = rollup[agent];
    const conversions = agentData["conversion"]?.count ?? 0;
    const resolved = agentData["resolved"]?.count ?? 0;
    return { agent, conversions, resolved, color: COLORS[i % COLORS.length] };
  });

  const maxVal = Math.max(...barData.map((d) => d.conversions + d.resolved), 1);
  const chartW = 400;
  const chartH = 120;
  const barW = Math.min(40, (chartW - 40) / barData.length - 8);

  return (
    <div className="overflow-x-auto">
      <svg
        viewBox={`0 0 ${chartW} ${chartH + 40}`}
        className="w-full max-w-xl"
        aria-label="Outcome rollup chart"
      >
        {/* Y axis labels */}
        {[0, 0.5, 1].map((pct) => (
          <g key={pct}>
            <line
              x1={40}
              x2={chartW}
              y1={chartH - pct * chartH}
              y2={chartH - pct * chartH}
              stroke="#c1c7d3"
              strokeWidth="0.5"
              strokeDasharray="3 3"
            />
            <text
              x={2}
              y={chartH - pct * chartH + 4}
              fontSize="8"
              fill="#6b7280"
            >
              {Math.round(pct * maxVal)}
            </text>
          </g>
        ))}

        {/* Bars */}
        {barData.map((d, i) => {
          const x =
            40 + i * ((chartW - 40) / barData.length) + barW * 0.1;
          const convH = (d.conversions / maxVal) * chartH;
          const resolvedH = (d.resolved / maxVal) * chartH;
          const totalH = ((d.conversions + d.resolved) / maxVal) * chartH;
          return (
            <g key={d.agent}>
              {/* Total (resolved, lighter) */}
              <rect
                x={x}
                y={chartH - totalH}
                width={barW}
                height={totalH}
                fill={d.color}
                opacity={0.3}
                rx={2}
              />
              {/* Conversions (darker) */}
              <rect
                x={x}
                y={chartH - convH}
                width={barW}
                height={convH}
                fill={d.color}
                rx={2}
              />
              {/* Agent label */}
              <text
                x={x + barW / 2}
                y={chartH + 16}
                fontSize="8"
                fill="#6b7280"
                textAnchor="middle"
              >
                {d.agent.substring(0, 8)}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Legend */}
      <div className="flex gap-4 mt-2 text-xs text-on-surface-variant">
        {agents.map((agent, i) => (
          <div key={agent} className="flex items-center gap-1">
            <span
              className="inline-block w-3 h-3 rounded-sm"
              style={{ backgroundColor: COLORS[i % COLORS.length] }}
            />
            {agent}
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Live Activity Feed (SSE)
// ---------------------------------------------------------------------------

function LiveFeed() {
  const [events, setEvents] = useState<string[]>([]);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const url = `${BACKEND}/api/admin/live?admin=true`;
    const es = new EventSource(url);
    es.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.type === "heartbeat") return;
        const line = `${new Date().toLocaleTimeString()} · ${data.event_type ?? "event"}${data.agent ? ` [${data.agent}]` : ""}${data.tool ? ` (${data.tool})` : ""}`;
        setEvents((prev) => [line, ...prev].slice(0, 80));
      } catch {
        // ignore parse errors
      }
    };
    return () => es.close();
  }, []);

  return (
    <div
      ref={listRef}
      className="overflow-y-auto max-h-64 font-mono text-xs leading-relaxed text-on-surface-variant space-y-1"
    >
      {events.length === 0 && (
        <p className="text-center opacity-50 py-4">Waiting for events...</p>
      )}
      {events.map((line, i) => (
        <div key={i} className="border-b border-outline-variant/30 pb-1">
          {line}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Closed Loop View
// ---------------------------------------------------------------------------

function ClosedLoopView({
  weights,
}: {
  weights: RoutingWeight[];
}) {
  return (
    <div className="space-y-4">
      {/* Static SVG diagram of The Loop */}
      <svg
        viewBox="0 0 500 180"
        className="w-full max-w-lg border border-outline-variant rounded-lg p-2 bg-surface-container-lowest"
        aria-label="Closed loop diagram"
      >
        {/* Customer Profile box */}
        <rect x={180} y={8} width={140} height={36} rx={6} fill="#004f8e" opacity={0.15} stroke="#004f8e" strokeWidth={1} />
        <text x={250} y={31} textAnchor="middle" fontSize={10} fill="#004f8e" fontWeight="bold">CUSTOMER PROFILE</text>

        {/* Agents box */}
        <rect x={160} y={68} width={180} height={36} rx={6} fill="#10b981" opacity={0.12} stroke="#10b981" strokeWidth={1} />
        <text x={250} y={91} textAnchor="middle" fontSize={10} fill="#10b981" fontWeight="bold">SUB-AGENTS (8+)</text>

        {/* Outcome Store */}
        <rect x={360} y={68} width={120} height={36} rx={6} fill="#f59e0b" opacity={0.12} stroke="#f59e0b" strokeWidth={1} />
        <text x={420} y={87} textAnchor="middle" fontSize={9} fill="#f59e0b" fontWeight="bold">OUTCOME STORE</text>

        {/* Policy Tuner */}
        <rect x={360} y={130} width={120} height={36} rx={6} fill="#8b5cf6" opacity={0.12} stroke="#8b5cf6" strokeWidth={1} />
        <text x={420} y={149} textAnchor="middle" fontSize={9} fill="#8b5cf6" fontWeight="bold">POLICY TUNER</text>

        {/* Arrows */}
        <line x1={250} y1={44} x2={250} y2={68} stroke="#6b7280" strokeWidth={1} markerEnd="url(#arrow)" />
        <line x1={340} y1={86} x2={360} y2={86} stroke="#6b7280" strokeWidth={1} markerEnd="url(#arrow)" />
        <line x1={420} y1={104} x2={420} y2={130} stroke="#6b7280" strokeWidth={1} markerEnd="url(#arrow)" />
        <line x1={360} y1={148} x2={250} y2={44} stroke="#6b7280" strokeWidth={1} strokeDasharray="4 2" />

        <defs>
          <marker id="arrow" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto">
            <path d="M0,0 L6,3 L0,6 Z" fill="#6b7280" />
          </marker>
        </defs>
      </svg>

      {/* Routing weights table */}
      {weights.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-xs font-mono border-collapse">
            <thead>
              <tr className="border-b border-outline-variant">
                <th className="text-left py-2 pr-4 text-on-surface-variant">Intent</th>
                <th className="text-left py-2 pr-4 text-on-surface-variant">Agent</th>
                <th className="text-right py-2 text-on-surface-variant">Weight</th>
                <th className="text-right py-2 text-on-surface-variant">Updated by</th>
              </tr>
            </thead>
            <tbody>
              {weights.map((w, i) => (
                <tr key={i} className="border-b border-outline-variant/40">
                  <td className="py-1.5 pr-4">{w.intent}</td>
                  <td className="py-1.5 pr-4 text-primary">{w.agent}</td>
                  <td className="py-1.5 text-right">
                    <span
                      className={`px-1.5 py-0.5 rounded ${w.weight > 1.0 ? "bg-green-100 text-green-700" : w.weight < 1.0 ? "bg-red-100 text-red-700" : "text-on-surface-variant"}`}
                    >
                      {w.weight.toFixed(3)}
                    </span>
                  </td>
                  <td className="py-1.5 text-right text-on-surface-variant">
                    {w.updated_by ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-xs text-on-surface-variant font-mono">
          No routing weights yet — policy tuner runs hourly.
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Admin Page
// ---------------------------------------------------------------------------

export default function AdminPage() {
  const isAdmin = useAdminAuth();

  const [kpi, setKpi] = useState<KPIData | null>(null);
  const [anomalies, setAnomalies] = useState<AnomalyRow[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [proactive, setProactive] = useState<ProactiveTriggerRow[]>([]);
  const [rollup, setRollup] = useState<OutcomeRollupData | null>(null);
  const [weights, setWeights] = useState<RoutingWeight[]>([]);
  const [activeTab, setActiveTab] = useState<
    "overview" | "anomalies" | "proactive" | "audit" | "loop"
  >("overview");
  const [auditSearch, setAuditSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [runningAgent, setRunningAgent] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [kpiRes, anomRes, auditRes, proRes, rollupRes, weightsRes] =
        await Promise.allSettled([
          apiFetch<KPIData>("/api/admin/kpi"),
          apiFetch<{ anomalies: AnomalyRow[] }>("/api/admin/anomalies?status=open"),
          apiFetch<{ events: AuditRow[] }>("/api/admin/audit?limit=100"),
          apiFetch<{ triggers: ProactiveTriggerRow[] }>("/api/admin/proactive?status=proposed"),
          apiFetch<OutcomeRollupData>("/api/admin/outcomes/rollup?days=7"),
          apiFetch<{ weights: RoutingWeight[] }>("/api/admin/routing-weights"),
        ]);

      if (kpiRes.status === "fulfilled") setKpi(kpiRes.value);
      if (anomRes.status === "fulfilled") setAnomalies(anomRes.value.anomalies);
      if (auditRes.status === "fulfilled") setAudit(auditRes.value.events);
      if (proRes.status === "fulfilled") setProactive(proRes.value.triggers);
      if (rollupRes.status === "fulfilled") setRollup(rollupRes.value);
      if (weightsRes.status === "fulfilled") setWeights(weightsRes.value.weights);
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      refresh();
      const interval = setInterval(refresh, 30000);
      return () => clearInterval(interval);
    }
  }, [isAdmin, refresh]);

  const handleDismissAnomaly = async (id: string) => {
    try {
      await apiPost(`/api/admin/anomalies/${id}/dismiss`);
      setAnomalies((prev) => prev.filter((a) => a.id !== id));
      setActionMsg("Anomaly dismissed");
    } catch {
      setActionMsg("Failed to dismiss anomaly");
    }
  };

  const handleApproveProactive = async (id: string) => {
    try {
      await apiPost(`/api/admin/proactive/${id}/approve`);
      setProactive((prev) => prev.filter((t) => t.id !== id));
      setActionMsg("Trigger approved");
    } catch {
      setActionMsg("Failed to approve trigger");
    }
  };

  const handleCancelProactive = async (id: string) => {
    try {
      await apiPost(`/api/admin/proactive/${id}/cancel`);
      setProactive((prev) => prev.filter((t) => t.id !== id));
      setActionMsg("Trigger cancelled");
    } catch {
      setActionMsg("Failed to cancel trigger");
    }
  };

  const handleRunAgent = async (agentName: string) => {
    setRunningAgent(agentName);
    try {
      const res = await apiPost<{ proposed_count: number }>(
        `/api/admin/proactive/run/${agentName}`
      );
      setActionMsg(`${agentName} ran: ${res.proposed_count} proposed`);
      await refresh();
    } catch (e) {
      setActionMsg(`Failed to run ${agentName}`);
    } finally {
      setRunningAgent(null);
    }
  };

  const exportAuditJsonl = () => {
    const lines = filteredAudit.map((e) => JSON.stringify(e)).join("\n");
    const blob = new Blob([lines], { type: "application/x-ndjson" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit_${new Date().toISOString().slice(0, 10)}.jsonl`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredAudit = useMemo(
    () =>
      audit.filter(
        (e) =>
          !auditSearch ||
          e.event_type?.toLowerCase().includes(auditSearch.toLowerCase()) ||
          e.agent?.toLowerCase().includes(auditSearch.toLowerCase()) ||
          e.tool?.toLowerCase().includes(auditSearch.toLowerCase())
      ),
    [audit, auditSearch]
  );

  // Not yet authorized
  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <TopBar pageTitle="Admin" showTabs />
        <main className="flex-1 flex flex-col items-center justify-center gap-4">
          <p className="font-display text-2xl text-on-background">
            Admin access required
          </p>
          <p className="text-sm text-on-surface-variant font-mono">
            Add <code className="bg-surface-container-lowest px-1 rounded">?admin=true</code> to the URL
          </p>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <TopBar pageTitle="Admin" showTabs />

      <main className="flex-1 max-w-screen-xl mx-auto w-full px-4 py-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-display text-2xl text-on-background font-semibold">
              Supervisor Dashboard
            </h1>
            <p className="text-sm text-on-surface-variant mt-1 font-mono">
              Fleet health · Phase C closed loop
            </p>
          </div>
          <button
            onClick={refresh}
            disabled={loading}
            className="text-sm border border-outline-variant rounded-lg px-4 py-2 text-on-background hover:bg-surface-container-lowest transition-colors disabled:opacity-50"
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {/* Action message toast */}
        {actionMsg && (
          <div
            className="text-sm font-mono bg-primary/10 border border-primary/30 text-primary rounded-lg px-4 py-2 cursor-pointer"
            onClick={() => setActionMsg(null)}
          >
            {actionMsg}
          </div>
        )}

        {/* KPI tiles */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KPITile
            label="Active Conversations"
            value={kpi?.active_conversations ?? "—"}
            color="blue"
          />
          <KPITile
            label="Routing Accuracy"
            value={kpi ? `${(kpi.routing_accuracy * 100).toFixed(1)}` : "—"}
            unit="%"
            color={
              kpi && kpi.routing_accuracy < 0.9 ? "red" : "green"
            }
          />
          <KPITile
            label="Tool Calls (60min)"
            value={kpi?.tool_calls_60min ?? "—"}
            color="amber"
          />
          <KPITile
            label="Pending Confirmations"
            value={kpi?.pending_confirmations ?? "—"}
            color={
              kpi && kpi.pending_confirmations > 3 ? "red" : "blue"
            }
          />
        </div>

        {/* Tab navigation */}
        <div className="flex gap-1 border-b border-outline-variant">
          {(
            [
              ["overview", "Overview"],
              ["anomalies", `Anomalies${anomalies.length ? ` (${anomalies.length})` : ""}`],
              ["proactive", `Proactive (${proactive.length})`],
              ["audit", "Audit Log"],
              ["loop", "Closed Loop"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`text-sm px-4 py-2.5 -mb-px border-b-2 transition-colors ${
                activeTab === key
                  ? "border-primary text-primary font-medium"
                  : "border-transparent text-on-surface-variant hover:text-on-background"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Overview tab */}
        {activeTab === "overview" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Live activity feed */}
            <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5">
              <h2 className="font-display text-base font-semibold text-on-background mb-3">
                Live Activity Feed
              </h2>
              <LiveFeed />
            </section>

            {/* Anomalies quick view */}
            <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5">
              <h2 className="font-display text-base font-semibold text-on-background mb-3">
                Open Anomalies
              </h2>
              {anomalies.length === 0 ? (
                <p className="text-sm text-on-surface-variant font-mono py-4 text-center">
                  No open anomalies
                </p>
              ) : (
                <div className="space-y-2">
                  {anomalies.slice(0, 5).map((a) => (
                    <div
                      key={a.id}
                      className="flex items-start gap-2 border-b border-outline-variant/40 pb-2"
                    >
                      <SeverityBadge severity={a.severity} />
                      <span className="text-xs text-on-background flex-1">
                        {a.description}
                      </span>
                    </div>
                  ))}
                  {anomalies.length > 5 && (
                    <button
                      onClick={() => setActiveTab("anomalies")}
                      className="text-xs text-primary hover:underline"
                    >
                      View all {anomalies.length} anomalies
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Outcome rollup chart */}
            <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 col-span-1 lg:col-span-2">
              <h2 className="font-display text-base font-semibold text-on-background mb-3">
                Outcome Rollup — Last 7 Days
              </h2>
              {rollup ? (
                <OutcomeChart rollup={rollup.rollup} />
              ) : (
                <p className="text-sm text-on-surface-variant font-mono py-4 text-center">
                  Loading...
                </p>
              )}
            </section>
          </div>
        )}

        {/* Anomalies tab */}
        {activeTab === "anomalies" && (
          <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5">
            <h2 className="font-display text-base font-semibold text-on-background mb-4">
              Anomaly Queue
            </h2>
            {anomalies.length === 0 ? (
              <p className="text-sm text-on-surface-variant font-mono py-8 text-center">
                No open anomalies. Fleet is healthy.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-outline-variant text-on-surface-variant text-xs font-mono">
                      <th className="text-left py-2 pr-4">Severity</th>
                      <th className="text-left py-2 pr-4">Metric</th>
                      <th className="text-left py-2 pr-4">Description</th>
                      <th className="text-left py-2 pr-4">Detected</th>
                      <th className="text-right py-2">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {anomalies.map((a) => (
                      <tr
                        key={a.id}
                        className="border-b border-outline-variant/40"
                      >
                        <td className="py-2 pr-4">
                          <SeverityBadge severity={a.severity} />
                        </td>
                        <td className="py-2 pr-4 font-mono text-xs">
                          {a.metric}
                          {a.affected_tool && ` · ${a.affected_tool}`}
                          {a.affected_agent && ` · ${a.affected_agent}`}
                        </td>
                        <td className="py-2 pr-4 text-xs">{a.description}</td>
                        <td className="py-2 pr-4 font-mono text-xs text-on-surface-variant">
                          {a.detected_at ? new Date(a.detected_at).toLocaleString() : "—"}
                        </td>
                        <td className="py-2 text-right">
                          <button
                            onClick={() => handleDismissAnomaly(a.id)}
                            className="text-xs text-on-surface-variant hover:text-primary border border-outline-variant rounded px-2 py-1 transition-colors"
                          >
                            Dismiss
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Proactive tab */}
        {activeTab === "proactive" && (
          <section className="space-y-4">
            {/* Manual trigger buttons */}
            <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5">
              <h2 className="font-display text-base font-semibold text-on-background mb-3">
                Manual Trigger
              </h2>
              <div className="flex flex-wrap gap-2">
                {["lead_nurture", "service_predictive", "warranty_watch"].map(
                  (agent) => (
                    <button
                      key={agent}
                      onClick={() => handleRunAgent(agent)}
                      disabled={runningAgent !== null}
                      className="text-sm border border-primary/30 text-primary rounded-lg px-3 py-2 hover:bg-primary/5 transition-colors disabled:opacity-50 font-mono"
                    >
                      {runningAgent === agent ? "Running..." : `Run ${agent}`}
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Trigger queue */}
            <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5">
              <h2 className="font-display text-base font-semibold text-on-background mb-4">
                Pending Proactive Triggers ({proactive.length})
              </h2>
              {proactive.length === 0 ? (
                <p className="text-sm text-on-surface-variant font-mono py-4 text-center">
                  No proposed triggers
                </p>
              ) : (
                <div className="space-y-3">
                  {proactive.map((t) => (
                    <div
                      key={t.id}
                      className="border border-outline-variant rounded-lg p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono text-on-surface-variant uppercase">
                          {t.agent} · {t.channel ?? "no channel"}
                        </span>
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleApproveProactive(t.id)}
                            className="text-xs bg-primary text-white rounded px-2 py-1 hover:bg-primary/80 transition-colors"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => handleCancelProactive(t.id)}
                            className="text-xs border border-outline-variant text-on-surface-variant rounded px-2 py-1 hover:text-on-background transition-colors"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                      <p className="text-sm text-on-background">
                        {t.trigger_reason}
                      </p>
                      {t.customer_id && (
                        <p className="text-xs font-mono text-on-surface-variant">
                          Customer: {t.customer_id}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* Audit log tab */}
        {activeTab === "audit" && (
          <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-base font-semibold text-on-background">
                Audit Log
              </h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Filter by event, agent, tool..."
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  className="text-xs border border-outline-variant rounded-lg px-3 py-2 bg-background text-on-background font-mono w-64 focus:outline-none focus:ring-1 focus:ring-primary"
                />
                <button
                  onClick={exportAuditJsonl}
                  className="text-xs border border-outline-variant rounded-lg px-3 py-2 text-on-surface-variant hover:text-on-background transition-colors"
                >
                  Export JSONL
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs font-mono border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant text-on-surface-variant">
                    <th className="text-left py-2 pr-4">Time</th>
                    <th className="text-left py-2 pr-4">Event</th>
                    <th className="text-left py-2 pr-4">Agent</th>
                    <th className="text-left py-2 pr-4">Tool</th>
                    <th className="text-right py-2">Latency</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAudit.slice(0, 100).map((e) => (
                    <tr
                      key={e.id}
                      className="border-b border-outline-variant/30 hover:bg-surface-container-lowest/50"
                    >
                      <td className="py-1.5 pr-4 text-on-surface-variant">
                        {e.created_at
                          ? new Date(e.created_at).toLocaleTimeString()
                          : "—"}
                      </td>
                      <td className="py-1.5 pr-4">
                        <span
                          className={`px-1 rounded text-xs ${
                            e.event_type.startsWith("tool.error")
                              ? "bg-red-100 text-red-700"
                              : e.event_type.startsWith("gated")
                              ? "bg-amber-100 text-amber-700"
                              : e.event_type.startsWith("subagent")
                              ? "bg-sky-100 text-sky-700"
                              : "text-on-background"
                          }`}
                        >
                          {e.event_type}
                        </span>
                      </td>
                      <td className="py-1.5 pr-4 text-primary">
                        {e.agent ?? "—"}
                      </td>
                      <td className="py-1.5 pr-4 text-on-surface-variant">
                        {e.tool ?? "—"}
                      </td>
                      <td className="py-1.5 text-right text-on-surface-variant">
                        {e.latency_ms != null ? `${e.latency_ms}ms` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredAudit.length === 0 && (
                <p className="text-center py-8 text-on-surface-variant">
                  No matching events
                </p>
              )}
            </div>
          </section>
        )}

        {/* Closed Loop tab */}
        {activeTab === "loop" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5">
              <h2 className="font-display text-base font-semibold text-on-background mb-3">
                The Loop
              </h2>
              <ClosedLoopView weights={weights} />
            </section>

            <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5">
              <h2 className="font-display text-base font-semibold text-on-background mb-3">
                Live Event Stream
              </h2>
              <LiveFeed />
              <div className="mt-4 pt-4 border-t border-outline-variant space-y-2">
                <div className="flex justify-between text-xs font-mono">
                  <span className="text-on-surface-variant">Total weights tracked</span>
                  <span className="text-on-background">{weights.length}</span>
                </div>
                {kpi?.computed_at && (
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-on-surface-variant">Last KPI computed</span>
                    <span className="text-on-background">
                      {new Date(kpi.computed_at).toLocaleTimeString()}
                    </span>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
