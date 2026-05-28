"use client";

/**
 * ServiceStepper — standalone stepper component for the service page.
 */

import { cn } from "@/lib/cn";

const STAGES = [
  { key: "received", label: "Received" },
  { key: "inspection", label: "Inspection" },
  { key: "awaiting_part", label: "Awaiting Part" },
  { key: "ready", label: "Ready" },
];

interface ServiceStepperProps {
  currentStage: string;
}

export default function ServiceStepper({ currentStage }: ServiceStepperProps) {
  const stageIndex = STAGES.findIndex((s) => s.key === currentStage);

  return (
    <div className="flex items-center gap-0 w-full">
      {STAGES.map((s, i) => {
        const active = i === stageIndex;
        const done = i < stageIndex;
        return (
          <div key={s.key} className="flex items-center flex-1 min-w-0">
            <div className="flex flex-col items-center flex-shrink-0">
              <div className={cn(
                "w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono",
                done ? "bg-primary text-on-primary" :
                active ? "bg-primary text-on-primary ring-2 ring-primary/30" :
                "bg-outline-variant text-on-surface-variant",
              )}>
                {done ? "✓" : i + 1}
              </div>
              <span className={cn(
                "text-xs mt-1.5 text-center leading-tight font-body",
                active ? "text-primary font-semibold" : "text-on-surface-variant",
              )}>
                {s.label}
              </span>
            </div>
            {i < STAGES.length - 1 && (
              <div className={cn(
                "h-0.5 flex-1 mx-2 mb-5",
                done ? "bg-primary" : "bg-outline-variant",
              )} />
            )}
          </div>
        );
      })}
    </div>
  );
}
