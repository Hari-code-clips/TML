"use client";

/**
 * ServiceStatus — service center status card with stage stepper.
 * Visual hint: "service_status"
 */

import { cn } from "@/lib/cn";

interface ServiceStatusProps {
  data: Record<string, unknown>;
  onSendTurn?: (text: string) => void;
}

const STAGES = [
  { key: "received", label: "Received" },
  { key: "inspection", label: "Inspection" },
  { key: "awaiting_part", label: "Awaiting Part" },
  { key: "ready", label: "Ready" },
];

function fmt(n: number) {
  return n.toLocaleString("en-IN");
}

export default function ServiceStatus({ data, onSendTurn }: ServiceStatusProps) {
  const status = data.service_status as Record<string, unknown> | undefined ?? data;
  const stage = (status.stage as string) ?? "";
  const center = status.center as Record<string, string> | undefined;
  const technician = status.technician as Record<string, string> | undefined;
  const eta = (status.eta as string) ?? "";
  const billInr = status.estimated_bill_inr as number | undefined;
  const requiresAuth = Boolean(data.requires_auth);

  const stageIndex = STAGES.findIndex((s) => s.key === stage);

  if (requiresAuth) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col gap-3">
        <p className="font-mono text-xs text-on-surface-variant uppercase tracking-wider">
          Service Status
        </p>
        <p className="text-on-surface text-sm">
          Please verify your identity to view your vehicle service status.
        </p>
        <button
          onClick={() => onSendTurn?.("Verify my identity")}
          className="w-full rounded-lg bg-primary text-on-primary text-sm py-2 mt-2"
        >
          Verify with OTP
        </button>
      </div>
    );
  }

  return (
    <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col gap-4">
      <p className="font-mono text-xs text-on-surface-variant uppercase tracking-wider">
        Service Status
      </p>

      {/* Stage stepper */}
      <div className="flex items-center gap-0">
        {STAGES.map((s, i) => {
          const active = i === stageIndex;
          const done = i < stageIndex;
          return (
            <div key={s.key} className="flex items-center flex-1 min-w-0">
              <div className="flex flex-col items-center flex-shrink-0">
                <div className={cn(
                  "w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono",
                  done ? "bg-primary text-on-primary" :
                  active ? "bg-primary text-on-primary ring-2 ring-primary/30" :
                  "bg-outline-variant text-on-surface-variant",
                )}>
                  {done ? "✓" : i + 1}
                </div>
                <span className={cn(
                  "text-xs mt-1 text-center leading-tight",
                  active ? "text-primary font-medium" : "text-on-surface-variant",
                )}>
                  {s.label}
                </span>
              </div>
              {i < STAGES.length - 1 && (
                <div className={cn(
                  "h-0.5 flex-1 mx-1 mb-4",
                  done ? "bg-primary" : "bg-outline-variant",
                )} />
              )}
            </div>
          );
        })}
      </div>

      {/* Details */}
      <div className="border-t border-outline-variant pt-3 flex flex-col gap-2">
        {center && (
          <div className="flex justify-between text-sm">
            <span className="text-on-surface-variant">Center</span>
            <span className="text-on-surface">{center.name}</span>
          </div>
        )}
        {technician && (
          <div className="flex justify-between text-sm">
            <span className="text-on-surface-variant">Technician</span>
            <span className="text-on-surface">{technician.name}</span>
          </div>
        )}
        {eta && (
          <div className="flex justify-between text-sm">
            <span className="text-on-surface-variant">Ready by</span>
            <span className="font-mono text-on-surface">{eta.slice(0, 10)}</span>
          </div>
        )}
        {billInr != null && (
          <div className="flex justify-between text-sm">
            <span className="text-on-surface-variant">Est. bill</span>
            <span className="font-mono font-medium text-on-surface">₹{fmt(billInr)}</span>
          </div>
        )}
      </div>

      {onSendTurn && technician && (
        <button
          onClick={() => onSendTurn("Request technician callback")}
          className="w-full rounded-lg border border-outline text-on-surface text-sm py-2 hover:bg-surface-container transition-colors"
        >
          Request callback from {technician.name}
        </button>
      )}
    </div>
  );
}
