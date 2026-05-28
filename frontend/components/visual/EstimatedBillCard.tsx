"use client";

/**
 * EstimatedBillCard — compact card for service invoice details.
 */

import { cn } from "@/lib/cn";

interface EstimatedBillCardProps {
  data: Record<string, unknown>;
  onSendTurn?: (text: string) => void;
}

function fmt(n: number) {
  return n.toLocaleString("en-IN");
}

export default function EstimatedBillCard({ data, onSendTurn }: EstimatedBillCardProps) {
  const invoice = data.invoice_explanation as Record<string, unknown> | undefined ?? data;
  const lineItem = (invoice.line_item as string) ?? "";
  const explanation = (invoice.explanation as string) ?? "";
  const compliance = (invoice.policy_compliance as string) ?? "";
  const refUrl = (invoice.reference_url as string) ?? "";

  const isCompliant = compliance === "compliant";

  return (
    <div className={cn(
      "bg-surface-container-lowest border rounded-xl p-5 flex flex-col gap-3",
      isCompliant ? "border-outline-variant" : "border-tertiary/50",
    )}>
      <div className="flex items-center justify-between">
        <p className="font-mono text-xs text-on-surface-variant uppercase tracking-wider">
          Invoice Line
        </p>
        <span className={cn(
          "text-xs rounded px-2 py-0.5 font-mono",
          isCompliant
            ? "bg-primary/10 text-primary"
            : "bg-tertiary/10 text-tertiary",
        )}>
          {isCompliant ? "Compliant" : "Review needed"}
        </span>
      </div>

      {lineItem && (
        <p className="text-sm font-medium text-on-surface">{lineItem}</p>
      )}

      {explanation && (
        <p className="text-sm text-on-surface-variant leading-relaxed">{explanation}</p>
      )}

      {refUrl && (
        <a
          href={refUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-primary underline"
        >
          Policy reference
        </a>
      )}

      {!isCompliant && onSendTurn && (
        <button
          onClick={() => onSendTurn(`I want to dispute the invoice line: ${lineItem}`)}
          className="w-full rounded-lg border border-tertiary text-tertiary text-sm py-2 hover:bg-tertiary/5 transition-colors"
        >
          Request callback about this charge
        </button>
      )}
    </div>
  );
}
