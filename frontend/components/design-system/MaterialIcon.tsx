import { cn } from "@/lib/cn";

interface MaterialIconProps {
  name: string;
  className?: string;
}

export default function MaterialIcon({ name, className }: MaterialIconProps) {
  return (
    <span
      className={cn("material-symbols-outlined", className)}
      aria-hidden="true"
    >
      {name}
    </span>
  );
}
