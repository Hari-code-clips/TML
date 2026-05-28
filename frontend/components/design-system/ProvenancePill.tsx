import { cn } from "@/lib/cn";
import MaterialIcon from "./MaterialIcon";

interface ProvenancePillProps {
  label?: string;
  className?: string;
}

export default function ProvenancePill({
  label = "Concept · AI-generated",
  className,
}: ProvenancePillProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 font-mono text-label-mono",
        "bg-surface-container border border-outline-variant",
        "rounded-full px-2.5 py-1",
        className,
      )}
    >
      <MaterialIcon name="auto_awesome" className="text-[14px] leading-none" />
      {label}
    </span>
  );
}
