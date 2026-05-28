"use client";

/**
 * /agents — Agent catalog listing page.
 *
 * Shows all 26 sub-agents in a filterable grid.
 * Each card has: icon, display name, charter, lifecycle pill, tool count.
 * Click → navigates to /agents/{name}.
 */

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

interface AgentEntry {
  name: string;
  display_name: string;
  charter: string;
  lifecycle_stage: string;
  icon: string;
  tools: string[];
}

const LIFECYCLE_STAGES = ["all", "research", "purchase", "buyer", "owner", "loyalist"];

const LIFECYCLE_COLORS: Record<string, string> = {
  research: "bg-primary/15 text-primary border-primary/30",
  purchase: "bg-secondary-container/30 text-on-secondary-container border-secondary-container/40",
  buyer: "bg-status-warning/10 text-status-warning border-status-warning/30",
  owner: "bg-status-success/10 text-status-success border-status-success/30",
  loyalist: "bg-[#F9A825]/10 text-[#F9A825] border-[#F9A825]/30",
};

function AgentCard({
  agent,
  onClick,
}: {
  agent: AgentEntry;
  onClick: () => void;
}) {
  const pillClass =
    LIFECYCLE_COLORS[agent.lifecycle_stage] ??
    "bg-surface-container text-on-surface-variant border-outline-variant";

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "text-left w-full",
        "bg-surface-container-low border border-outline-variant rounded-xl p-unit-md",
        "hover:border-primary hover:bg-surface-container transition-colors duration-150",
        "flex flex-col gap-unit-sm",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
      )}
      data-testid={`agent-card-${agent.name}`}
      aria-label={`Open ${agent.display_name} agent`}
    >
      {/* Icon + stage pill */}
      <div className="flex items-start justify-between gap-unit-sm">
        <div className="w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center flex-shrink-0">
          <span className="material-symbols-outlined text-[20px] text-primary" aria-hidden="true">
            {agent.icon}
          </span>
        </div>
        <span
          className={cn(
            "px-2 py-[2px] rounded-full text-[9px] font-mono uppercase tracking-widest border flex-shrink-0",
            pillClass,
          )}
        >
          {agent.lifecycle_stage}
        </span>
      </div>

      {/* Name */}
      <div>
        <h3 className="font-display font-bold text-body-md text-on-surface leading-tight">
          {agent.display_name}
        </h3>
        <p className="text-body-sm text-on-surface-variant mt-unit-xs leading-snug line-clamp-2">
          {agent.charter}
        </p>
      </div>

      {/* Tool count */}
      <div className="flex items-center gap-unit-xs mt-auto">
        <span className="material-symbols-outlined text-[14px] text-on-surface-variant" aria-hidden="true">
          build
        </span>
        <span className="font-mono text-[10px] text-on-surface-variant uppercase tracking-widest">
          {agent.tools.length} tool{agent.tools.length !== 1 ? "s" : ""}
        </span>
      </div>
    </button>
  );
}

export default function AgentsPage() {
  const router = useRouter();
  const [agents, setAgents] = useState<AgentEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeStage, setActiveStage] = useState("all");

  useEffect(() => {
    fetch(`${BACKEND_URL}/api/agents`)
      .then((r) => r.json())
      .then((data: AgentEntry[]) => {
        setAgents(data);
        setLoading(false);
      })
      .catch((err) => {
        setError(String(err));
        setLoading(false);
      });
  }, []);

  const filtered =
    activeStage === "all"
      ? agents
      : agents.filter((a) => a.lifecycle_stage === activeStage);

  const handleCardClick = useCallback(
    (name: string) => {
      router.push(`/agents/${name}`);
    },
    [router],
  );

  return (
    <div className="min-h-screen bg-background flex flex-col pb-20">
      {/* Header */}
      <div className="border-b border-outline-variant px-unit-lg py-unit-md flex items-center justify-between">
        <div>
          <h1 className="font-display font-extrabold text-on-surface text-headline-md">
            Agent Catalog
          </h1>
          <p className="font-mono text-[10px] text-primary uppercase tracking-widest mt-[2px]">
            {agents.length} specialist agents · Tata Motors Concierge
          </p>
        </div>
        <a
          href="/concierge"
          className="px-unit-md py-unit-sm rounded-full border border-primary text-primary font-mono text-[10px] uppercase tracking-widest hover:bg-primary hover:text-on-primary transition-colors"
          data-testid="agents-back-concierge"
        >
          Back to Concierge
        </a>
      </div>

      {/* Lifecycle filter chips */}
      <div
        className="flex gap-unit-sm overflow-x-auto px-unit-lg py-unit-sm border-b border-outline-variant scrollbar-none"
        role="navigation"
        aria-label="Filter by lifecycle stage"
        data-testid="agents-filter-chips"
      >
        {LIFECYCLE_STAGES.map((stage) => (
          <button
            key={stage}
            type="button"
            onClick={() => setActiveStage(stage)}
            aria-pressed={activeStage === stage}
            data-testid={`filter-${stage}`}
            className={cn(
              "flex-shrink-0 px-unit-md py-[4px] rounded-full font-mono text-[10px] uppercase tracking-widest border transition-colors",
              activeStage === stage
                ? "bg-primary text-on-primary border-primary"
                : "bg-surface-container text-on-surface-variant border-outline-variant hover:border-primary hover:text-primary",
            )}
          >
            {stage}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 px-unit-lg py-unit-lg max-w-[1400px] mx-auto w-full">
        {loading && (
          <div className="flex items-center justify-center py-unit-xl">
            <span className="font-mono text-[11px] text-on-surface-variant animate-pulse uppercase tracking-widest">
              Loading agents...
            </span>
          </div>
        )}
        {error && (
          <div className="flex items-center justify-center py-unit-xl">
            <span className="font-mono text-[11px] text-status-error uppercase tracking-widest">
              Failed to load agents: {error}
            </span>
          </div>
        )}
        {!loading && !error && filtered.length === 0 && (
          <div className="flex items-center justify-center py-unit-xl">
            <span className="font-mono text-[11px] text-on-surface-variant uppercase tracking-widest">
              No agents for this stage.
            </span>
          </div>
        )}
        {!loading && !error && (
          <div
            className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-unit-md"
            data-testid="agents-grid"
          >
            {filtered.map((agent) => (
              <AgentCard
                key={agent.name}
                agent={agent}
                onClick={() => handleCardClick(agent.name)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
