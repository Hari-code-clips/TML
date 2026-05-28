import { cn } from "@/lib/cn";

export type EntityType = "TMPV" | "TML" | "JLR" | "PROSPECT";

interface EntityBadgeProps {
  entity: EntityType;
  className?: string;
}

const entityStyles: Record<EntityType, string> = {
  TMPV: "bg-primary-container text-on-primary-container",
  TML: "bg-secondary-container text-on-secondary-container",
  JLR: "bg-tertiary-container text-on-tertiary-container",
  PROSPECT: "bg-surface-container text-on-surface-variant",
};

export default function EntityBadge({ entity, className }: EntityBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center font-mono text-label-mono rounded-full px-2.5 py-0.5",
        entityStyles[entity],
        className,
      )}
    >
      {entity}
    </span>
  );
}
