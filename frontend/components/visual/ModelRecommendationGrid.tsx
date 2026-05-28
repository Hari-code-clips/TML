"use client";

/**
 * ModelRecommendationGrid — top-3 lifestyle match recommendations.
 * Visual hint: "model_recommendations"
 */

import { cn } from "@/lib/cn";

interface ModelRecommendation {
  model_id: string;
  display_name: string;
  confidence: number;
  fit_reason: string;
  starting_price_inr?: number;
  powertrain?: string;
}

interface ModelRecommendationGridProps {
  data: Record<string, unknown>;
  onSendTurn?: (text: string) => void;
}

function fmt(n: number) {
  return (n / 100_000).toFixed(1);
}

function ConfidenceBar({ value }: { value: number }) {
  const pct = Math.round(value * 100);
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-outline-variant rounded-full overflow-hidden">
        <div
          className={cn(
            "h-full rounded-full transition-all",
            pct >= 80 ? "bg-primary" : pct >= 60 ? "bg-yellow-400" : "bg-outline",
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="font-mono text-xs text-on-surface-variant w-8 text-right">{pct}%</span>
    </div>
  );
}

export default function ModelRecommendationGrid({
  data,
  onSendTurn,
}: ModelRecommendationGridProps) {
  const recommendations = (data.top_recommendations as ModelRecommendation[]) ?? [];

  if (recommendations.length === 0) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6">
        <p className="text-on-surface-variant text-sm">Analyzing your lifestyle profile...</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="font-mono text-xs text-on-surface-variant uppercase tracking-wider">
        Top recommendations for you
      </p>

      {recommendations.slice(0, 3).map((rec, i) => (
        <div
          key={rec.model_id}
          className={cn(
            "bg-surface-container-lowest border rounded-xl p-4 flex flex-col gap-3",
            i === 0 ? "border-primary/50 ring-1 ring-primary/20" : "border-outline-variant",
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              {i === 0 && (
                <span className="text-xs bg-primary/10 text-primary rounded-full px-2 py-0.5 font-medium mb-1 inline-block">
                  Best match
                </span>
              )}
              <p className="font-medium text-on-surface">{rec.display_name}</p>
              <p className="text-xs text-on-surface-variant mt-0.5">
                {rec.powertrain && <span className="mr-2">{rec.powertrain}</span>}
                {rec.starting_price_inr && (
                  <span>from ₹{fmt(rec.starting_price_inr)}L</span>
                )}
              </p>
            </div>
          </div>

          <ConfidenceBar value={rec.confidence} />

          <p className="text-sm text-on-surface-variant leading-relaxed">
            {rec.fit_reason}
          </p>

          {onSendTurn && (
            <button
              onClick={() => onSendTurn(`Tell me more about the ${rec.display_name}`)}
              className="text-xs text-primary hover:underline text-left"
            >
              Learn more about {rec.display_name}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
