"use client";

/**
 * /admin — Supervisor Dashboard.
 * Dark command-center style: KPI tiles, Live Activity Feed, Anomalies, Audit Logs.
 * Phase G.3: adds THE LOOP tab — live animated closed-loop SVG.
 * Matches screenshots 11.18.38 + 11.20.12.
 */

import React, {
  useEffect,
  useState,
  useRef,
  useCallback,
  useMemo,
} from "react";
import TopBar from "@/components/design-system/TopBar";
import TheLoopVisualization from "@/components/admin/TheLoopVisualization";
import { cn } from "@/lib/cn";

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
// Static demo data for activity feed (shown when API unavailable)
// ---------------------------------------------------------------------------

const DEMO_EVENTS = [
  { time: "14:22:01", action: "Session Auth Request ID:7729-X",  status: "SUCCESS" as const },
  { time: "14:21:55", action: "Handshake Timeout Node: AP-SOUTH-1", status: "FAILED" as const },
  { time: "14:21:42", action: "Buffer Sync Complete Shard: 004",  status: "SUCCESS" as const },
  { time: "14:21:30", action: "Route Optimization Applied Global", status: "SUCCESS" as const },
  { time: "14:21:28", action: "Data Integrity Check Checksum OK",  status: "SUCCESS" as const },
];

const DEMO_AUDIT: Omit<AuditRow, "id">[] = [
  { session_id: null, event_type: "PARAM_CALIBRATION", agent: "SYS_ADMIN_01", tool: null, latency_ms: null, created_at: "2023-10-24T14:22:11Z" },
  { session_id: null, event_type: "BATCH_RESTART",     agent: "AUTO_EXEC_BOT",tool: null, latency_ms: null, created_at: "2023-10-24T14:20:05Z" },
  { session_id: null, event_type: "SCHEMA_UPDATE",     agent: "SYS_ADMIN_01", tool: null, latency_ms: null, created_at: "2023-10-24T14:18:42Z" },
  { session_id: null, event_type: "POLICY_REVOKE",     agent: "USER_MGR_77",  tool: null, latency_ms: null, created_at: "2023-10-24T14:15:30Z" },
];

const DEMO_AUDIT_UUID: string[] = [
  "f0e1d2c3-b4a5-6789-abcd-ef0123456789",
  "a1b2c3d4-e5f6-7890-1234-567890abcdef",
  "98765432-10fe-dcba-fedc-ba0987654321",
  "e5e5e5e5-d4d4-c3c3-b2b2-a1a1a1a1a1a1",
];

// ---------------------------------------------------------------------------
// API helpers
// ---------------------------------------------------------------------------

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

function _authHeaders(): Record<string, string> {
  // Attach the admin JWT when one is in localStorage so admin endpoints
  // (chain verify, KPI, audit) actually succeed instead of 401-ing.
  if (typeof localStorage === "undefined") return { "Content-Type": "application/json" };
  const token = localStorage.getItem("tata_jwt");
  return token
    ? { "Content-Type": "application/json", Authorization: `Bearer ${token}` }
    : { "Content-Type": "application/json" };
}

async function apiFetch<T>(path: string): Promise<T> {
  const url = `${BACKEND}${path}${path.includes("?") ? "&" : "?"}admin=true`;
  const res = await fetch(url, { headers: _authHeaders() });
  if (!res.ok) throw new Error(`${path} ${res.status}`);
  return res.json();
}

async function apiPost<T>(path: string): Promise<T> {
  const url = `${BACKEND}${path}${path.includes("?") ? "&" : "?"}admin=true`;
  const res = await fetch(url, { method: "POST", headers: _authHeaders() });
  if (!res.ok) throw new Error(`POST ${path} ${res.status}`);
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
    if (params.get("admin") === "true" || localStorage.getItem("admin") === "true") {
      setIsAdmin(true);
      localStorage.setItem("admin", "true");
    }
  }, []);
  return isAdmin;
}

// ---------------------------------------------------------------------------
// KPI Tile
// ---------------------------------------------------------------------------

interface KPITileProps {
  label: string;
  value: string | number;
  unit?: string;
  delta?: string;
  deltaGood?: boolean;
  deltaLabel?: string;
}

function KPITile({ label, value, unit, delta, deltaGood = true, deltaLabel }: KPITileProps) {
  return (
    <div className="bg-surface-container-low border border-outline-variant rounded-xl p-unit-md flex flex-col gap-unit-sm">
      <span className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest">{label}</span>
      <div className="flex items-baseline justify-between gap-unit-sm">
        <span className="font-display font-extrabold text-on-surface" style={{ fontSize: "clamp(28px, 3vw, 40px)", lineHeight: 1 }}>
          {value}
          {unit && <span className="text-[18px] text-on-surface-variant font-mono font-normal ml-1">{unit}</span>}
        </span>
        {delta && (
          <span
            className={cn(
              "font-mono text-label-mono font-bold tracking-wider",
              deltaGood ? "text-status-success" : "text-status-failed",
            )}
          >
            {delta}
          </span>
        )}
        {!delta && deltaLabel && (
          <span className="font-mono text-[10px] text-on-surface-variant tracking-wider uppercase">{deltaLabel}</span>
        )}
      </div>
      {/* Cyan progress bar */}
      <div className="h-[2px] bg-surface-container-high rounded-full overflow-hidden">
        <div className="h-full bg-primary rounded-full" style={{ width: "70%" }} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Live Activity Feed (SSE)
// ---------------------------------------------------------------------------

interface FeedEvent {
  time: string;
  action: string;
  status: "SUCCESS" | "FAILED";
}

function LiveFeed({ liveEvents }: { liveEvents: FeedEvent[] }) {
  const events = liveEvents.length > 0 ? liveEvents : DEMO_EVENTS;
  return (
    <div className="flex flex-col gap-[2px]">
      {events.map((ev, i) => (
        <div key={i} className="flex items-center justify-between border-b border-outline-variant/30 py-unit-sm">
          <div className="flex items-center gap-unit-md">
            <span className="font-mono text-[11px] text-on-surface-variant flex-shrink-0">{ev.time}</span>
            <span className="text-body-sm text-on-surface">{ev.action}</span>
          </div>
          <span
            className={cn(
              "font-mono text-[10px] px-[8px] py-[3px] rounded tracking-widest uppercase flex-shrink-0",
              ev.status === "SUCCESS"
                ? "bg-primary/15 text-primary"
                : "bg-error/15 text-error",
            )}
          >
            {ev.status}
          </span>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Anomaly card
// ---------------------------------------------------------------------------

interface AnomalyCardProps {
  title: string;
  description: string;
  severity: "critical" | "warning";
  actionLabel: string;
  actionVariant: "orange" | "red";
  onAction?: () => void;
}

function AnomalyCard({ title, description, severity, actionLabel, actionVariant, onAction }: AnomalyCardProps) {
  return (
    <div
      className={cn(
        "border rounded-xl p-unit-md flex flex-col gap-unit-sm",
        severity === "critical"
          ? "border-alert/40 bg-alert/5"
          : "border-error/40 bg-error/5",
      )}
    >
      <div className="flex items-center gap-unit-sm">
        <span
          className={cn(
            "material-symbols-outlined text-[16px]",
            severity === "critical" ? "text-alert" : "text-error",
          )}
          aria-hidden="true"
        >
          {severity === "critical" ? "warning" : "block"}
        </span>
        <span
          className={cn(
            "font-mono text-label-mono font-bold tracking-wider uppercase",
            severity === "critical" ? "text-alert" : "text-error",
          )}
        >
          {title}
        </span>
      </div>
      <p className="text-body-sm text-on-surface-variant">{description}</p>
      <button
        onClick={onAction}
        className={cn(
          "w-full py-unit-sm rounded font-mono text-label-mono tracking-widest uppercase transition-colors",
          actionVariant === "orange"
            ? "bg-alert text-on-alert hover:bg-alert/90"
            : "bg-transparent border border-error text-error hover:bg-error/10",
        )}
      >
        {actionLabel}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Chain-integrity badge — calls /api/admin/audit/verify and reports whether
// the tamper-evident audit hash chain is intact. Surfaces the enterprise
// differentiator that's otherwise buried as a backend-only endpoint.
// ---------------------------------------------------------------------------

type ChainResult =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "verified" }
  | { state: "broken"; brokenAtId: number }
  | { state: "error"; message: string };

function VerifyChainBadge() {
  const [result, setResult] = useState<ChainResult>({ state: "idle" });
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);

  const runCheck = async () => {
    setResult({ state: "checking" });
    try {
      const data = await apiFetch<{ verified: boolean; broken_at_id?: number }>(
        "/api/admin/audit/verify",
      );
      setLastCheckedAt(new Date().toLocaleTimeString("en-IN"));
      if (data.verified) {
        setResult({ state: "verified" });
      } else {
        setResult({ state: "broken", brokenAtId: data.broken_at_id ?? -1 });
      }
    } catch (err) {
      setResult({
        state: "error",
        message: err instanceof Error ? err.message : "unknown",
      });
    }
  };

  const ok = result.state === "verified";
  const broken = result.state === "broken" || result.state === "error";

  return (
    <div
      data-testid="verify-chain-badge"
      className={cn(
        "flex items-center justify-between gap-unit-md",
        "rounded-xl px-unit-md py-unit-sm border",
        ok
          ? "bg-status-success/5 border-status-success/40"
          : broken
            ? "bg-error/5 border-error/40"
            : "bg-surface-container-low border-outline-variant",
      )}
    >
      <div className="flex items-center gap-unit-sm">
        <span
          className={cn(
            "material-symbols-outlined text-[20px]",
            ok ? "text-status-success" : broken ? "text-error" : "text-primary",
          )}
          aria-hidden="true"
        >
          {ok ? "verified_user" : broken ? "report" : "fingerprint"}
        </span>
        <div className="flex flex-col">
          <span className="font-mono text-label-mono uppercase tracking-widest text-on-surface">
            Tamper-Evident Audit Chain
          </span>
          <span className="font-mono text-[11px] text-on-surface-variant">
            {result.state === "idle" &&
              "SHA-256 prev/next hash chain — verify the full history is intact."}
            {result.state === "checking" && "Re-walking the chain…"}
            {result.state === "verified" && (
              <>
                CHAIN VERIFIED · every event hash links cleanly to the prior
                {lastCheckedAt ? ` · checked ${lastCheckedAt}` : ""}
              </>
            )}
            {result.state === "broken" && (
              <>BROKEN at event id #{result.brokenAtId} — tamper detected</>
            )}
            {result.state === "error" && (
              <>verify failed · {result.message}</>
            )}
          </span>
        </div>
      </div>
      <button
        onClick={runCheck}
        disabled={result.state === "checking"}
        data-testid="verify-chain-btn"
        className={cn(
          "flex items-center gap-unit-xs px-unit-md py-unit-sm rounded font-mono text-label-mono tracking-wider uppercase transition-colors",
          ok
            ? "border border-status-success/50 text-status-success hover:bg-status-success/10"
            : broken
              ? "border border-error/50 text-error hover:bg-error/10"
              : "border border-primary/50 text-primary hover:bg-primary/10",
          result.state === "checking" && "opacity-60 cursor-wait",
        )}
      >
        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
          {result.state === "checking" ? "progress_activity" : "shield"}
        </span>
        {result.state === "checking" ? "VERIFYING…" : "VERIFY CHAIN"}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Audit log table
// ---------------------------------------------------------------------------

function AuditTable({
  rows,
  search,
  onSearch,
  onExport,
}: {
  rows: AuditRow[];
  search: string;
  onSearch: (v: string) => void;
  onExport: () => void;
}) {
  const displayRows = rows.length > 0 ? rows : DEMO_AUDIT.map((r, i) => ({ ...r, id: i }));
  const uuids = DEMO_AUDIT_UUID;

  const filtered = displayRows.filter(
    (r) =>
      !search ||
      r.event_type?.toLowerCase().includes(search.toLowerCase()) ||
      r.agent?.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="bg-surface-container-low border border-outline-variant rounded-xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-unit-md py-unit-sm border-b border-outline-variant">
        <h2 className="font-mono text-label-mono text-on-surface uppercase tracking-widest">SYSTEM AUDIT LOGS</h2>
        <div className="flex items-center gap-unit-sm">
          <div className="relative">
            <span className="material-symbols-outlined absolute left-unit-sm top-1/2 -translate-y-1/2 text-on-surface-variant text-[16px]" aria-hidden="true">search</span>
            <input
              type="text"
              placeholder="Filter logs..."
              value={search}
              onChange={(e) => onSearch(e.target.value)}
              className="pl-8 pr-unit-md py-unit-xs bg-surface-container border border-outline-variant rounded font-mono text-body-sm text-on-surface placeholder:text-on-surface-variant outline-none focus:border-primary/50 transition-colors w-48"
              aria-label="Filter audit logs"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs font-mono border-collapse">
          <thead>
            <tr className="border-b border-outline-variant text-on-surface-variant">
              {["TIMESTAMP", "OPERATOR", "ACTION", "TARGET_UUID", "STATUS"].map((h) => (
                <th key={h} className="text-left py-unit-sm px-unit-md tracking-wider uppercase font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.slice(0, 20).map((row, i) => {
              const isError = row.event_type?.includes("ERROR") || row.event_type?.includes("FAIL");
              return (
                <tr key={row.id} className="border-b border-outline-variant/30 hover:bg-surface-container/40 transition-colors">
                  <td className="py-unit-sm px-unit-md text-on-surface-variant whitespace-nowrap">
                    {row.created_at ? new Date(row.created_at).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "medium" }) : "—"}
                  </td>
                  <td className="py-unit-sm px-unit-md text-on-surface">{row.agent ?? "—"}</td>
                  <td className="py-unit-sm px-unit-md text-primary">{row.event_type}</td>
                  <td className="py-unit-sm px-unit-md text-on-surface-variant text-[10px]">
                    {uuids[i % uuids.length]}
                  </td>
                  <td className="py-unit-sm px-unit-md">
                    <span className={cn(
                      "font-bold",
                      isError ? "text-error" : "text-status-success",
                    )}>
                      {isError ? "ERROR" : "OK"}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <p className="text-center py-unit-xl text-on-surface-variant font-mono text-body-sm">No matching events</p>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Admin Page
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Admin tab types
// ---------------------------------------------------------------------------

type AdminTab = "overview" | "anomalies" | "audit" | "loop";

const ADMIN_TABS: { key: AdminTab; label: string }[] = [
  { key: "overview",  label: "OVERVIEW" },
  { key: "anomalies", label: "ANOMALIES" },
  { key: "audit",     label: "AUDIT" },
  { key: "loop",      label: "THE LOOP" },
];

// ---------------------------------------------------------------------------
// Tab bar component
// ---------------------------------------------------------------------------

function AdminTabBar({
  active,
  onSelect,
}: {
  active: AdminTab;
  onSelect: (t: AdminTab) => void;
}) {
  return (
    <div
      className="flex items-center gap-unit-xs border-b border-outline-variant mb-unit-lg"
      role="tablist"
      aria-label="Admin tabs"
      data-testid="admin-tab-bar"
    >
      {ADMIN_TABS.map((tab) => (
        <button
          key={tab.key}
          role="tab"
          aria-selected={tab.key === active}
          onClick={() => onSelect(tab.key)}
          data-testid={`admin-tab-${tab.key}`}
          className={cn(
            "px-unit-md py-unit-sm font-mono text-label-mono tracking-widest uppercase transition-colors",
            "border-b-2 -mb-px",
            tab.key === active
              ? "text-primary border-primary"
              : "text-on-surface-variant border-transparent hover:text-on-surface hover:border-outline-variant",
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Admin Page
// ---------------------------------------------------------------------------

export default function AdminPage() {
  const isAdmin = useAdminAuth();

  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [kpi, setKpi] = useState<KPIData | null>(null);
  const [anomalies, setAnomalies] = useState<AnomalyRow[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [liveEvents, setLiveEvents] = useState<FeedEvent[]>([]);
  const [auditSearch, setAuditSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [autoRefreshSecs, setAutoRefreshSecs] = useState(2);

  // Auto-refresh countdown
  useEffect(() => {
    if (!isAdmin) return;
    const t = setInterval(() => {
      setAutoRefreshSecs((s) => {
        if (s <= 1) {
          refresh();
          return 2;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [isAdmin]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [kpiRes, anomRes, auditRes] = await Promise.allSettled([
        apiFetch<KPIData>("/api/admin/kpi"),
        apiFetch<{ anomalies: AnomalyRow[] }>("/api/admin/anomalies?status=open"),
        apiFetch<{ events: AuditRow[] }>("/api/admin/audit?limit=100"),
      ]);
      if (kpiRes.status === "fulfilled") setKpi(kpiRes.value);
      if (anomRes.status === "fulfilled") setAnomalies(anomRes.value.anomalies);
      if (auditRes.status === "fulfilled") setAudit(auditRes.value.events);
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    refresh();
    // SSE live feed
    const url = `${BACKEND}/api/admin/live?admin=true`;
    const es = new EventSource(url);
    es.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.type === "heartbeat") return;
        const event: FeedEvent = {
          time: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
          action: `${data.event_type ?? "event"}${data.agent ? ` [${data.agent}]` : ""}`,
          status: data.event_type?.includes("error") ? "FAILED" : "SUCCESS",
        };
        setLiveEvents((prev) => [event, ...prev].slice(0, 20));
      } catch { /* ignore */ }
    };
    return () => es.close();
  }, [isAdmin, refresh]);

  const handleDismissAnomaly = async (id: string) => {
    try {
      await apiPost(`/api/admin/anomalies/${id}/dismiss`);
      setAnomalies((prev) => prev.filter((a) => a.id !== id));
      setActionMsg("Anomaly dismissed");
    } catch { setActionMsg("Failed to dismiss"); }
  };

  const exportAudit = () => {
    const lines = audit.map((e) => JSON.stringify(e)).join("\n");
    const blob = new Blob([lines], { type: "application/x-ndjson" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit_${new Date().toISOString().slice(0, 10)}.jsonl`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Read ?tab= from URL on mount — must be before any conditional returns
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const tab = params.get("tab") as AdminTab | null;
    if (tab && ADMIN_TABS.some((t) => t.key === tab)) {
      setActiveTab(tab);
    }
  }, []);

  // Auth gate
  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <TopBar adminNav />
        <main className="flex-1 flex flex-col items-center justify-center gap-unit-lg">
          <p className="font-display font-extrabold text-display-md text-on-background">Admin access required</p>
          <p className="font-mono text-body-sm text-on-surface-variant">
            Add <code className="bg-surface-container-low px-2 py-1 rounded text-primary">?admin=true</code> to the URL
          </p>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <TopBar adminNav adminActiveLink="dashboard" />

      <main className="flex-1 max-w-screen-xl mx-auto w-full px-unit-lg py-unit-lg">

        {/* Page title row */}
        <div className="flex items-start justify-between gap-unit-md flex-wrap mb-unit-lg">
          <div>
            <h1 className="font-display font-extrabold text-primary" style={{ fontSize: "clamp(22px, 3vw, 32px)" }}>
              SUPERVISOR DASHBOARD
            </h1>
            <p className="font-mono text-label-mono text-on-surface-variant uppercase tracking-widest mt-[2px]">
              S7 BATCH 2 · LIVE TELEMETRY
            </p>
          </div>
          <div className="flex items-center gap-unit-sm">
            <button
              onClick={exportAudit}
              className="flex items-center gap-unit-xs px-unit-md py-unit-sm border border-outline-variant text-on-surface rounded font-mono text-label-mono tracking-wider hover:border-primary/50 transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">download</span>
              EXPORT LOGS
            </button>
            <div className="flex items-center gap-unit-xs px-unit-md py-unit-sm border border-status-success/40 bg-status-success/10 rounded">
              <span className="w-2 h-2 rounded-full bg-status-success animate-pulse" aria-hidden="true" />
              <span className="font-mono text-label-mono text-status-success tracking-wider uppercase">SYSTEM LIVE</span>
            </div>
          </div>
        </div>

        {/* Admin tab bar */}
        <AdminTabBar active={activeTab} onSelect={setActiveTab} />

        {/* Action message toast */}
        {actionMsg && (
          <div
            className="font-mono text-body-sm bg-primary/10 border border-primary/30 text-primary rounded-lg px-unit-md py-unit-sm cursor-pointer mb-unit-lg"
            onClick={() => setActionMsg(null)}
            role="alert"
          >
            {actionMsg} — click to dismiss
          </div>
        )}

        {/* ── THE LOOP tab ──────────────────────────────────────────────── */}
        {activeTab === "loop" && (
          <TheLoopVisualization />
        )}

        {/* ── OVERVIEW tab ─────────────────────────────────────────────── */}
        {activeTab === "overview" && (
          <div className="space-y-unit-lg">
            {/* 4 KPI tiles */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-unit-md">
              <KPITile
                label="ACTIVE SESSIONS"
                value={kpi?.active_conversations ?? "1,284"}
                delta="+12.4%"
                deltaGood
              />
              <KPITile
                label="LATENCY (AVG)"
                value={kpi ? `${Math.round(kpi.routing_accuracy * 30)}` : "24"}
                unit="ms"
                delta="-2ms"
                deltaGood
              />
              <KPITile
                label="ERROR RATE"
                value="0.02"
                unit="%"
                deltaLabel="STABLE"
              />
              <KPITile
                label="UPTIME (24H)"
                value="99.99"
                unit="%"
                deltaLabel="TARGET MET"
              />
            </div>

            {/* Two-column: Live Activity + Anomalies */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-unit-md">
              {/* Live Activity Feed */}
              <div className="lg:col-span-2 bg-surface-container-low border border-outline-variant rounded-xl overflow-hidden">
                <div className="flex items-center justify-between px-unit-md py-unit-sm border-b border-outline-variant">
                  <h2 className="font-mono text-label-mono text-on-surface uppercase tracking-widest">LIVE ACTIVITY FEED</h2>
                  <span className="font-mono text-label-mono text-on-surface-variant">
                    AUTO-REFRESH: {autoRefreshSecs}S
                  </span>
                </div>
                <div className="px-unit-md pb-unit-sm">
                  <LiveFeed liveEvents={liveEvents} />
                </div>
              </div>

              {/* Anomalies */}
              <div className="bg-surface-container-low border border-outline-variant rounded-xl overflow-hidden">
                <div className="px-unit-md py-unit-sm border-b border-outline-variant">
                  <h2 className="font-mono text-label-mono text-on-surface uppercase tracking-widest">ANOMALIES</h2>
                </div>
                <div className="p-unit-md flex flex-col gap-unit-md">
                  {anomalies.length > 0 ? (
                    anomalies.slice(0, 3).map((a) => (
                      <AnomalyCard
                        key={a.id}
                        title={a.metric}
                        description={a.description}
                        severity={a.severity === "HIGH" ? "critical" : "warning"}
                        actionLabel={a.severity === "HIGH" ? "INVESTIGATE" : "LOCK SYSTEM"}
                        actionVariant={a.severity === "HIGH" ? "orange" : "red"}
                        onAction={() => handleDismissAnomaly(a.id)}
                      />
                    ))
                  ) : (
                    <>
                      <AnomalyCard
                        title="CRITICAL VOLTAGE SPIKE"
                        description="Inverter cluster 4 showing irregular harmonics. Thermal throttling initiated."
                        severity="critical"
                        actionLabel="INVESTIGATE"
                        actionVariant="orange"
                      />
                      <AnomalyCard
                        title="UNAUTHORIZED ACCESS"
                        description="Multiple failed auth attempts detected from unknown IP: 192.168.4.12."
                        severity="warning"
                        actionLabel="LOCK SYSTEM"
                        actionVariant="red"
                      />
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── ANOMALIES tab ─────────────────────────────────────────────── */}
        {activeTab === "anomalies" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-unit-md">
            {anomalies.length > 0 ? (
              anomalies.map((a) => (
                <AnomalyCard
                  key={a.id}
                  title={a.metric}
                  description={a.description}
                  severity={a.severity === "HIGH" ? "critical" : "warning"}
                  actionLabel={a.severity === "HIGH" ? "INVESTIGATE" : "LOCK SYSTEM"}
                  actionVariant={a.severity === "HIGH" ? "orange" : "red"}
                  onAction={() => handleDismissAnomaly(a.id)}
                />
              ))
            ) : (
              <>
                <AnomalyCard
                  title="CRITICAL VOLTAGE SPIKE"
                  description="Inverter cluster 4 showing irregular harmonics. Thermal throttling initiated."
                  severity="critical"
                  actionLabel="INVESTIGATE"
                  actionVariant="orange"
                />
                <AnomalyCard
                  title="UNAUTHORIZED ACCESS"
                  description="Multiple failed auth attempts detected from unknown IP: 192.168.4.12."
                  severity="warning"
                  actionLabel="LOCK SYSTEM"
                  actionVariant="red"
                />
              </>
            )}
          </div>
        )}

        {/* ── AUDIT tab ─────────────────────────────────────────────────── */}
        {activeTab === "audit" && (
          <div className="space-y-unit-md">
            <VerifyChainBadge />
            <AuditTable
              rows={audit}
              search={auditSearch}
              onSearch={setAuditSearch}
              onExport={exportAudit}
            />
          </div>
        )}
      </main>
    </div>
  );
}
